// Generates client/public/maps/college.json: the ground floor of the academic block, as a Tiled map.
//
//   node scripts/build-college-map.mjs
//
// This is the first draft. Once you start editing the map in Tiled (https://www.mapeditor.org),
// the .json becomes the source of truth — don't re-run this script, or your edits are lost.
//
// The art isn't in git (LimeZu licence): the map only stores tile numbers and relative paths to
// client/public/limezu/, which everyone unzips themselves (see COMMANDS.md).

import { mkdirSync, writeFileSync } from 'node:fs';

const T = 16; // pixels per tile
const W = 58; // map size in tiles
const H = 38;

// ---- tilesets ----------------------------------------------------------------------
// id = row * 16 + column on each 16-column sheet; gid = firstgid + id.

const SHEETS = {
  rb: { name: 'room_builder', image: '../limezu/modern-office/1_Room_Builder_Office/Room_Builder_Office_16x16.png', w: 256, h: 224 },
  mo: { name: 'modern_office', image: '../limezu/modern-office/Modern_Office_16x16.png', w: 256, h: 848 },
  mi: { name: 'interiors_free', image: '../limezu/modern-interiors-free/Interiors_free/16x16/Interiors_free_16x16.png', w: 256, h: 1424 },
};
let nextGid = 1;
for (const s of Object.values(SHEETS)) {
  s.cols = s.w / T;
  s.count = s.cols * (s.h / T);
  s.firstgid = nextGid;
  nextGid += s.count;
}
const gid = (sheet, id) => SHEETS[sheet].firstgid + id;
const at = (sheet, col, row) => gid(sheet, row * SHEETS[sheet].cols + col);

// ---- room builder pieces --------------------------------------------------------------

// Floors repeat as 3×2 blocks (left column of the block, top row).
const FLOORS = {
  lightTile: [10, 5],
  paleTile: [13, 5],
  carpetGrey: [10, 7],
  carpetBrown: [13, 7],
  stone: [10, 9],
  woodBrown: [13, 9],
  carpetRed: [10, 11],
  brick: [13, 11],
};
const floorGid = (type, x, y) => {
  const [c, r] = FLOORS[type];
  return at('rb', c + (x % 3), r + (y % 2));
};

// Wall faces, two tiles tall: [left, middle, right, single] columns on the top row; bottom row is +1 row.
const FACES = { lavender: 5, grey: 7, brick: 9, white: 11 };
const faceGid = (colour, piece, lower) => at('rb', { left: 0, mid: 1, right: 2, single: 3 }[piece], FACES[colour] + (lower ? 1 : 0));

// Wall tops (the white band seen from above), picked by which sides face open space.
const TOP = { none: 59, t: 43, l: 58, r: 60, tl: 42, tr: 44, lr: 27, tlr: 28 };

// ---- furniture stamps: [sheet, col, row, w, h] -------------------------------------------------------

const S = {
  // Modern Office
  desk: ['mo', 7, 30, 3, 2],
  deskWhite: ['mo', 1, 30, 3, 2],
  deskGrey: ['mo', 10, 28, 3, 2],
  workstation: ['mo', 10, 30, 3, 2],
  bigDesk: ['mo', 1, 0, 3, 4],
  chairGrey: ['mo', 0, 8, 1, 2],
  chairOrange: ['mo', 0, 10, 1, 2],
  plantTall: ['mo', 6, 8, 1, 2],
  plantBush: ['mo', 6, 10, 1, 2],
  plantAloe: ['mo', 6, 13, 1, 2],
  boardChart: ['mo', 9, 12, 2, 2],
  boardPie: ['mo', 9, 14, 2, 2],
  boardBlank: ['mo', 9, 10, 2, 2],
  shelf: ['mo', 7, 12, 2, 3],
  copier: ['mo', 11, 12, 2, 3],
  aircon: ['mo', 11, 11, 2, 1],
  poster: ['mo', 0, 12, 2, 2],
  picture: ['mo', 15, 0, 1, 2],
  picture2: ['mo', 15, 2, 1, 2],
  certificate: ['mo', 7, 10, 1, 2],
  certificate2: ['mo', 8, 10, 1, 2],
  sofa: ['mo', 0, 17, 2, 2],
  armchair: ['mo', 0, 21, 1, 2],
  sofaL: ['mo', 2, 17, 3, 3],
  coffeeTable: ['mo', 6, 18, 2, 2],
  vending: ['mo', 2, 23, 2, 3],
  fridge: ['mo', 0, 23, 2, 3],
  snacks: ['mo', 4, 24, 2, 2],
  printer: ['mo', 8, 24, 1, 2],
  coffeeStation: ['mo', 10, 38, 2, 3],
  // Modern Interiors (free)
  chalkboard: ['mi', 10, 40, 2, 2],
  teacherDesk: ['mi', 5, 36, 2, 2],
  globe: ['mi', 13, 36, 1, 2],
  schoolDesk: ['mi', 2, 38, 1, 2],
  cubby: ['mi', 13, 38, 2, 2],
  locker: ['mi', 12, 40, 1, 2],
  corkboard: ['mi', 13, 40, 2, 2],
  readingTable: ['mi', 7, 38, 3, 2],
  bookshelf1: ['mi', 10, 68, 2, 3],
  bookshelf2: ['mi', 12, 68, 2, 3],
  bookshelf3: ['mi', 14, 68, 2, 3],
  bookshelf4: ['mi', 10, 71, 2, 3],
  bookshelf5: ['mi', 12, 71, 2, 3],
  bookshelf6: ['mi', 14, 71, 2, 3],
  worldMap: ['mi', 10, 66, 2, 2],
  rugGreen: ['mi', 0, 42, 3, 2],
  rugBlue: ['mi', 3, 42, 3, 2],
};

