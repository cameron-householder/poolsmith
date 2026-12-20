# Poolsmith

Pool care for homeowners, and a direct line to local pool pros.

Poolsmith helps pool owners keep their water balanced: log a test, get plain instructions on what to add, and follow a care guide for each part of the season. When the pool gets away from them, it connects them with a weekly service company nearby. It starts in Oklahoma.

It's built by a former pool tech, after five years on routes in California.

## Repository

| Path | What it is | Status |
|---|---|---|
| [`packages/chem`](packages/chem) | Water chemistry engine: pool volume, chemical dosing and water balance (LSI), tested against published reference values | In progress |
| [`apps/web`](apps/web) | Homeowner app: pool profile, test log, dosing, history, Oklahoma season guides | Scaffolded: tokens, fonts, engine wired in |

## Roadmap

1. **Chemistry engine.** Volume, dosing and water balance, as a standalone, well-tested package.
2. **Homeowner app.** Works without an account; save your pool and test history if you want to.
3. **Find weekly service.** A request goes to one local company, not five.
4. **Tools for pool companies.** Routes, readings and service reports, starting from the customers the app sends them.

## Development

Requires Node 22 or newer.

```bash
npm ci
npm test
npm run typecheck
npm run build
```

CI runs the same commands on Node 22 and 24 for every push and pull request.

Deploying, and the two keys the host needs: [docs/DEPLOY.md](docs/DEPLOY.md).
