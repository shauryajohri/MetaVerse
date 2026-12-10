// Generates the GEHU Dehradun main building, one Tiled map per floor:
//   client/public/maps/floors.json   the list of floors
//   client/public/maps/floor-B.json  basement … floor-5.json  5th floor
//
//   node scripts/build-college-map.mjs
//
// Which department is on which floor comes from student campus-tour videos (there are no public
// floor plans); where each room sits within a floor is our own arrangement. Once you edit a floor
// in Tiled (https://www.mapeditor.org) that .json is the source of truth — remove its entry from
// FLOORS below (or stop running this script) so your edits aren't overwritten.
//
// The art isn't in git (LimeZu licence): maps only store tile numbers and relative paths to
// client/public/limezu/, which everyone unzips themselves (see COMMANDS.md).

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const T = 16; // pixels per tile
const W = 64; // building width in tiles
const H = 40; // two rows below the south wall show the outside of the building

// ---- tilesets ---------------------------------------------------------------------------------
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

// Floors repeat as 3×2 blocks: [left column, top row] of the block.
const FLOORS_TILES = {
  lightTile: [10, 5],
  paleTile: [13, 5],
  carpetGrey: [10, 7],
  carpetBrown: [13, 7],
  stone: [10, 9],
  woodBrown: [13, 9],
  carpetRed: [10, 11],
  redTile: [13, 11],
};
const floorGid = (type, x, y) => {
  const [c, r] = FLOORS_TILES[type];
  return at('rb', c + (x % 3), r + (y % 2));
};
// Wall faces, two tiles tall: [left, middle, right, single] columns; bottom row is the next row.
const FACES = { lavender: 5, grey: 7, brick: 9, white: 11 };
const faceGid = (colour, piece, lower) => at('rb', { left: 0, mid: 1, right: 2, single: 3 }[piece], FACES[colour] + (lower ? 1 : 0));
// Wall tops (the white band seen from above), by which sides face open space.
const TOP = { none: 59, t: 43, l: 58, r: 60, tl: 42, tr: 44, lr: 27, tlr: 28 };