// ---- the plan -----------------------------------------------------------------------
// Rooms are outer rectangles (walls included); neighbours share a wall line.
// `opens` is the dashboard section a room leads to; the scene shows it when you walk in.

const ROOMS = [
  { id: 'class101', name: 'Classroom 101', x: 0, y: 0, w: 16, h: 14, floor: 'woodBrown', walls: 'white', door: { side: 'S', at: 11 }, opens: 'timetable', label: 'Timetable' },
  { id: 'class102', name: 'Classroom 102', x: 15, y: 0, w: 16, h: 14, floor: 'woodBrown', walls: 'white', door: { side: 'S', at: 26 }, opens: 'attendance', label: 'Attendance' },
  { id: 'lab', name: 'Computer Lab', x: 30, y: 0, w: 16, h: 14, floor: 'carpetGrey', walls: 'grey', door: { side: 'S', at: 33 }, opens: 'assignments', label: 'Assignments' },
  { id: 'hod', name: 'HOD Office', x: 45, y: 0, w: 13, h: 14, floor: 'carpetRed', walls: 'lavender', door: { side: 'S', at: 48 }, opens: 'grievances', label: 'Grievances' },
  { id: 'corridor', name: 'Corridor', x: 0, y: 13, w: 58, h: 8, floor: 'stone', walls: 'white' },
  { id: 'library', name: 'Library', x: 0, y: 20, w: 18, h: 16, floor: 'carpetBrown', walls: 'brick', door: { side: 'N', at: 13 }, opens: 'notices', label: 'Notices' },
  { id: 'lobby', name: 'Lobby', x: 17, y: 20, w: 14, h: 16, floor: 'paleTile', walls: 'white', door: { side: 'N', at: 21, width: 6 }, entrance: { at: 22, width: 4 }, opens: 'overview', label: 'Overview' },
  { id: 'exams', name: 'Exam Cell', x: 30, y: 20, w: 10, h: 16, floor: 'carpetGrey', walls: 'lavender', door: { side: 'N', at: 33 }, opens: 'exams', label: 'Exams' },
  { id: 'accounts', name: 'Accounts', x: 39, y: 20, w: 10, h: 16, floor: 'carpetGrey', walls: 'lavender', door: { side: 'N', at: 42 }, opens: 'fees', label: 'Fees' },
  { id: 'placement', name: 'Placement Cell', x: 48, y: 20, w: 10, h: 16, floor: 'lightTile', walls: 'grey', door: { side: 'N', at: 51 }, opens: 'placement', label: 'Placement' },
];
const FACADE = 'brick'; // the building's outside face, seen below the south wall

// ---- build the grid -----------------------------------------------------------------

const cell = [...Array(H)].map(() => [...Array(W)].map(() => ({ kind: 'void', room: null })));
const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
const get = (x, y) => (inside(x, y) ? cell[y][x] : { kind: 'void', room: null });

for (const r of ROOMS) {
  for (let y = r.y; y < r.y + r.h; y++) {
    for (let x = r.x; x < r.x + r.w; x++) {
      const edge = x === r.x || y === r.y || x === r.x + r.w - 1 || y === r.y + r.h - 1;
      const c = cell[y][x];
      if (edge) {
        if (c.kind !== 'floor') c.kind = 'wall';
      } else {
        c.kind = 'floor';
        c.room = r;
      }
    }
  }
}

// doorways: knock out the wall and let the corridor floor run in
for (const r of ROOMS) {
  const d = r.door;
  if (d) {
    const y = d.side === 'S' ? r.y + r.h - 1 : r.y;
    for (let x = d.at; x < d.at + (d.width ?? 2); x++) Object.assign(cell[y][x], { kind: 'floor', room: ROOMS.find((o) => o.id === 'corridor'), doorway: true });
  }
  if (r.entrance) {
    const y = r.y + r.h - 1;
    for (let x = r.entrance.at; x < r.entrance.at + r.entrance.width; x++) Object.assign(cell[y][x], { kind: 'floor', room: r, doorway: true, exit: true });
  }
}

