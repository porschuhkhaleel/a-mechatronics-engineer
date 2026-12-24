# A Mechatronics Engineer

A first-person job sim that teaches mechatronics. See [SPEC.md](SPEC.md) for the
full brief and [SIMPLIFICATIONS.md](SIMPLIFICATIONS.md) for where it differs from real life.

**Status:** milestone 1, the feel prototype (Student job 1), restyled, plus Mozi the cat. She is
pure company: she never gives hints, money or advantages (`src/game/catMood.ts`, `src/render/cat.ts`).

Hints read the bench as it stands (`src/sim/hints.ts`); a second click offers the job's `solution`
from `src/content/jobs.ts`. Notes are kept in this browser only (`src/save/notes.ts`).

```
npm install
npm run dev      # play at http://localhost:5173
npm test         # simulation tests
npm run build    # type check and production build
```

| Folder | Holds |
|---|---|
| `src/sim` | Circuit solver, bench, multimeter, damage, judging. No rendering code. |
| `src/content` | Part values and jobs, as data |
| `src/render` | Three.js scene, models, hands, wires |
| `src/render/look.ts` | Every shared colour, surface, light level and 3D font. Start here to adjust the look |
| `src/ui` | HTML overlays and sound |
| `src/save` | Settings in localStorage |
| `src/game` | Input, and everything that ties the rest together |
| `tests/play` | Browser play-through helper for development |
