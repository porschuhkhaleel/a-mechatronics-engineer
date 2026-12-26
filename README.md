# A Mechatronics Engineer

A first-person job sim that teaches mechatronics. See [SPEC.md](SPEC.md) for the
full brief and [SIMPLIFICATIONS.md](SIMPLIFICATIONS.md) for where it differs from real life.

**Status:** 1.2.0, milestone 6: the whole career is in. Student rank (eight jobs on 9 V), Intern rank (eight jobs on 12 V: motors, gears,
fuses, relays, flyback diodes, an H-bridge, belts and bearings), Junior engineer rank (eight jobs on 24 V: sensors,
PWM, a PLC programmed in ladder or instruction list, compressed air, a pick-and-place station) and Engineer rank (twelve jobs in a pickle
factory: eight on the 400 V line with contactors, overload relays, three-phase motors, stop chains and lockout, and four
on the delivery vans, with a four-cylinder engine and a V8) and Lead engineer rank (eight shifts with several tickets at once, and
an endless night shift after the last one), with pay, experience and a tool shop.
In the factory there is no bench: spares come out of a bag, and the player walks from place to place (`src/content/viewpoints.ts`).
Since then: the mouse does everything, and players can give a key to whatever they like (`src/ui/keys.ts`), "Solve it for me"
(`src/sim/moves.ts` works out the steps, `src/game/demo.ts` performs them on the real bench), a picture for the wall and
things for the desk (`src/content/decor.ts`), and a test page (in the menu) that tries out the main functions without saving anything.
It can also play every job being solved, or one rank of them: about 41 minutes for everything, 18 for the Lead engineer.
A first launch starts with two short multimeter tutorials; the Tutorial button brings them back at any time. Mozi the cat is
pure company: she never gives hints, money or advantages (`src/game/catMood.ts`, `src/render/cat.ts`). So is Antar, the robot
on the bench supply (on top of the cabinet in the factory): he jumps, twists and dances when he feels like it, and nothing can be
done with him. Each move is one line in `src/game/antarMood.ts`; the model is `src/render/antar.ts`.

Hints read the bench as it stands (`src/sim/hints.ts`); a second click offers the job's `solution`
from `src/content/jobs.ts`. The Lead engineer has no "Solve it for me": there every problem has exactly three hints
(`src/content/leadHints.ts`, counted in `src/game/hintBook.ts`). Notes and progress are kept in this
browser only; Settings can save them to a file and load them again (`src/save`).

In the factory you stand in front of the machine and walk between a few places (`src/content/viewpoints.ts`, `src/game/floor.ts`).
The safety rules are off, lock, test, then touch (`src/game/safety.ts`), and every minute the line stands costs a little of the
fee, never in relaxed mode (`DOWNTIME` in `src/game/wallet.ts`). Three-phase power is `src/sim/threePhase.ts` and
`src/sim/plant.ts`, with values in `src/content/plantData.ts`. Esc goes back one step from anything (`src/ui/back.ts`).

Control-lab jobs are judged by a test run: a script in the job that works the buttons on the real bench and checks what
happens (`src/sim/labJudge.ts`). The PLC is `src/sim/plc.ts`; its instruction list
is read and written in `src/sim/instructions.ts`, the drawing on the grid is `src/sim/ladderGrid.ts`, and the programming
screen `src/ui/ladder.ts` keeps the two in step (symbols in `src/content/ladderSvg.ts`, for the screen and for paper). the air `src/sim/air.ts`, their values `src/content/labData.ts`.

A shift is a job with `tickets` (`src/content/leadJobs.ts`). Each ticket is an ordinary job on a machine from `src/content/tickets.ts`,
with a price per minute, and `needs` when its air or its power comes from the machine of another ticket. While that one is down,
the terminals here are really empty (`src/sim/links.ts`). The clock, the costs and the cheapest order are `src/game/shift.ts`;
`src/content/nightShift.ts` makes up the nights from a seed. A fault can have a `knock`: something it broke before you came.
The design is written down in [docs/lead-design.md](docs/lead-design.md).

The last rank has its own place, Works 2 at the harbour (`src/render/harbour.ts`, `src/render/harbourMachines.ts`, `site: 'harbour'` on a job).
Once in a shift the player can hire Jette for one machine; she is paid out of their savings when it runs, and things from the shop
can be sold for that (`hire`, `help` in `src/game/shift.ts`, `sell` in `src/save/progress.ts`). See [docs/harbour-design.md](docs/harbour-design.md).

A job solved for the player counts as done but gives no stars and no pay. "Check everything" on the test page solves each
job with each of its faults out of sight (`src/sim/selfCheck.ts`); the same check runs in `tests/checks.test.ts`. The
player's picture stays in this browser and is not part of the save file.

A job is one entry in `src/content/jobs.ts`, `internJobs.ts`, `juniorJobs.ts`, `engineerJobs.ts`, `engineJobs.ts` or `leadJobs.ts`, a machine one in `machines.ts`, a
tutorial one in `lessons.ts`, a shop item one in `shop.ts`. Faults are data in `src/content/faults.ts`: each names the
measurement that proves it, and the tests check that the claim is true on the simulated board.

```
npm install
npm run dev      # play at http://localhost:5173
npm test         # simulation tests
npm run build    # type check and production build
```

| Folder | Holds |
|---|---|
| `src/sim` | Circuit solver, bench, multimeter, damage, judging. No rendering code. |
| `src/content` | Part values, jobs, faults, notebook pages and diagrams, as data |
| `src/render` | Three.js scene, models, hands, wires |
| `src/render/look.ts` | Every shared colour, surface, light level and 3D font. Start here to adjust the look |
| `src/ui` | HTML overlays and sound |
| `src/save` | Progress, notes and settings in localStorage, and the save file |
| `src/game` | Input, and everything that ties the rest together |
| `tests/play` | Browser play-through helper for development |
