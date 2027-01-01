# Machine

A browser incremental game about building a machine from gears, belts and cranks. See [SPEC.md](SPEC.md) for the design.

Layer 1 is built. Run `npm install`, then `npm run build`, and open `dist/machine.html` in a browser.

| Command | What it does |
|---|---|
| `npm test` | Rules, save and runaway-combo tests |
| `npm run typecheck` | Type checks |
| `npm run browser` | Plays the built file in a real browser (needs Playwright) |
| `npm run pacing -- 48 4` | Simulated players for 48 hours, 4 runs each. Add `casual:oddity` or similar as a third argument to pick players and branches |
