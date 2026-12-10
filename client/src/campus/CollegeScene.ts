import * as Phaser from 'phaser';

// The GEHU main building: one Tiled map per floor (client/public/maps/, built by
// scripts/build-college-map.mjs) and a walking avatar. Walls and furniture are solid; walking into a
// room tells React, which offers that room's page. Stairs and lifts move you between floors.

export interface Floor {
  id: string;
  name: string;
  title: string;
  map: string;
}

export type Via = 'spawn' | 'stairs' | 'lift-boys' | 'lift-girls';

export interface Room {
  name: string;
  kind: 'room' | 'exit' | 'stairs' | 'lift';
  opens: string | null; // dashboard section, e.g. 'notices'
  label: string;
  via?: Via; // for stairs and lifts: where you'll arrive on the next floor
}

export interface CollegeHooks {
  onFloors: (floors: Floor[]) => void;
  onFloor: (floor: Floor) => void;
  /** The avatar walked into a different room (null = corridor). */
  onRoom: (room: Room | null) => void;
  /** E / Enter / Space inside a room, on the stairs or at a lift. */
  onOpen: (room: Room) => void;
  /** False while a panel or the lift menu is open, or the user is typing. */
  isActive: () => boolean;
}

export interface College {
  goTo: (floorId: string, via: Via) => void;
  destroy: () => void;
}

const MAPS = 'maps/'; // relative, so the desktop build can load from file://
const CHAR_DIR = 'limezu/modern-interiors-free/Characters_free/';
const ZOOM = 3;
const SPEED = 72; // map pixels per second
const FRAMES = 6; // animation frames per direction
const DIRS = ['right', 'up', 'left', 'down'] as const; // row order in LimeZu's character strips
type Dir = (typeof DIRS)[number];

interface Zone extends Room {
  rect: Phaser.Geom.Rectangle;
}

type Props = { name: string; value: string }[] | undefined;
const prop = (o: Phaser.Types.Tilemaps.TiledObject, name: string) => (o.properties as Props)?.find((p) => p.name === name)?.value ?? null;

export class CollegeScene extends Phaser.Scene {
  private hooks: CollegeHooks;
  private avatar: string;
  private floors: Floor[] = [];
  private floor: Floor | null = null;
  private player!: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private zones: Zone[] = [];
  private current: Zone | null = null;
  private facing: Dir = 'up';
  private built: { destroy(): void }[] = []; // everything that belongs to the floor on screen
  private ready = false;
  private pending: [string, Via] | null = null;

  constructor(hooks: CollegeHooks, avatar: string) {
    super('college');
    this.hooks = hooks;
    this.avatar = avatar;
  }

  preload() {
    this.load.json('floors', `${MAPS}floors.json`);
    for (const kind of ['run', 'idle_anim']) {
      this.load.spritesheet(`${this.avatar}-${kind}`, `${CHAR_DIR}${this.avatar}_${kind}_16x16.png`, { frameWidth: 16, frameHeight: 32 });
    }
  }

