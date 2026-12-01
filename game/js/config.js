// Tuning constants shared by the simulation, the renderer and the tests.
// Pure data: no DOM, no three.js, so node --test can import it.

export const PALETTE = {
  deepSea: 0x103c4c,
  turquoise: 0x299c9c,
  parchment: 0xe8d5aa,
  gold: 0xbd904f,
  pirateRed: 0x9f342e,
  ink: 0x2a1d12,
};

export const WORLD = {
  size: 2400, // playable square, centred on the origin (metres)
  edgeMargin: 60,
};

// Sailing. Speeds are m/s; the player brig makes ~11 knots on a beam reach.
export const SAIL = {
  levels: 3, // 0 = furled, 1 = battle sails, 2 = half, 3 = full
  accel: 1.4, // m/s^2 towards target speed
  decel: 0.9,
  turnRate: 0.62, // rad/s at full steerage
  minSteerSpeed: 1.5, // below this the rudder loses bite
  rudderResponse: 3.2, // how fast the rudder follows the helm
  noGoAngle: (38 * Math.PI) / 180, // closer than this to the eye of the wind = in irons
  ironsFactor: 0.12,
};

export const CANNON = {
  gravity: 9.8,
  muzzleHeight: 2.2,
  halfArc: (26 * Math.PI) / 180,
  rakingHalfArc: (36 * Math.PI) / 180,
  baseReload: 5.5, // seconds with a full gun crew and steady morale
  ammo: {
    round: { label: 'Round shot', range: 150, flight: 1.35, hull: 7, sail: 0.012, crew: 0.12, powder: 1 },
    chain: { label: 'Chain shot', range: 105, flight: 1.05, hull: 1.8, sail: 0.06, crew: 0.1, powder: 1 },
    grape: { label: 'Grapeshot', range: 75, flight: 0.8, hull: 1.0, sail: 0.008, crew: 0.75, powder: 1 },
  },
  rakingMultiplier: 1.6,
};

export const GAUGE = {
  radius: 320, // the weather gauge only counts between ships this close
  chargeTime: 7, // seconds upwind of the foe to fill the gauge
  decay: 0.35, // per second when not holding the gauge
};

export const CREW = {
  gunsPerGunner: 0.5, // two hands per gun
  baseSpeedRiggers: 6,
  repairPerCarpenter: 0.32, // hull points per second per carpenter while supplies last
  supplyPerHull: 0.12, // supplies spent per hull point repaired
  capacity: 140, // cargo weight before the hull drags
};

export const PLAYER_SHIP = {
  name: 'Blacktide',
  class: 'brig',
  length: 26,
  beam: 7.2,
  maxSpeed: 9.5,
  hull: 160,
  guns: 6, // per side
  crew: 26,
};
