# Design

A portfolio for people who hire senior and principal engineers. Each system Can built runs on the page as a small moving model, so a reader can watch it work and break it before reading about it.

Dial: ENERGY 2 / RHYTHM 2 / MOTION 3

## Decisions

- **One stage for all scenes.** The same dots travel from one system to the next, so the page reads as one piece and not as a list of cards.
- **Every scene tells its story by itself.** When it comes on, it plays its acts in order: first the problem, then what was built. Few visitors press a button, so nothing important waits for one. Whoever does press one gets that act and nothing else.
- **One sentence above the scene** says what is happening right now. The text beside it says what Can did.
- **Results stay.** The list of acts keeps what came out of each one, so two choices can be compared. These numbers are measured in the running model and never typed in.
- **Time can be dragged.** Where everything follows from the time (leak, records), the time axis is a slider.
- **Black and light themes.** The page follows the visitor's system and has a switch. A choice is stored only if it differs from the system.
- **Eight colour roles.** `src/index.css` gives each a light and a dark value, and the canvas reads the same ones, so both themes stay in step. Green marks tracks, links and passed checks. Orange marks failures, always with a cross.
- **B612.** This typeface was drawn for Airbus cockpit screens. It stays readable at small sizes and fits the instrument look.
- **Text beside the scene, or below it on phones.** The scene stays in view while its text is read.
- **Native scrolling.** Nothing takes over the wheel. The bar shows all sections, and links jump straight to them.
- **Motion shows what the system does.** There is no glow, shimmer or decoration. Pause stops everything, and visitors who ask for less motion get slower scenes that fade instead of flying.

## Adding a scene

- Extend `Scene` in `src/stage.ts`, then add it to `SECTIONS` in `src/App.tsx`.
- A dot is work, a track is where work moves, a hole is where it waits, and a box does the work. A dashed box is empty.
- Give it `acts`, each with a name and a script. A script calls `this.say()` for each step and `this.result()` for what came out. It has to work whatever the last act left behind.
- A sentence has at most 78 characters, so it fits on two lines on a phone. The tests check that.
- Set `again = false` if the scene goes on without an act, as traffic does. Otherwise the last act repeats.
- If everything follows from the time, give it a `time`, and the page lays a slider on its axis.
- Write numbers with `pen.count(22, 'served')`: the number in bold, then what it counts.
- Anything a visitor can press on the canvas needs a button in the text too, for keyboards and screen readers.
- If a number is made up or calculated, say so next to it.
- Add the rule it shows to `scripts/scenes.test.mjs`, then run `npm test`.
