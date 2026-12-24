# A Mechatronics Engineer

A first-person job sim that teaches mechatronics. See [SPEC.md](SPEC.md) for the
full brief and [SIMPLIFICATIONS.md](SIMPLIFICATIONS.md) for where it differs from real life.

**Status:** milestone 2, the complete Student rank: breadboard, eight jobs, faults, reports, stars,
notebook, hints, electricity view, saving. XP, pay and the other ranks come later. Mozi the cat is
pure company: she never gives hints, money or advantages (`src/game/catMood.ts`, `src/render/cat.ts`).

Hints read the bench as it stands (`src/sim/hints.ts`); a second click offers the job's `solution`
from `src/content/jobs.ts`. Notes and progress are kept in this
browser only; Settings can save them to a file and load them again (`src/save`).

A job is one entry in `src/content/jobs.ts`. Faults are data in `src/content/faults.ts`: each names the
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