// Furniture stamps: [sheet, col, row, w, h]
const S = {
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
const BOOKSHELVES = ['bookshelf1', 'bookshelf2', 'bookshelf3', 'bookshelf4', 'bookshelf5', 'bookshelf6'];

// ---- room kinds: look, and which dashboard page the room opens ---------------------------------

const KINDS = {
  classroom: { floor: 'woodBrown', walls: 'white', opens: 'timetable', label: 'Timetable' },
  lt: { floor: 'woodBrown', walls: 'white', opens: 'timetable', label: 'Timetable' }, // lecture theatre: the big B.Tech rooms
  washroom: { floor: 'lightTile', walls: 'white', opens: null, label: '' },
  lab: { floor: 'carpetGrey', walls: 'grey', opens: 'assignments', label: 'Assignments' },
  science: { floor: 'lightTile', walls: 'grey', opens: 'assignments', label: 'Assignments' },
  library: { floor: 'carpetBrown', walls: 'brick', opens: 'notices', label: 'Notices' },
  office: { floor: 'carpetRed', walls: 'lavender', opens: 'grievances', label: 'Grievances' },
  staff: { floor: 'carpetBrown', walls: 'lavender', opens: 'grievances', label: 'Grievances' },
  counter: { floor: 'paleTile', walls: 'white', opens: 'overview', label: 'Overview' },
  seminar: { floor: 'carpetRed', walls: 'lavender', opens: 'notices', label: 'Notices' },
  moot: { floor: 'woodBrown', walls: 'brick', opens: 'timetable', label: 'Timetable' },
  auditorium: { floor: 'carpetRed', walls: 'brick', opens: 'notices', label: 'Notices' },
  studio: { floor: 'carpetGrey', walls: 'grey', opens: 'assignments', label: 'Assignments' },
  design: { floor: 'woodBrown', walls: 'white', opens: 'assignments', label: 'Assignments' },
  canteen: { floor: 'redTile', walls: 'brick', opens: null, label: 'Grab a samosa between classes' },
  workshop: { floor: 'stone', walls: 'grey', opens: 'assignments', label: 'Assignments' },
  parking: { floor: 'stone', walls: 'grey', opens: null, label: 'Student and staff parking' },
  hall: { floor: 'paleTile', walls: 'white', opens: null, label: '' },
  lifts: { floor: 'paleTile', walls: 'white', opens: null, label: '' },
  corridor: { floor: 'lightTile', walls: 'white' },
};

// ---- the building, floor by floor ---------------------------------------------------------------------
// North wings are 27 tiles wide, south wings 22 (the washrooms sit between them and the core).
// Rooms list their widths; neighbours share a wall, so widths overlap by one and the last room fills the wing.
// `opens`/`label` on a room override its kind (e.g. the fees counter opens Fees).

const R = (name, kind, w, extra = {}) => ({ name, kind, w, ...extra });

const FLOORS = [
  {
    id: 'B',
    name: 'Basement',
    title: 'Canteen, parking, Mechanical & workshop',
    corridor: 'stone',
    northLeft: [R('Parking', 'parking', 27)],
    northRight: [R('Mechanical Dept', 'classroom', 14), R('Workshop', 'workshop', 14)],
    southLeft: [R('Parking', 'parking', 22)],
    southRight: [R('Canteen', 'canteen', 22)],
    hall: R('Basement Hall', 'hall', 12, { label: 'Lifts and stairs to every floor' }),
  },
  {
    id: 'G',
    name: 'Ground floor',
    title: 'Main entrance, admissions, fees, exams, placement, Central Library',
    corridor: 'lightTile',
    northLeft: [R('Admission Cell', 'counter', 14, { opens: 'profile', label: 'Profile' }), R('Fees Counter', 'counter', 14, { opens: 'fees', label: 'Fees' })],
    northRight: [R('Exam Cell', 'counter', 14, { opens: 'exams', label: 'Exams' }), R('Placement & Alumni', 'counter', 14, { opens: 'placement', label: 'Placement' })],
    southLeft: [R('Central Library', 'library', 22)],
    southRight: [R('Meeting Hall', 'seminar', 12), R('Pharmacy G-01', 'classroom', 11)],
    hall: R('Main Hall', 'hall', 12, { label: 'Welcome to GEHU — the Wi-Fi zone is right here' }),
    entrance: true,
  },
  {
    id: '1',
    name: '1st floor',
    title: 'School of Engineering: LT-101 & LT-102, VC & Registrar, seminar hall, Labs 1–2',
    corridor: 'lightTile',
    northLeft: [R('VC Office', 'office', 9), R('Registrar', 'office', 9), R('ID Card Desk', 'counter', 11, { opens: 'profile', label: 'Profile' })],
    northRight: [R('LT-101 (B.Tech)', 'lt', 14), R('LT-102 (B.Tech)', 'lt', 14)],
    southLeft: [R('Central Library (upper)', 'library', 22, { door: false, label: 'Enter from the ground floor' })],
    southRight: [R('Seminar Hall', 'seminar', 8), R('Computer Lab 1', 'lab', 8), R('Computer Lab 2', 'lab', 8)],
    hall: R('Engineering Lounge', 'hall', 12),
  },
  {
    id: '2',
    name: '2nd floor',
    title: 'Pharmacy, Mass Communication, Animation & Gaming, Fine Arts',
    corridor: 'lightTile',
    northLeft: [R('Pharmacognosy Lab', 'science', 9), R('Pharmaceutics Lab', 'science', 9), R('Pharmacology Lab', 'science', 11)],
    northRight: [R('Animation Lecture A', 'classroom', 9), R('Animation Lecture B', 'classroom', 9), R('Digital Design Lab', 'studio', 11)],
    southLeft: [R('Journalism & Mass Comm', 'classroom', 12), R('Pharma Chemistry Lab', 'science', 11)],
    southRight: [R('Fine Arts Studio', 'design', 8), R('Fine Arts HOD', 'office', 8), R('Finance Room', 'office', 8, { opens: 'fees', label: 'Fees' })],
    hall: R('Art Gallery', 'hall', 12, { label: 'Student paintings of the Himalayas' }),
  },
  {
    id: '3',
    name: '3rd floor',
    title: 'School of Computing (CSE): LT-301, Mac lab, electronics & electrical labs',
    corridor: 'lightTile',
    northLeft: [R('Computer Lab 3', 'lab', 14), R('Computer Lab 4', 'lab', 14)],
    northRight: [R('CSE Staff Room', 'staff', 14), R('Mac Lab', 'lab', 14)],
    southLeft: [R('LT-301 (B.Tech)', 'lt', 12), R('Classroom 301', 'classroom', 11)],
    southRight: [R('Basic Electronics Lab', 'science', 12), R('Basic Electrical Lab', 'science', 11)],
    hall: R('Temples of Uttarakhand', 'hall', 12, { label: 'A gallery by the Fine Arts students' }),
  },
  {
    id: '4',
    name: '4th floor',
    title: 'Fashion Design, Commerce, Physics & Chemistry, Labs 5, 11, 12',
    corridor: 'lightTile',
    northLeft: [R('Fashion Design Studio', 'design', 14), R('Fashion Display Room', 'design', 14)],
    northRight: [R('Physics Lab', 'science', 14), R('Chemistry Lab', 'science', 14)],
    southLeft: [R('Computer Lab 5', 'lab', 8), R('Computer Lab 11', 'lab', 8), R('Computer Lab 12', 'lab', 8)],
    southRight: [R('School of Commerce', 'classroom', 12), R('Commerce Staff Room', 'staff', 11)],
    hall: R('Fourth Floor Lounge', 'hall', 12),
  },
  {
    id: '5',
    name: '5th floor',
    title: 'School of Law, Management, auditorium, library, Lab 6',
    corridor: 'lightTile',
    northLeft: [R('Law Classroom', 'classroom', 9), R('Moot Court', 'moot', 9), R('Law Library', 'library', 11)],
    northRight: [R('Auditorium', 'auditorium', 27)],
    southLeft: [R('Library & Reading Area', 'library', 12), R('Mass Comm Studio', 'studio', 11)],
    southRight: [R('Computer Lab 6', 'lab', 8), R('Staff Room', 'staff', 8), R('School of Management', 'classroom', 8)],
    hall: R('Rooftop View Lounge', 'hall', 12, { label: 'The best view of Dehradun' }),
  },
];

// Fixed geometry shared by every floor
const NORTH = { y: 0, h: 16 }; // rooms north of the corridor
const CORRIDOR = { y: 15, h: 8 };
const SOUTH = { y: 22, h: 16 };
const WING_W = 27;
const WC_W = 6; // each washroom, between a south wing and the core
const SOUTH_W = WING_W - WC_W + 1;
const LEFT_X = 0;
const CORE_X = 26; // the stair-and-lift core between the wings
const CORE_W = 12;
const RIGHT_X = CORE_X + CORE_W - 1;
const OPENING = { x: 29, w: 6 }; // wide doorways from the core rooms into the corridor
const LIFTS = [
  { id: 'lift-boys', name: 'Lift (boys)', x: 27 },
  { id: 'lift-girls', name: 'Lift (girls)', x: 35 },
];
const STAIRS = { x: 30, y: 4, w: 4, h: 6 };

// ---- build one floor ----------------------------------------------------------------------------------

function buildFloor(F) {
  const cell = [...Array(H)].map(() => [...Array(W)].map(() => ({ kind: 'void', room: null })));
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const get = (x, y) => (inside(x, y) ? cell[y][x] : { kind: 'void', room: null });

  // lay out rooms
  const rooms = [];
  const addRoom = (r, x, y, w, h, side) => {
    const k = KINDS[r.kind];
    const room = { ...r, x, y, w, h, side, floor: r.floorTile ?? k.floor, walls: k.walls, opens: r.opens !== undefined ? r.opens : k.opens, label: r.label ?? k.label };
    rooms.push(room);
    return room;
  };
  const wing = (list, x0, band, side, width = WING_W) => {
    let x = x0;
    list.forEach((r, i) => {
      const w = i === list.length - 1 ? x0 + width - x : r.w; // the last room fills the wing
      addRoom(r, x, band.y, w, band.h, side);
      x += w - 1;
    });
  };
  wing(F.northLeft, LEFT_X, NORTH, 'N');
  wing(F.northRight, RIGHT_X, NORTH, 'N');
  wing(F.southLeft, LEFT_X, SOUTH, 'S', SOUTH_W);
  addRoom(R("Boys' Washroom", 'washroom', WC_W, { label: 'Boys only' }), LEFT_X + SOUTH_W - 1, SOUTH.y, WC_W, SOUTH.h, 'S');
  addRoom(R("Girls' Washroom", 'washroom', WC_W, { label: 'Girls only' }), RIGHT_X, SOUTH.y, WC_W, SOUTH.h, 'S');
  wing(F.southRight, RIGHT_X + WC_W - 1, SOUTH, 'S', SOUTH_W);
  const lifts = addRoom(R('Stairs & Lifts', 'lifts', CORE_W), CORE_X, NORTH.y, CORE_W, NORTH.h, 'N');
  const hall = addRoom(F.hall, CORE_X, SOUTH.y, CORE_W, SOUTH.h, 'S');
  const corridor = { name: 'Corridor', kind: 'corridor', x: 0, y: CORRIDOR.y, w: W, h: CORRIDOR.h, floor: F.corridor, walls: 'white' };

  for (const r of [corridor, ...rooms]) {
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

  // doorways onto the corridor: 2 wide at the room's middle, 6 wide for the core rooms
  const doorway = (x, y, w, room) => {
    for (let i = 0; i < w; i++) Object.assign(cell[y][x + i], { kind: 'floor', room, doorway: true });
  };
  for (const r of rooms) {
    if (r.door === false) continue;
    const isCore = r === lifts || r === hall;
    // narrow rooms get their door near one side, so the furniture has a full block to sit in
    const dx = isCore ? OPENING.x : r.w <= 9 && r.kind !== 'washroom' ? r.x + 1 : r.x + Math.floor(r.w / 2) - 1;
    const dw = isCore ? OPENING.w : 2;
    const y = r.side === 'N' ? r.y + r.h - 1 : r.y;
    doorway(dx, y, dw, corridor);
    r.door = { x: dx, w: dw, y };
  }
  if (F.entrance) {
    const y = hall.y + hall.h - 1;
    doorway(30, y, 4, hall);
    hall.entrance = { x: 30, w: 4, y };
  }

  // ---- tile layers
  const layer = () => new Array(W * H).fill(0);
  const L = { floor: layer(), rugs: layer(), walls: layer(), furniture: layer(), decor: layer() };
  const idx = (x, y) => y * W + x;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (cell[y][x].kind === 'floor') L.floor[idx(x, y)] = floorGid(cell[y][x].room.floor, x, y);

  const isWall = (x, y) => get(x, y).kind === 'wall';
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!isWall(x, y)) continue;
      const t = !isWall(x, y - 1), l = !isWall(x - 1, y), r = !isWall(x + 1, y);
      L.walls[idx(x, y)] = gid('rb', TOP[(t ? 't' : '') + (l ? 'l' : '') + (r ? 'r' : '') || 'none'] ?? TOP.none);
    }
  }

  // wall faces, two tiles below any wall with open space under it
  const face = [...Array(H)].map(() => new Array(W).fill(null));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!isWall(x, y) || isWall(x, y + 1)) continue;
      const below = get(x, y + 1);
      const colour = below.kind === 'void' ? 'brick' : below.room.walls;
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
      L.walls[idx(x, y)] = faceGid(f.colour, same(-1) && same(1) ? 'mid' : same(1) ? 'left' : same(-1) ? 'right' : 'single', f.lower);
      if (cell[y][x].kind === 'floor') cell[y][x].kind = 'face';
    }
  }

  // ---- furniture
  const used = [...Array(H)].map(() => new Array(W).fill(false));
  const free = (x, y, w, h) => {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) if (!inside(x + dx, y + dy) || used[y + dy][x + dx] || get(x + dx, y + dy).kind !== 'floor') return false;
    return true;
  };
  const stamp = (target, name, x, y, check) => {
    const [sheet, c, r, w, h] = S[name];
    if (check && !free(x, y, w, h)) return false;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        if (!inside(x + dx, y + dy)) continue;
        target[idx(x + dx, y + dy)] = at(sheet, c + dx, r + dy);
        if (check) used[y + dy][x + dx] = true;
      }
    }
    return true;
  };
  const place = (name, x, y) => stamp(L.furniture, name, x, y, true);
  const hang = (name, x, y) => stamp(L.decor, name, x, y, false); // on a wall face
  const rug = (name, x, y) => stamp(L.rugs, name, x, y, false);
  // keep the way in clear: reserve the door columns all the way through the room
  const reserve = (x, y, w, h) => {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) if (inside(x + dx, y + dy)) used[y + dy][x + dx] = true;
  };

  for (const r of rooms) {
    const ix0 = r.x + 1, ix1 = r.x + r.w - 2;
    const iy0 = r.y + 3, iy1 = r.y + r.h - 2; // below the two face rows
    const faceY = r.y + 1;
    if (r.door?.w === 2) reserve(r.door.x, iy0, 2, r.kind === 'washroom' ? 3 : iy1 - iy0 + 1);
    furnish(r, { ix0, ix1, iy0, iy1, faceY, place, hang, rug, reserve });
  }

  // the core: stairs between two lifts, and an aisle to the corridor
  reserve(STAIRS.x, STAIRS.y, STAIRS.w, STAIRS.h);
  for (const lift of LIFTS) reserve(lift.x, 3, 2, 3);
  reserve(OPENING.x, 10, OPENING.w, 5);
  place('plantTall', CORE_X + 1, 11);
  place('plantTall', CORE_X + CORE_W - 2, 11);
  hang('corkboard', 31, 1);

  // corridor: plants and lockers against the north wall, never in front of a doorway or the core
  for (const r of rooms) if (r.door?.w) reserve(r.door.x - 1, CORRIDOR.y + 1, r.door.w + 2, CORRIDOR.h - 2);
  reserve(CORE_X, CORRIDOR.y + 1, CORE_W, CORRIDOR.h - 2);
  for (let x = 2; x < W - 2; x += 5) place(x % 2 ? 'plantBush' : 'locker', x, CORRIDOR.y + 3);

  // ---- objects: rooms, signs, stairs, lifts, arrival points
  const objects = [];
  let id = 1;
  const props = (o) => Object.entries(o).filter(([, v]) => v !== null && v !== undefined).map(([name, value]) => ({ name, type: typeof value === 'boolean' ? 'bool' : 'string', value }));
  const obj = (o) => objects.push({ id: id++, rotation: 0, visible: true, width: 0, height: 0, ...o });

  for (const r of rooms) {
    if (r === lifts) continue;
    obj({ name: r.name, type: 'zone', x: (r.x + 1) * T, y: (r.y + 3) * T, width: (r.w - 2) * T, height: (r.h - 4) * T, properties: props({ opens: r.opens, label: r.label }) });
    const signX = r.door?.x !== undefined ? (r.door.x + r.door.w / 2) * T : (r.x + r.w / 2) * T;
    obj({ name: r.name, type: 'sign', x: signX, y: r.side === 'N' ? (r.y + r.h + 2.6) * T : (r.y - 0.4) * T, point: true });
  }
  // washroom fittings aren't in the tile packs: the scene draws them and makes them solid
  for (const r of rooms.filter((x) => x.kind === 'washroom')) {
    const x0 = r.x + 1, bottom = r.y + r.h - 2;
    for (const dx of [0, 2]) obj({ name: 'Stall', type: 'stall', x: (x0 + dx) * T, y: (bottom - 2) * T, width: 2 * T, height: 3 * T });
    for (const dy of [2, 3, 4]) obj({ name: 'Sink', type: 'sink', x: x0 * T, y: (r.y + 3 + dy) * T, width: T, height: T });
    for (const dy of [2, 3, 4]) obj({ name: 'Sink', type: 'sink', x: (r.x + r.w - 2) * T, y: (r.y + 3 + dy) * T, width: T, height: T });
  }
  obj({ name: 'Stairs', type: 'stairs', x: STAIRS.x * T, y: STAIRS.y * T, width: STAIRS.w * T, height: STAIRS.h * T, properties: props({ label: 'Walk up or down a floor' }) });
  obj({ name: 'stairs', type: 'arrive', x: (STAIRS.x + STAIRS.w / 2) * T, y: (STAIRS.y + STAIRS.h + 1.5) * T, point: true });
  for (const lift of LIFTS) {
    obj({ name: lift.name, type: 'lift', x: lift.x * T, y: 3 * T, width: 2 * T, height: 2 * T, properties: props({ lift: lift.id, label: 'Choose a floor' }) });
    obj({ name: lift.id, type: 'arrive', x: (lift.x + 1) * T, y: 5.5 * T, point: true });
    obj({ name: lift.name, type: 'liftdoor', x: lift.x * T, y: 1 * T, width: 2 * T, height: 2 * T });
  }
  obj({ name: 'Stairs & Lifts', type: 'sign', x: (CORE_X + CORE_W / 2) * T, y: (NORTH.y + NORTH.h + 2.6) * T, point: true });
  if (hall.entrance) {
    obj({ name: 'spawn', type: 'arrive', x: (hall.entrance.x + 2) * T, y: (hall.entrance.y - 2) * T, point: true });
    obj({ name: 'Main entrance', type: 'exit', x: hall.entrance.x * T, y: hall.entrance.y * T, width: hall.entrance.w * T, height: 3 * T, properties: props({ label: 'Campus grounds — coming soon' }) });
  }

  const tileLayer = (lid, name, data, collides) => ({
    id: lid,
    name,
    type: 'tilelayer',
    x: 0,
    y: 0,
    width: W,
    height: H,
    opacity: 1,
    visible: true,
    data,
    properties: collides ? [{ name: 'collides', type: 'bool', value: true }] : [],
  });
  return {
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
    nextlayerid: 7,
    nextobjectid: id,
    properties: [
      { name: 'floor', type: 'string', value: F.id },
      { name: 'title', type: 'string', value: `${F.name} — ${F.title}` },
    ],
    tilesets: Object.values(SHEETS).map((s) => ({ firstgid: s.firstgid, name: s.name, image: s.image, imagewidth: s.w, imageheight: s.h, tilewidth: T, tileheight: T, tilecount: s.count, columns: s.cols, margin: 0, spacing: 0 })),
    layers: [
      tileLayer(1, 'Floor', L.floor),
      tileLayer(2, 'Rugs', L.rugs),
      tileLayer(3, 'Walls', L.walls, true),
      tileLayer(4, 'Furniture', L.furniture, true),
      tileLayer(5, 'WallDecor', L.decor),
      { id: 6, name: 'Zones', type: 'objectgroup', draworder: 'topdown', x: 0, y: 0, opacity: 1, visible: true, objects },
    ],
  };
}