  create() {
    const list = this.cache.json.get('floors') as { start: string; floors: Floor[] };
    this.floors = list.floors;
    this.hooks.onFloors(this.floors);
    for (const f of this.floors) this.load.tilemapTiledJSON(`floor-${f.id}`, `${MAPS}${f.map}`);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      // every floor uses the same tilesets; load their images once
      const first = this.cache.tilemap.get(`floor-${this.floors[0].id}`).data as { tilesets: { name: string; image: string }[] };
      const base = new URL(MAPS, document.baseURI);
      for (const t of first.tilesets) this.load.image(t.name, new URL(t.image, base).href);
      this.load.once(Phaser.Loader.Events.COMPLETE, () => this.start(list.start));
      this.load.start();
    });
    this.load.start();
  }

  private start(floorId: string) {
    this.makeAnimations();
    this.player = this.physics.add.sprite(0, 0, `${this.avatar}-idle_anim`).setDepth(10);
    this.player.body.setSize(10, 6).setOffset(3, 25); // just the feet, so you can stand in front of things
    this.player.setCollideWorldBounds(true);

    // no key capture: when a panel is open, W or the arrows must still reach the page
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,E,ENTER,SPACE', false) as Record<string, Phaser.Input.Keyboard.Key>;
    const open = () => {
      if (this.current && this.hooks.isActive() && (this.current.opens || this.current.kind === 'stairs' || this.current.kind === 'lift')) this.hooks.onOpen(this.current);
    };
    for (const k of ['E', 'ENTER', 'SPACE']) this.keys[k].on('down', open);

    this.ready = true;
    const [id, via] = this.pending ?? [floorId, 'spawn'];
    this.build(id, via);
  }

  /** Move to another floor, arriving at the lift or stairs you took. */
  goTo(floorId: string, via: Via) {
    if (!this.ready) this.pending = [floorId, via];
    else if (floorId !== this.floor?.id) this.build(floorId, via);
  }

  private build(floorId: string, via: Via) {
    const floor = this.floors.find((f) => f.id === floorId);
    if (!floor) return;
    for (const thing of this.built) thing.destroy();
    this.built = [];
    this.zones = [];

    const map = this.make.tilemap({ key: `floor-${floor.id}` });
    this.built.push(map);
    const tilesets = map.tilesets.map((t) => map.addTilesetImage(t.name, t.name)!).filter(Boolean);
    for (const l of map.layers) {
      const layer = map.createLayer(l.name, tilesets) as Phaser.Tilemaps.TilemapLayer;
      if ((l.properties as Props)?.some((p) => p.name === 'collides' && p.value)) {
        layer.setCollisionByExclusion([-1]);
        this.built.push(this.physics.add.collider(this.player, layer));
      }
    }

    const objects = map.getObjectLayer('Zones')?.objects ?? [];
    const art = this.add.graphics().setDepth(5);
    this.built.push(art);
    for (const o of objects) {
      const rect = new Phaser.Geom.Rectangle(o.x!, o.y!, o.width!, o.height!);
      switch (o.type) {
        case 'zone':
          this.zones.push({ name: o.name, kind: 'room', opens: prop(o, 'opens'), label: prop(o, 'label') ?? '', rect });
          break;
        case 'exit':
          this.zones.push({ name: o.name, kind: 'exit', opens: null, label: prop(o, 'label') ?? '', rect });
          break;
        case 'stairs':
          this.zones.push({ name: o.name, kind: 'stairs', opens: null, label: prop(o, 'label') ?? '', via: 'stairs', rect });
          drawStairs(art, rect);
          break;
        case 'lift':
          this.zones.push({ name: o.name, kind: 'lift', opens: null, label: prop(o, 'label') ?? '', via: prop(o, 'lift') as Via, rect });
          break;
        case 'liftdoor':
          drawLiftDoor(art, rect);
          break;
        case 'stall':
        case 'sink': {
          // washroom fittings: drawn here and solid
          (o.type === 'stall' ? drawStall : drawSink)(art, rect);
          const block = this.add.zone(rect.centerX, rect.centerY, rect.width, rect.height);
          this.physics.add.existing(block, true);
          this.built.push(block, this.physics.add.collider(this.player, block));
          break;
        }
        case 'sign':
          // 21px text at 1/3 scale stays crisp under the 3× camera zoom
          this.built.push(
            this.add
              .text(o.x!, o.y!, o.name, { fontFamily: '"Pixelify Sans", monospace', fontSize: '21px', color: '#ffffff', backgroundColor: '#23253acc', padding: { x: 6, y: 2 } })
              .setOrigin(0.5)
              .setScale(1 / ZOOM)
              .setDepth(20),
          );
          break;
      }
    }

    const arrive = objects.find((o) => o.type === 'arrive' && o.name === via) ?? objects.find((o) => o.type === 'arrive' && o.name === 'stairs');
    this.player.setPosition(arrive?.x ?? map.widthInPixels / 2, (arrive?.y ?? map.heightInPixels / 2) - 12);
    this.player.setVelocity(0, 0);
    this.facing = 'down';
    this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    cam.setZoom(ZOOM);
    cam.roundPixels = true;
    cam.startFollow(this.player, true, 0.2, 0.2);
    cam.centerOn(this.player.x, this.player.y);
    cam.flash(180, 16, 20, 36);

    this.floor = floor;
    this.current = null;
    this.hooks.onFloor(floor);
    this.hooks.onRoom(null);
  }

  private makeAnimations() {
    DIRS.forEach((dir, i) => {
      const frames = (kind: string) => this.anims.generateFrameNumbers(`${this.avatar}-${kind}`, { start: i * FRAMES, end: i * FRAMES + FRAMES - 1 });
      this.anims.create({ key: `${this.avatar}-walk-${dir}`, frames: frames('run'), frameRate: 10, repeat: -1 });
      this.anims.create({ key: `${this.avatar}-idle-${dir}`, frames: frames('idle_anim'), frameRate: 5, repeat: -1 });
    });
  }

  update() {
    if (!this.ready || !this.floor) return;
    const k = this.keys;
    let vx = 0;
    let vy = 0;
    if (this.hooks.isActive()) {
      if (k.A.isDown || k.LEFT.isDown) vx -= 1;
      if (k.D.isDown || k.RIGHT.isDown) vx += 1;
      if (k.W.isDown || k.UP.isDown) vy -= 1;
      if (k.S.isDown || k.DOWN.isDown) vy += 1;
    }
    const len = Math.hypot(vx, vy) || 1;
    this.player.setVelocity((vx / len) * SPEED, (vy / len) * SPEED);
    if (vx || vy) this.facing = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : vy > 0 ? 'down' : 'up';
    this.player.anims.play(`${this.avatar}-${vx || vy ? 'walk' : 'idle'}-${this.facing}`, true);

    // which room are the feet in? stairs and lifts first, they sit inside the core room
    const feet = this.player.body.center;
    const inside = this.zones.filter((z) => z.rect.contains(feet.x, feet.y));
    const zone = inside.find((z) => z.kind === 'stairs' || z.kind === 'lift') ?? inside[0] ?? null;
    if (zone !== this.current) {
      this.current = zone;
      this.hooks.onRoom(zone && { name: zone.name, kind: zone.kind, opens: zone.opens, label: zone.label, via: zone.via });
    }
  }
}

