# Contributing

Thank you for contributing to PolyMarket Market Data.

## Before changing code

1. Read README.md and docs/ARCHITECTURE.md.
2. Check existing issues and pull requests.
3. Open an issue before undertaking a substantial redesign.
4. Never include credentials, private keys, or personal data.

## Development workflow

1. Fork or clone the repository.
2. Create a feature branch.
3. Set up the backend and frontend as documented in README.md.
4. Make a focused change.
5. Add or update tests.
6. Update documentation when behavior changes.
7. Run the required checks.
8. Open a pull request.

Example:

```bash
git switch -c feature/outcome-panel-improvement
```

## Required checks

From backend/:

```bash
python -m unittest discover -s tests -v
```

From frontend/:

```bash
npm ci
npm run build
npm run lint
```

Also perform relevant manual checks from docs/TESTING.md.

## Code conventions

### Python

- Use explicit type annotations for public interfaces.
- Use Decimal for financial calculations where practical.
- Keep network I/O asynchronous.
- Re-raise asyncio.CancelledError.
- Cancel and await background tasks during cleanup.
- Do not hide upstream failures behind fabricated values.

### TypeScript and React

- Maintain one definition for each shared type.
- Keep TypeScript checking enabled in the build.
- Do not replace useful types with any to bypass errors.
- Cancel pending requests when components unmount.
- Ignore stale responses after event selection changes.
- Keep token IDs internal where a human-readable name is available.

## Data contracts

Changes to backend response fields may require updates to:

- backend/app/models.py
- Backend route serializers
- frontend/src/types.ts
- Frontend consumers
- Tests and API documentation

Check missing data, zero prices, empty books, and sparse histories.

## Pull request expectations

Describe:

- The problem and intended behavior.
- The files or components changed.
- Tests run and their results.
- Screenshots for visible UI changes.
- Any API, configuration, or deployment changes.

Do not claim tests were run unless you actually ran them.

## Licensing

By submitting a contribution, you agree that your contribution may be
distributed under the repository's MIT License.

Only submit material you have the right to contribute.