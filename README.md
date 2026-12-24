# A Mechatronics Engineer

A first-person cartoon job sim that teaches mechatronics. See [SPEC.md](SPEC.md) for the
full brief and [SIMPLIFICATIONS.md](SIMPLIFICATIONS.md) for where it differs from real life.

**Status:** milestone 1, the feel prototype (Student job 1).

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
| `src/ui` | HTML overlays and sound |
| `src/save` | Settings in localStorage |
| `src/game` | Input, and everything that ties the rest together |
| `tests/play` | Browser play-through helper for development |