// ---- stairs and lift doors aren't in the tile packs, so they're drawn ------------------------------

function drawStairs(g: Phaser.GameObjects.Graphics, r: Phaser.Geom.Rectangle) {
  const step = 6;
  g.fillStyle(0x3a3d52).fillRect(r.x, r.y, r.width, r.height);
  for (let y = r.y, i = 0; y < r.bottom; y += step, i++) {
    g.fillStyle(i % 2 ? 0xc9c6d8 : 0xe8e5f2).fillRect(r.x + 3, y, r.width - 6, step - 1);
    g.fillStyle(0x8d8aa3).fillRect(r.x + 3, y + step - 1, r.width - 6, 1); // step edge
  }
  g.fillStyle(0x23253a).fillRect(r.x, r.y, 3, r.height).fillRect(r.right - 3, r.y, 3, r.height); // rails
  g.fillStyle(0xf4c542).fillTriangle(r.centerX - 5, r.y + 12, r.centerX + 5, r.y + 12, r.centerX, r.y + 5); // up arrow
  g.fillTriangle(r.centerX - 5, r.bottom - 12, r.centerX + 5, r.bottom - 12, r.centerX, r.bottom - 5); // down arrow
}

function drawLiftDoor(g: Phaser.GameObjects.Graphics, r: Phaser.Geom.Rectangle) {
  g.fillStyle(0x23253a).fillRect(r.x + 1, r.y + 2, r.width - 2, r.height - 2); // frame
  g.fillStyle(0xaeb4c6).fillRect(r.x + 3, r.y + 7, r.width / 2 - 4, r.height - 7); // left door
  g.fillStyle(0x9aa1b6).fillRect(r.centerX + 1, r.y + 7, r.width / 2 - 4, r.height - 7); // right door
  g.fillStyle(0x23253a).fillRect(r.centerX - 1, r.y + 7, 2, r.height - 7); // gap between the doors
  g.fillStyle(0x10131f).fillRect(r.x + 6, r.y + 3, r.width - 12, 3); // floor display
  g.fillStyle(0x5bbf52).fillRect(r.centerX - 2, r.y + 4, 4, 1);
}

function drawStall(g: Phaser.GameObjects.Graphics, r: Phaser.Geom.Rectangle) {
  g.fillStyle(0x23253a).fillRect(r.x, r.y, r.width, r.height); // partition outline
  g.fillStyle(0xb8bfd0).fillRect(r.x + 2, r.y + 2, r.width - 4, r.height - 4); // partition
  g.fillStyle(0x9aa3b8).fillRect(r.x + 2, r.y + 2, r.width - 4, 4); // top rail
  g.fillStyle(0x6f5b8f).fillRect(r.x + 6, r.y + 10, r.width - 12, r.height - 12); // door
  g.fillStyle(0x8a76a8).fillRect(r.x + 7, r.y + 11, r.width - 14, r.height - 14);
  g.fillStyle(0xf4c542).fillRect(r.right - 10, r.centerY + 2, 2, 3); // handle
}

function drawSink(g: Phaser.GameObjects.Graphics, r: Phaser.Geom.Rectangle) {
  g.fillStyle(0x23253a).fillRect(r.x + 1, r.y + 2, r.width - 2, r.height - 3); // counter outline
  g.fillStyle(0xdfe3ec).fillRect(r.x + 2, r.y + 3, r.width - 4, r.height - 5); // counter
  g.fillStyle(0xffffff).fillRect(r.x + 4, r.y + 6, r.width - 8, 6); // basin
  g.fillStyle(0x8fd3f4).fillRect(r.x + 5, r.y + 8, r.width - 10, 3); // water
  g.fillStyle(0x55586e).fillRect(r.centerX - 1, r.y + 3, 2, 3); // tap
}

export function startCollege(parent: HTMLElement, hooks: CollegeHooks, avatar: string): College {
  const scene = new CollegeScene(hooks, avatar);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#1d2433',
    pixelArt: true,
    scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
    physics: { default: 'arcade', arcade: { debug: false } },
    scene,
    banner: false,
  });
  if (import.meta.env.DEV) (window as unknown as { college?: CollegeScene }).college = scene; // poke at it from the console
  return { goTo: (id, via) => scene.goTo(id, via), destroy: () => game.destroy(true) };
}
