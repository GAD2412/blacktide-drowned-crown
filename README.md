# BLACKTIDE: The Drowned Crown

[![make.fun bounty](https://make.fun/badge/best-pirate-game-20261130-1000.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000)
[![rank](https://make.fun/badge/best-pirate-game-20261130-1000/GAD2412/blacktide-drowned-crown/rank.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000)
[![reward](https://make.fun/badge/best-pirate-game-20261130-1000/GAD2412/blacktide-drowned-crown/reward.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000)

*Every fortune has a tide. Every captain has a price.*

An original 3D naval adventure built for [make.fun](https://make.fun)'s [best pirate game bounty](https://make.fun/bounty/best-pirate-game-20261130-1000). Captain the brig *Blacktide* through an archipelago of reefs, forts and drowned ruins, take three chart fragments from the ships that carry them, and sink the ghost galleon that holds the crown of a kingdom the sea swallowed.

![The Blacktide under sail](screenshots/1-adventure.jpg)

## Play

Static files, no build step, no network:

```
node serve.ts        # then open http://localhost:8080 in desktop Chrome
```

| Keys | Order |
| --- | --- |
| A / D | helm to port / starboard |
| W / S | make or shorten sail (furled, battle sail, plain sail, all plain sail) |
| Q / E | fire the port / starboard broadside |
| 1 2 3 | round shot (hulls), chain shot (sails), grapeshot (crews) |
| C or Tab | the ship's book: move hands between guns, rigging and carpentry; jettison or serve cargo |
| F | board a ship that has struck, or come alongside Saltmere quay |
| R | serve rum to lift morale |
| M | unroll the chart |
| mouse drag, wheel | look around, zoom |

## What makes it play

- **Wind and the point of sail.** Speed follows a sailing polar: in irons into the wind, best on a broad reach. The wind backs and veers slowly.
- **The weather gauge.** Hold position upwind of a foe and the brass bezel of the compass fills. A full gauge turns the next broadside into a raking broadside: a wider arc and 60% more damage. Enemy captains work to windward to steal it from you.
- **Arcs that tell the truth.** The arc drawn on the water is the same wedge `broadsideArc()` gives the simulation, and the dotted flight over it is each gun's lay from `aimGun()`, the function the guns fire with; every ball lands inside the arc (tested in `tests/sim.test.mjs`). Gold when loaded, a red sweep while reloading, sea-green when raking, and a red arc over an enemy's side the moment she runs out her guns.
- **Crew and cargo with consequences.** Gun crews set reload time and how many guns fire, topmen set speed and turning, carpenters repair under way from the stores. A heavy hold slows her; jettison stores to outrun a frigate. Grapeshot kills hands, chain shot tears canvas.
- **Three waters.** The Emerald Shoals under a high sun round Saltmere's harbour, the Ember Strait at sunset under the guns of Fort Cinder, and the Drowned Reach by moonlight, where sea mist hides the sunken temple and the stone crown.
- **A voyage with an ending.** A merchant who strikes her colours (board her and choose one prize), a frigate under a fort, a pair of cutters on the reef, refits in Saltmere, and the Drowned Crown waiting in the fog of the north.

## How it is made

Everything in `game/js/` was written for this game. Ships are lofted in code from hull cross-sections (`models/ship.js`) and planked, painted and flagged with canvas textures drawn at load (`models/textures.js`); islands are heightfields painted by height and slope with instanced palms and boulders (`models/island.js`); the sea is a Gerstner-wave shader (`ocean.js`) sharing its swell with the hull physics (`waves.js`), with ripples that fade before they alias, surf on every shore and the wake, bow wave and waterline foam of each hull. Sound is synthesised with the Web Audio API (`audio.js`). The only third-party code is three.js r170, vendored as `game/vendor/three.module.min.js` (MIT).

Rules are pure modules with unit tests (`node --test tests/sim.test.mjs`); `tests/e2e.mjs` plays the loop in Chrome with real key presses, with all off-site requests blocked.

## License

MIT, see [LICENSE](LICENSE).