// ---- furniture sets per kind of room ------------------------------------------------------------------

function furnish(r, { ix0, ix1, iy0, iy1, faceY, place, hang, rug }) {
  const width = ix1 - ix0 + 1;
  const grid = (name, w, h, x0, y0, stepX, stepY, rows = 99) => {
    let n = 0;
    for (let y = y0, row = 0; y + h - 1 <= iy1 && row < rows; y += stepY, row++) for (let x = x0; x + w - 1 <= ix1; x += stepX) if (place(name, x, y)) n++;
    return n;
  };
  // first spot that's free (narrow rooms lose their middle to the walkway from the door)
  const placeFirst = (name, spots) => spots.some(([x, y]) => place(name, x, y));
  const corners = (name) => {
    place(name, ix0, iy0);
    place(name, ix1, iy1 - 1);
  };

  switch (r.kind) {
    case 'classroom':
      hang('chalkboard', ix0 + 1, faceY);
      if (width >= 11) hang('boardBlank', ix1 - 3, faceY);
      if (width >= 9) hang('aircon', ix0 + Math.floor(width / 2) - 1, faceY);
      place('teacherDesk', ix0 + 1, iy0);
      grid('schoolDesk', 1, 2, ix0 + 1, iy0 + 3, 2, 2);
      place('plantTall', ix1, iy0);
      break;
    case 'lt':
      // big B.Tech lecture theatre: lectern, two boards and a projector screen, rows of desks
      hang('boardBlank', ix0, faceY);
      hang('chalkboard', ix0 + 2, faceY);
      hang('boardBlank', ix1 - 1, faceY);
      hang('aircon', ix1 - 4, faceY);
      place('teacherDesk', ix0 + 1, iy0);
      place('plantTall', ix1, iy0);
      grid('schoolDesk', 1, 2, ix0, iy0 + 3, 2, 2);
      break;
    case 'lab':
      hang('boardChart', ix0 + 1, faceY);
      if (width >= 9) hang('aircon', ix1 - 2, faceY);
      grid('workstation', 3, 2, ix0, iy0 + 1, 4, 3);
      place('printer', ix1, iy0);
      break;
    case 'science':
      hang('boardChart', ix0 + 1, faceY);
      place('locker', ix0, iy0);
      place('shelf', ix1 - 1, iy0);
      grid('deskGrey', 3, 2, ix0 + 1, iy0 + 3, 4, 3);
      break;
    case 'library':
      hang('worldMap', ix0 + 1, faceY);
      for (let x = ix0, i = 0; x + 1 <= ix1; x += 3, i++) place(BOOKSHELVES[i % BOOKSHELVES.length], x, iy0);
      if (iy1 - iy0 > 8) for (let x = ix0, i = 3; x + 1 <= ix1; x += 6, i++) place(BOOKSHELVES[i % BOOKSHELVES.length], x, iy0 + 4);
      grid('readingTable', 3, 2, ix0 + 3, iy1 - 2, 5, 3, 1);
      place('globe', ix1, iy0 + 4);
      corners('plantTall');
      if (width >= 12) rug('rugGreen', ix0 + Math.floor(width / 2) - 1, iy0 + 5);
      break;
    case 'office':
      hang('certificate', ix0, faceY);
      hang('certificate2', ix0 + 1, faceY);
      if (width >= 7) hang('picture', ix1, faceY);
      for (const x of [ix0 + Math.floor(width / 2) - 2, ix1 - 2, ix0]) {
        if (place('bigDesk', x, iy0 + 1)) {
          place('chairGrey', x + 1, iy0 + 5);
          break;
        }
      }
      place('shelf', ix0, iy1 - 2);
      place('sofa', ix1 - 1, iy1 - 1);
      place('plantAloe', ix1, iy0);
      break;
    case 'staff':
      hang('picture', ix0 + 1, faceY);
      hang('aircon', ix1 - 2, faceY);
      grid('desk', 3, 2, ix0, iy0 + 1, 4, 3, 2);
      place('coffeeStation', ix1 - 1, iy1 - 2);
      place('sofa', ix0, iy1 - 1);
      place('plantTall', ix1, iy0);
      break;
    case 'counter':
      hang('boardPie', ix0 + 1, faceY);
      for (let x = ix0; x + 2 <= ix1; x += 4) if (place('desk', x, iy0 + 2)) place('chairGrey', x + 1, iy0);
      place('copier', ix1 - 1, iy0);
      place('sofa', ix0, iy1 - 1);
      place('armchair', ix0 + 2, iy1 - 1);
      place('plantBush', ix1, iy1 - 1);
      break;
    case 'seminar':
      hang('boardBlank', ix0 + 1, faceY);
      hang('aircon', ix1 - 2, faceY);
      grid('readingTable', 3, 2, ix0 + 1, iy0 + 3, 4, 3, 2);
      grid('chairOrange', 1, 2, ix0 + 1, iy1 - 1, 2, 2, 1);
      corners('plantTall');
      break;
    case 'moot':
      hang('picture2', ix0 + 1, faceY);
      placeFirst('bigDesk', [[ix0 + Math.floor(width / 2) - 2, iy0], [ix0, iy0], [ix1 - 2, iy0]]);
      grid('readingTable', 3, 2, ix0, iy0 + 6, 4, 3, 1);
      grid('chairOrange', 1, 2, ix0, iy1 - 1, 2, 2, 1);
      break;
    case 'auditorium':
      hang('boardBlank', ix0 + Math.floor(width / 2) - 1, faceY);
      hang('poster', ix0 + 2, faceY);
      hang('poster', ix1 - 3, faceY);
      rug('rugBlue', ix0 + Math.floor(width / 2) - 2, iy0);
      for (let y = iy0 + 3; y + 1 <= iy1; y += 2) for (let x = ix0 + 1; x <= ix1 - 1; x++) if ((x - ix0) % 7 !== 0) place('chairOrange', x, y);
      break;
    case 'studio':
      hang('boardChart', ix0 + 1, faceY);
      grid('workstation', 3, 2, ix0, iy0 + 1, 4, 3, 2);
      place('sofa', ix1 - 1, iy1 - 1);
      place('coffeeTable', ix1 - 3, iy1 - 1);
      place('plantBush', ix0, iy1 - 1);
      break;
    case 'design':
      hang('poster', ix0 + 1, faceY);
      hang('picture', ix1, faceY);
      place('cubby', ix1 - 1, iy0);
      grid('readingTable', 3, 2, ix0, iy0 + 3, 4, 3);
      place('plantBush', ix0, iy0);
      break;
    case 'canteen':
      place('vending', ix0, iy0);
      place('snacks', ix0 + 2, iy0 + 1);
      place('coffeeStation', ix0 + 4, iy0);
      place('fridge', ix0 + 6, iy0);
      hang('poster', ix0 + 9, faceY);
      grid('coffeeTable', 2, 2, ix0 + 1, iy0 + 4, 4, 3);
      place('plantTall', ix1, iy0);
      break;
    case 'workshop':
      hang('boardChart', ix0 + 1, faceY);
      place('shelf', ix0, iy0);
      place('copier', ix1 - 1, iy0);
      grid('deskGrey', 3, 2, ix0 + 1, iy0 + 4, 4, 3);
      break;
    case 'hall':
      hang('poster', ix0 + 1, faceY);
      hang('picture', ix1, faceY);
      place('sofa', ix0, iy0 + 3);
      place('sofa', ix1 - 1, iy0 + 3);
      place('plantTall', ix0, iy1 - 1);
      place('plantTall', ix1, iy1 - 1);
      rug('rugBlue', ix0 + Math.floor(width / 2) - 1, iy0 + 4);
      break;
    default:
      break; // parking stays empty
  }
}

// ---- write the files ------------------------------------------------------------------------------

const dir = new URL('../client/public/maps/', import.meta.url);
mkdirSync(dir, { recursive: true });
rmSync(new URL('college.json', dir), { force: true }); // the old single-floor draft
for (const F of FLOORS) writeFileSync(new URL(`floor-${F.id}.json`, dir), JSON.stringify(buildFloor(F)));
writeFileSync(
  new URL('floors.json', dir),
  JSON.stringify(
    { building: 'GEHU Dehradun — main building', start: 'G', floors: FLOORS.map((F) => ({ id: F.id, name: F.name, title: F.title, map: `floor-${F.id}.json` })) },
    null,
    2,
  ),
);
console.log(`wrote ${FLOORS.length} floors to ${dir.pathname}`);