// ---- layers -----------------------------------------------------------------------------

const layer = () => new Array(W * H).fill(0);
const floor = layer();
const walls = layer();
const rugs = layer();
const furniture = layer();
const decor = layer();
const idx = (x, y) => y * W + x;

for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (cell[y][x].kind === 'floor') floor[idx(x, y)] = floorGid(cell[y][x].room.floor, x, y);

// wall tops
const isWall = (x, y) => get(x, y).kind === 'wall';
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    if (!isWall(x, y)) continue;
    const t = !isWall(x, y - 1), l = !isWall(x - 1, y), r = !isWall(x + 1, y);
    const key = (t ? 't' : '') + (l ? 'l' : '') + (r ? 'r' : '') || 'none';
    walls[idx(x, y)] = gid('rb', TOP[key] ?? TOP.none);
  }
}

// wall faces: two tiles below every wall that has open space under it
const face = [...Array(H)].map(() => new Array(W).fill(null)); // colour per face cell
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    if (!isWall(x, y) || isWall(x, y + 1)) continue;
    const below = get(x, y + 1);
    const colour = below.kind === 'void' ? FACADE : below.room.walls;
    for (const dy of [1, 2]) {
      const c = get(x, y + dy);
      if (!inside(x, y + dy) || c.kind === 'wall' || c.doorway) break;
      face[y + dy][x] = { colour, lower: dy === 2 };
    }
  }
}
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const f = face[y][x];
    if (!f) continue;
    const same = (dx) => face[y][x + dx]?.colour === f.colour && face[y][x + dx]?.lower === f.lower;
    const piece = same(-1) && same(1) ? 'mid' : same(1) ? 'left' : same(-1) ? 'right' : 'single';
    walls[idx(x, y)] = faceGid(f.colour, piece, f.lower);
    if (cell[y][x].kind === 'floor') cell[y][x].kind = 'face';
  }
}

// ---- furniture ---------------------------------------------------------------------------

function put(target, name, x, y) {
  const [sheet, c, r, w, h] = S[name];
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) if (inside(x + dx, y + dy)) target[idx(x + dx, y + dy)] = at(sheet, c + dx, r + dy);
}
const place = (name, x, y) => put(furniture, name, x, y);
const hang = (name, x, y) => put(decor, name, x, y); // on a wall face; no extra collision
const rug = (name, x, y) => put(rugs, name, x, y);

// Classroom 101 and 102: board on the north wall, teacher's desk, rows of student desks
for (const ox of [0, 15]) {
  hang('chalkboard', ox + 6, 1);
  hang('boardBlank', ox + 9, 1);
  hang('aircon', ox + 2, 1);
  place('teacherDesk', ox + 6, 4);
  place('globe', ox + 12, 3);
  place('plantTall', ox + 1, 3);
  for (let row = 0; row < 3; row++) for (let col = 0; col < 5; col++) place('schoolDesk', ox + 3 + col * 2, 7 + row * 2);
  place('cubby', ox + 13, 10);
}

// Computer lab: three rows of workstations
hang('boardChart', 36, 1);
hang('aircon', 32, 1);
hang('aircon', 41, 1);
for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) place('workstation', 32 + col * 4, 4 + row * 3);
place('printer', 43, 4);
place('plantBush', 43, 10);

// HOD office
hang('certificate', 48, 1);
hang('certificate2', 49, 1);
hang('picture', 54, 1);
place('bigDesk', 50, 4);
place('chairGrey', 51, 8);
place('shelf', 46, 3);
place('sofa', 54, 8);
place('plantAloe', 56, 3);
place('plantTall', 46, 10);

// Corridor: plants and lockers between doors, notice board
for (const x of [5, 19, 38, 54]) place('plantBush', x, 16);
for (const x of [7, 8, 9]) place('locker', x, 16);
hang('corkboard', 28, 14);
hang('poster', 44, 14);

// Library: shelves along the walls and in the middle, reading tables
hang('worldMap', 4, 21);
for (const [name, x] of [['bookshelf1', 1], ['bookshelf2', 4], ['bookshelf3', 7]]) place(name, x, 23);
place('bookshelf4', 1, 27);
place('bookshelf5', 1, 30);
place('bookshelf6', 4, 30);
place('bookshelf1', 7, 30);
place('readingTable', 9, 26);
place('readingTable', 13, 26);
place('readingTable', 13, 30);
place('globe', 15, 23);
place('plantTall', 11, 23);
rug('rugGreen', 9, 29);

