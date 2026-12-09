import * as Phaser from 'phaser';

// The college interior: a Tiled map (client/public/maps/college.json, built by
// scripts/build-college-map.mjs) with a walking avatar. Walls and furniture are solid;
// walking into a room's zone tells React, which offers to open that room's page.

export interface Room {
  name: string;
  opens: string | null; // dashboard section, e.g. 'notices'; null for the exit
  label: string;
}

export interface CollegeHooks {
  /** Called when the avatar walks into a different room (null = corridor). */
  onRoom: (room: Room | null) => void;
  /** Pressing E / Enter / Space in a room. */
  onOpen: (room: Room) => void;
  /** False while a panel is open or the user is typing, so keys go to the page instead. */
  isActive: () => boolean;
}

const MAP_URL = 'maps/college.json'; // relative, so the desktop build can load it from file://
const CHAR_DIR = 'limezu/modern-interiors-free/Characters_free/';

const ZOOM = 3;
const SPEED = 72; // map pixels per second
const FRAMES = 6; // animation frames per direction
const DIRS = ['right', 'up', 'left', 'down'] as const; // order of the rows in LimeZu's character strips
type Dir = (typeof DIRS)[number];

interface Zone extends Room {
  rect: Phaser.Geom.Rectangle;
}

export class CollegeScene extends Phaser.Scene {
  private hooks: CollegeHooks;
  private avatar: string;
  private player!: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private zones: Zone[] = [];
  private current: Zone | null = null;
  private facing: Dir = 'up';

  constructor(hooks: CollegeHooks, avatar: string) {
    super('college');
    this.hooks = hooks;
    this.avatar = avatar;
  }

  preload() {
    this.load.tilemapTiledJSON('college', MAP_URL);
    for (const kind of ['run', 'idle_anim']) {
      this.load.spritesheet(`${this.avatar}-${kind}`, `${CHAR_DIR}${this.avatar}_${kind}_16x16.png`, { frameWidth: 16, frameHeight: 32 });
    }
  }

  create() {
    // tileset images are listed inside the map, so load them once the map is in
    const map = this.cache.tilemap.get('college').data as { tilesets: { name: string; image: string }[] };
    const base = new URL(MAP_URL, document.baseURI);
    for (const t of map.tilesets) this.load.image(t.name, new URL(t.image, base).href);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.build());
    this.load.start();
  }

  private build() {
    const map = this.make.tilemap({ key: 'college' });
    const tilesets = map.tilesets.map((t) => map.addTilesetImage(t.name, t.name)!).filter(Boolean);
    const solid: Phaser.Tilemaps.TilemapLayer[] = [];
    for (const l of map.layers) {
      const layer = map.createLayer(l.name, tilesets) as Phaser.Tilemaps.TilemapLayer;
      if (l.properties && (l.properties as { name: string; value: unknown }[]).some((p) => p.name === 'collides' && p.value)) {
        layer.setCollisionByExclusion([-1]);
        solid.push(layer);
      }
    }

    const objects = map.getObjectLayer('Zones')?.objects ?? [];
    const prop = (o: Phaser.Types.Tilemaps.TiledObject, name: string) => (o.properties as { name: string; value: string }[] | undefined)?.find((p) => p.name === name)?.value ?? null;
    for (const o of objects) {
      if (o.type === 'zone' || o.type === 'exit') {
        this.zones.push({ name: o.name, opens: prop(o, 'opens'), label: prop(o, 'label') ?? o.name, rect: new Phaser.Geom.Rectangle(o.x!, o.y!, o.width!, o.height!) });
      } else if (o.type === 'sign') {
        // 21px text shown at 1/3 scale stays crisp under the 3× camera zoom
        this.add
          .text(o.x!, o.y!, o.name, { fontFamily: '"Pixelify Sans", monospace', fontSize: '21px', color: '#ffffff', backgroundColor: '#23253acc', padding: { x: 6, y: 2 } })
          .setOrigin(0.5)
          .setScale(1 / ZOOM)
          .setDepth(20);
      }
    }

    const spawn = objects.find((o) => o.type === 'spawn');
    this.makeAnimations();
    this.player = this.physics.add.sprite(spawn?.x ?? map.widthInPixels / 2, spawn?.y ?? map.heightInPixels / 2, `${this.avatar}-idle_anim`);
    this.player.setDepth(10);
    this.player.body.setSize(10, 6).setOffset(3, 25); // just the feet, so you can stand in front of things
    for (const layer of solid) this.physics.add.collider(this.player, layer);
    this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    this.player.setCollideWorldBounds(true);
    this.player.anims.play(`${this.avatar}-idle-${this.facing}`);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    cam.setZoom(ZOOM);
    cam.roundPixels = true;
    cam.startFollow(this.player, true, 0.2, 0.2);

    // no key capture: when a panel is open, typing W or arrows must reach the inputs
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,E,ENTER,SPACE', false) as Record<string, Phaser.Input.Keyboard.Key>;
    const open = () => {
      if (this.current?.opens && this.hooks.isActive()) this.hooks.onOpen(this.current);
    };
    for (const k of ['E', 'ENTER', 'SPACE']) this.keys[k].on('down', open);
  }

  private makeAnimations() {
    DIRS.forEach((dir, i) => {
      const frames = (kind: string) => this.anims.generateFrameNumbers(`${this.avatar}-${kind}`, { start: i * FRAMES, end: i * FRAMES + FRAMES - 1 });
      this.anims.create({ key: `${this.avatar}-walk-${dir}`, frames: frames('run'), frameRate: 10, repeat: -1 });
      this.anims.create({ key: `${this.avatar}-idle-${dir}`, frames: frames('idle_anim'), frameRate: 5, repeat: -1 });
    });
  }

  update() {
    if (!this.player) return;
    const k = this.keys;
    const active = this.hooks.isActive();
    let vx = 0;
    let vy = 0;
    if (active) {
      if (k.A.isDown || k.LEFT.isDown) vx -= 1;
      if (k.D.isDown || k.RIGHT.isDown) vx += 1;
      if (k.W.isDown || k.UP.isDown) vy -= 1;
      if (k.S.isDown || k.DOWN.isDown) vy += 1;
    }
    const len = Math.hypot(vx, vy) || 1;
    this.player.setVelocity((vx / len) * SPEED, (vy / len) * SPEED);

    if (vx || vy) this.facing = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : vy > 0 ? 'down' : 'up';
    this.player.anims.play(`${this.avatar}-${vx || vy ? 'walk' : 'idle'}-${this.facing}`, true);

    // which room are the feet in?
    const feet = this.player.body.center;
    const zone = this.zones.find((z) => z.rect.contains(feet.x, feet.y)) ?? null;
    if (zone !== this.current) {
      this.current = zone;
      this.hooks.onRoom(zone && { name: zone.name, opens: zone.opens, label: zone.label });
    }
  }
}

export function startCollege(parent: HTMLElement, hooks: CollegeHooks, avatar: string) {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#1d2433',
    pixelArt: true,
    scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
    physics: { default: 'arcade', arcade: { debug: false } },
    scene: new CollegeScene(hooks, avatar),
    banner: false,
  });
}
