// The isles as data: every island, the two harbours and where a ship comes alongside them,
// the Guild's convoy lane, the sites a captain can discover and the sunken stone crown.
// Pure data with no three.js, shared by the simulation, the living sea, the charts and world.js.

export const ISLANDS = [
  { name: 'Saltmere', x: -60, z: -150, radius: 70, shelf: 70, style: 'tropic', seed: 1, port: 'saltmere', dockAngle: Math.PI * 0.35 },
  { name: 'Wren Cay', x: 400, z: 280, radius: 44, shelf: 60, style: 'tropic', seed: 2 },
  { name: 'Parrot Key', x: 690, z: -60, radius: 36, shelf: 55, style: 'tropic', seed: 3 },
  { name: 'Lime Rock', x: 300, z: -260, radius: 22, shelf: 40, style: 'reef', seed: 4 },
  { name: 'Fort Cinder', x: -330, z: -760, radius: 78, shelf: 45, style: 'volcanic', seed: 5, fort: true, rockColor: 0x3a302c },
  { name: 'Ash Teeth', x: 120, z: -900, radius: 30, shelf: 30, style: 'volcanic', seed: 6, rockColor: 0x3a302c },
  { name: 'Shattered Reef', x: -760, z: 120, radius: 26, shelf: 80, style: 'reef', seed: 7 },
  { name: 'Gull Spit', x: -640, z: 420, radius: 18, shelf: 60, style: 'reef', seed: 8 },
  { name: 'Coral Ribs', x: -900, z: -40, radius: 16, shelf: 55, style: 'reef', seed: 9 },
  { name: 'Bellwether', x: 880, z: 640, radius: 54, shelf: 55, style: 'tropic', seed: 10, port: 'rooks', dockAngle: -2.45 },
  { name: 'Widow Isle', x: -980, z: -420, radius: 58, shelf: 50, style: 'volcanic', seed: 11, rockColor: 0x4a3e36 },
  { name: 'Kettle Rocks', x: 760, z: -720, radius: 40, shelf: 45, style: 'tropic', seed: 12 },
  { name: 'Drowned Steps', x: -300, z: 980, radius: 46, shelf: 70, style: 'ruin', seed: 13, ruins: true, rockColor: 0x5a625c },
  { name: 'Chapel Shoal', x: 420, z: 1060, radius: 30, shelf: 60, style: 'ruin', seed: 14, ruins: true, rockColor: 0x5a625c },
  { name: 'Lantern Isle', x: 160, z: 520, radius: 28, shelf: 50, style: 'tropic', seed: 15 },
];

const dockPoint = (s) => ({ x: s.x + Math.cos(s.dockAngle) * (s.radius + 75), z: s.z + Math.sin(s.dockAngle) * (s.radius + 75) });
export const PORT_POINT = dockPoint(ISLANDS[0]);
/** Where a ship comes alongside each harbour. */
export const PORT_POINTS = Object.fromEntries(ISLANDS.filter((s) => s.port).map((s) => [s.port, dockPoint(s)]));

/** The Guild's sea lane between the two harbours, clear of every island. */
export const TRADE_ROUTE = [PORT_POINTS.saltmere, { x: 230, z: 110 }, { x: 520, z: 400 }, { x: 700, z: 520 }, PORT_POINTS.rooks];

/** Sites a captain can discover: sail within `r` metres and the Atlas inks them in. */
export const SITES = [
  { id: 'saltmere', name: 'Saltmere harbour', x: -60, z: -150, r: 260, icon: 'port' },
  { id: 'rooks', name: "Rook's Nest", x: 880, z: 640, r: 240, icon: 'port' },
  { id: 'fort', name: 'Fort Cinder', x: -330, z: -760, r: 300, icon: 'fort' },
  { id: 'lime-wreck', name: 'Wreck on Lime Rock', x: 326, z: -232, r: 90, icon: 'wreck', salvage: true },
  { id: 'ash-vents', name: 'Ash Teeth vents', x: 120, z: -900, r: 170, icon: 'vent' },
  { id: 'reef', name: 'The Shattered Reef', x: -760, z: 120, r: 220, icon: 'reef' },
  { id: 'lantern', name: 'Lantern Isle light', x: 160, z: 520, r: 180, icon: 'light' },
  { id: 'steps', name: 'The Drowned Steps', x: -300, z: 980, r: 220, icon: 'ruin' },
  { id: 'chapel', name: 'Chapel Shoal', x: 420, z: 1060, r: 200, icon: 'ruin' },
  { id: 'crown-stone', name: 'The stone crown', x: 60, z: 1180, r: 200, icon: 'crown' },
];

export const CROWN_MONUMENT = { x: 60, z: 1180 };