// Lobby: reception desk on the right, sofas on the left, and a clear walk from the entrance to the corridor
place('deskWhite', 26, 27);
place('chairOrange', 27, 29);
place('sofa', 18, 30);
place('armchair', 18, 27);
place('coffeeTable', 20, 30);
place('vending', 28, 23);
place('plantTall', 18, 23);
place('plantTall', 27, 33);
place('plantBush', 19, 33);
hang('poster', 24, 21);
rug('rugBlue', 22, 30);

// Exam cell
hang('boardPie', 33, 21);
place('copier', 31, 23);
place('desk', 34, 25);
place('chairGrey', 35, 27);
place('printer', 37, 23);
place('plantAloe', 37, 32);
place('shelf', 31, 30);

// Accounts
hang('picture2', 42, 21);
place('desk', 41, 25);
place('chairGrey', 42, 27);
place('fridge', 46, 23);
place('desk', 41, 30);
place('plantTall', 40, 23);
place('coffeeStation', 46, 30);

// Placement cell
hang('boardChart', 52, 21);
place('workstation', 49, 25);
place('workstation', 53, 25);
place('sofaL', 49, 30);
place('coffeeTable', 53, 31);
place('plantBush', 56, 23);
place('snacks', 55, 30);

// ---- objects: room zones, signs, spawn ------------------------------------------------------

const objects = [];
let nextObject = 1;
for (const r of ROOMS) {
  if (!r.opens) continue;
  const zone = { x: (r.x + 1) * T, y: (r.y + 3) * T, w: (r.w - 2) * T, h: (r.h - 4) * T };
  objects.push({
    id: nextObject++,
    name: r.name,
    type: 'zone',
    x: zone.x,
    y: zone.y,
    width: zone.w,
    height: zone.h,
    rotation: 0,
    visible: true,
    properties: [
      { name: 'opens', type: 'string', value: r.opens },
      { name: 'label', type: 'string', value: r.label },
    ],
  });
  // door sign, centred over the doorway on the corridor side
  if (r.door) {
    const sx = (r.door.at + (r.door.width ?? 2) / 2) * T;
    const sy = r.door.side === 'S' ? (r.y + r.h + 2.6) * T : (r.y - 0.4) * T;
    objects.push({ id: nextObject++, name: r.name, type: 'sign', x: sx, y: sy, width: 0, height: 0, rotation: 0, visible: true, point: true });
  }
}
const lobby = ROOMS.find((r) => r.id === 'lobby');
objects.push({ id: nextObject++, name: 'spawn', type: 'spawn', x: (lobby.entrance.at + 2) * T, y: (lobby.y + lobby.h - 3) * T, width: 0, height: 0, rotation: 0, visible: true, point: true });
objects.push({
  id: nextObject++,
  name: 'Main entrance',
  type: 'exit',
  x: lobby.entrance.at * T,
  y: (lobby.y + lobby.h - 1) * T,
  width: lobby.entrance.width * T,
  height: 3 * T,
  rotation: 0,
  visible: true,
  properties: [{ name: 'label', type: 'string', value: 'Campus grounds — coming soon' }],
});

// ---- write Tiled JSON ---------------------------------------------------------------------

const tileLayer = (id, name, data, props = []) => ({ id, name, type: 'tilelayer', x: 0, y: 0, width: W, height: H, opacity: 1, visible: true, data, properties: props });
const map = {
  type: 'map',
  version: '1.10',
  tiledversion: '1.11.0',
  orientation: 'orthogonal',
  renderorder: 'right-down',
  width: W,
  height: H,
  tilewidth: T,
  tileheight: T,
  infinite: false,
  backgroundcolor: '#1d2433',
  nextlayerid: 8,
  nextobjectid: nextObject,
  properties: [{ name: 'title', type: 'string', value: 'Academic Block — Ground Floor' }],
  tilesets: Object.values(SHEETS).map((s) => ({
    firstgid: s.firstgid,
    name: s.name,
    image: s.image,
    imagewidth: s.w,
    imageheight: s.h,
    tilewidth: T,
    tileheight: T,
    tilecount: s.count,
    columns: s.cols,
    margin: 0,
    spacing: 0,
  })),
  layers: [
    tileLayer(1, 'Floor', floor),
    tileLayer(2, 'Rugs', rugs),
    tileLayer(3, 'Walls', walls, [{ name: 'collides', type: 'bool', value: true }]),
    tileLayer(4, 'Furniture', furniture, [{ name: 'collides', type: 'bool', value: true }]),
    tileLayer(5, 'WallDecor', decor),
    { id: 6, name: 'Zones', type: 'objectgroup', draworder: 'topdown', x: 0, y: 0, opacity: 1, visible: true, objects },
  ],
};

const out = new URL('../client/public/maps/college.json', import.meta.url);
mkdirSync(new URL('.', out), { recursive: true });
writeFileSync(out, JSON.stringify(map));
console.log(`wrote ${out.pathname} — ${W}×${H} tiles, ${objects.length} objects`);
