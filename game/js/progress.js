// The voyage: which foes carry the three chart fragments, what the captain is told to do next,
// and when the Drowned Reach opens. Pure state; world.js places the ships, ui.js shows the words.

export const ENCOUNTERS = [
  {
    id: 'wren',
    fragment: true,
    title: 'The Gilded Wren',
    brief: 'A fat merchant brig runs the Emerald Shoals west of Saltmere. Her master carries a fragment of the Crown chart. Make her strike her colours.',
    ships: [
      { id: 'wren', name: 'Gilded Wren', kind: 'merchant', cls: 'merchant', x: 520, z: 120, heading: 2.6, hull: 120, guns: 4, maxSpeed: 7.4, crew: { gunners: 8, riggers: 6, carpenters: 2 }, loot: { gold: 160, supplies: 30, powder: 30, crew: 6 } },
    ],
  },
  {
    id: 'sovereign',
    fragment: true,
    title: 'The Ember Sovereign',
    brief: 'The frigate Ember Sovereign guards Fort Cinder to the south. Her captain keeps a fragment of the chart in his sea-chest. Take the weather gauge before you close.',
    ships: [
      { id: 'sovereign', name: 'Ember Sovereign', kind: 'navy', cls: 'frigate', x: -120, z: -620, heading: 0.4, hull: 220, guns: 8, maxSpeed: 8.6, length: 32, beam: 8.5, crew: { gunners: 16, riggers: 8, carpenters: 4 }, loot: { gold: 220, supplies: 40, powder: 60, crew: 8 } },
    ],
  },
  {
    id: 'patrol',
    fragment: true,
    title: 'The Shattered Reef patrol',
    brief: 'Two revenue cutters hunt in pairs over the Shattered Reef to the east. A fragment of the chart sails with them. Keep them both on one side.',
    ships: [
      { id: 'cutter-a', name: 'Lantern', kind: 'navy', cls: 'cutter', x: -700, z: 260, heading: 1.2, hull: 110, guns: 4, maxSpeed: 9.6, length: 20, beam: 5.6, crew: { gunners: 8, riggers: 6, carpenters: 2 }, loot: { gold: 90, supplies: 25, powder: 40, crew: 4 } },
      { id: 'cutter-b', name: 'Hearth', kind: 'navy', cls: 'cutter', x: -760, z: 330, heading: 1.3, hull: 110, guns: 4, maxSpeed: 9.6, length: 20, beam: 5.6, crew: { gunners: 8, riggers: 6, carpenters: 2 }, loot: { gold: 90, supplies: 25, powder: 40, crew: 4 } },
    ],
  },
  {
    id: 'crown',
    fragment: false,
    finale: true,
    title: 'The Drowned Crown',
    brief: 'The chart is whole. In the fog of the Drowned Reach to the north rides the galleon that sank with the old king, and the Crown with her. Sink her.',
    ships: [
      { id: 'crown', name: 'The Drowned Crown', kind: 'ghost', cls: 'galleon', x: 80, z: 900, heading: 3.1, hull: 420, guns: 10, maxSpeed: 7.8, length: 38, beam: 10, morale: 1, crew: { gunners: 22, riggers: 10, carpenters: 4 }, loot: { gold: 600, supplies: 0, powder: 0, crew: 0 } },
    ],
  },
];

export function makeCampaign() {
  return { stage: 0, fragments: 0, defeated: new Set(), reachOpen: false, won: false, lost: false };
}

export function encounterOf(shipId) {
  return ENCOUNTERS.find((e) => e.ships.some((s) => s.id === shipId));
}

/** Record a beaten ship; a fragment is won when every ship of its encounter is beaten. */
export function onShipDefeated(c, shipId) {
  c.defeated.add(shipId);
  const enc = encounterOf(shipId);
  if (!enc) return null;
  const done = enc.ships.every((s) => c.defeated.has(s.id));
  if (!done) return null;
  if (enc.fragment) c.fragments += 1;
  if (c.fragments >= 3) c.reachOpen = true;
  if (enc.finale) c.won = true;
  c.stage = Math.min(ENCOUNTERS.length - 1, ENCOUNTERS.findIndex((e) => !e.ships.every((s) => c.defeated.has(s.id))));
  if (c.stage < 0) c.stage = ENCOUNTERS.length - 1;
  return enc;
}

/** The objective line the HUD shows. */
export function objective(c) {
  if (c.won) return 'The Drowned Crown is yours.';
  if (c.reachOpen) return 'Sail north into the Drowned Reach and sink the Drowned Crown.';
  const next = ENCOUNTERS.find((e) => !e.finale && !e.ships.every((s) => c.defeated.has(s.id)));
  return next ? `Fragment ${c.fragments + 1} of 3: ${next.title}` : '';
}

export function currentBrief(c) {
  if (c.reachOpen && !c.won) return ENCOUNTERS[3].brief;
  const next = ENCOUNTERS.find((e) => !e.finale && !e.ships.every((s) => c.defeated.has(s.id)));
  return next?.brief ?? '';
}
