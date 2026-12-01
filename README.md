# BLACKTIDE — Every Ship You Sink Feeds the Crown

[![make.fun bounty](https://make.fun/badge/best-pirate-game-20261130-1000.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000)
[![rank](https://make.fun/badge/best-pirate-game-20261130-1000/GAD2412/blacktide-drowned-crown/rank.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000)
[![reward](https://make.fun/badge/best-pirate-game-20261130-1000/GAD2412/blacktide-drowned-crown/reward.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000)

*Every fortune has a tide. Every captain has a price.*

An original 3D naval adventure built for [make.fun](https://make.fun)'s [best pirate game bounty](https://make.fun/bounty/best-pirate-game-20261130-1000). Captain the brig *Blacktide* through an archipelago of reefs, forts and drowned ruins, take three chart fragments from the ships that carry them, and sink the ghost galleon that holds the crown of a kingdom the sea swallowed.

**The black tide.** Every ship you send to the bottom bleeds black water where she went down. It spreads for the best part of a minute and stays for the voyage: any hull inside it drags at 70% speed, leaks, and gets no carpenter's patch. The Drowned Crown drinks it, gaining up to 40% more hull and wider whirlpools as the sea goes black. A ship that strikes and is boarded leaves the sea clean. So every fight asks the same question: sink her now, or close and board her and keep the water clear for the fight at the end.

![The sea runs black: a revenue cutter goes under between the Blacktide and the Ember Sovereign](screenshots/1-black-tide.jpg)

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
| F | board a ship that has struck, come alongside a harbour, salvage a wreck or chart a site |
| R | serve rum to lift morale |
| M | the World Atlas |
| Z (hold) | spyglass: read a sail's name, master, colours, guns and hold |
| Esc or P | heave to: settings, feats, the captains' league, the orders |
| mouse drag, wheel | look around, zoom |

On the title card you name your captain and choose one of four flags; the flag flies at the main truck and is painted on the main course.

## What makes it play

- **The black tide** (`blacktide.js`). Sinkings stain the sea (a wreck near a stain deepens it rather than stacking another); a ship inside drags and leaks, once however many stains overlap, and the tide alone never takes a hull below a quarter, so no ship is caught in a loop it cannot leave. The level shows under the objective (`Black Tide 34% · the Crown +14% hull`), on the Atlas and on the name tag of any ship inside it. The Crown takes each rise once, never the same tide twice.
- **Wind and the point of sail.** Speed follows a sailing polar: in irons into the wind, best on a broad reach. The wind backs and veers slowly.
- **The weather gauge.** Hold position upwind of a foe and the brass bezel of the compass fills. A full gauge turns the next broadside into a raking broadside: a wider arc and 60% more damage. Enemy captains work to windward to steal it from you.
- **Arcs that tell the truth.** The arc drawn on the water is the same wedge `broadsideArc()` gives the simulation, and the dotted flight over it is each gun's lay from `aimGun()`, the function the guns fire with; every ball lands inside the arc (tested in `tests/sim.test.mjs`). Red when loaded, with its range, gun count and readiness written on the water at its rim; a dull sweep while reloading; gold when raking; and a violet arc over an enemy's side the moment she runs out her guns. Sails in sight carry a name tag with what they are, their range and their hull.
- **Crew and cargo with consequences.** Gun crews set reload time and how many guns fire, topmen set speed and turning, carpenters repair under way from the stores. A heavy hold slows her; jettison stores to outrun a frigate. Grapeshot kills hands, chain shot tears canvas.
- **Three waters.** The Emerald Shoals under a high sun round Saltmere's harbour, the Ember Strait at sunset under the guns of Fort Cinder, and the Drowned Reach by moonlight, where sea mist hides the sunken temple and the stone crown.
- **A pirate legend.** Every prize, sinking, discovery and contract earns infamy, and seven ranks change the sea: Rook's Nest opens to a Freebooter, a Sea Wolf's crew never loses heart, merchants strike sooner to a Scourge of the Shoals and revenue cutters to a Terror of the Strait. Three powers keep score (the Saltmere Guild, the Ember Admiralty, the Brethren of the Coast): standing sets harbour prices and who will let you in, and the Admiralty's bounty sends Capt. Vane Hollis in the frigate *Kestrel* after you once it passes 220 gold, unless you buy a pardon. The tavern keeps a league of five rival captains, all computer-run and named as such; their fame grows while you sail, and beating Mad Ines Corra's *Scarlet Jenny* in the Ember Strait takes her off the board. Thirteen feats are kept in the browser between voyages.
- **Two harbours, a market and contracts.** Saltmere (the Guild) and Rook's Nest (the Brethren) each have a market of six goods with their own prices that drift and glut, a shipyard (repairs, four refits, three more only the Nest will fit), a tavern (hands to hire, contracts on the board, gossip) and a harbour master (standing, bounty, pardons). Sugar is cheap in Saltmere and dear in the Nest; silk the other way round. Trade goods weigh in the hold like everything else.
- **A living sea.** Guild merchantmen work the convoy lane between the two harbours, some with a revenue cutter keeping station; they keep to the lane and run rather than fight, and a shot at one brings the other about. Flotsam bobs where ships went down; sail over it to haul it in. Ten sites wait to be discovered, the Lime Rock wreck has a sea chest for divers, and gulls follow the ship and wheel over the harbours.
- **The World Atlas.** M unrolls the whole chart, inked as you sail: the three waters and the powers that hold them, the convoy lane, harbours, sites found and only rumoured, contract marks, the reef and the fog wall of the Reach, every sail seen, your own track, the voyage log and the captains' league.
- **The Drowned Crown.** The ghost galleon fights in three phases by hull: drowned-iron broadsides; the Maelstrom, whirlpool rings that glow green under the Blacktide for three seconds before they break and spin her about; and the Drowned Choir, lantern-fire falling in tight rings while she drives harder. Her weakness is the lantern-heart in her stern gallery: shot that lands abaft her mizzen does 2.2 times the harm.
- **A voyage with an ending.** A merchant who strikes her colours (board her and choose one prize), a frigate under a fort, a pair of cutters on the reef, refits in Saltmere, and the Drowned Crown waiting in the fog of the north.

## How it is made

Everything in `game/js/` was written for this game. Ships are lofted in code from hull cross-sections (`models/ship.js`) and planked, painted and flagged with canvas textures drawn at load (`models/textures.js`); islands are heightfields painted by height and slope with instanced palms and boulders (`models/island.js`); the sea is a Gerstner-wave shader (`ocean.js`) sharing its swell with the hull physics (`waves.js`), with ripples that fade before they alias, surf on every shore and the wake, bow wave and waterline foam of each hull. Sound is synthesised with the Web Audio API (`audio.js`). The only third-party code is three.js r170, vendored as `game/vendor/three.module.min.js` (MIT).

The rules are pure modules with no three.js in them: `sim.js`, `combat.js`, `crew.js`, `ai.js`, `progress.js`, `legend.js` (infamy, ranks, powers, bounty, rivals, feats), `trade.js` (markets and contracts), `boss.js` (the Crown's phases and rings), `blacktide.js` (the black tide) and `isles.js` (the archipelago as data). They have unit tests (`node --test tests/*.test.mjs`, 31 tests); `tests/e2e.mjs` plays the loop in Chrome with real key presses and clicks (43 checks: sailing, broadsides, the ship's book, the atlas, the pause menu, the Saltmere market and tavern, Rook's Nest turning away an unknown sail, the spyglass, flotsam, boarding leaving the sea clean with its own headline, sinkings staining it, the Crown's hull rising with it, the drag and leak inside it, the finale and both endings), with all off-site requests blocked.

The screenshots are taken by `tools/shots.mjs` from `?shot=` moments in `game/js/shots.js`, which start a voyage and set up a real situation with the game's own rules (placing ships, running the same discovery and legend code along a sailed track), then wait for the moment to play out. Where a moment needs time to have passed (the black water spreading after two sinkings, the tide the Crown has drunk), the shot runs the same tide rules forward in fast time rather than drawing anything by hand.

## License

MIT, see [LICENSE](LICENSE).
