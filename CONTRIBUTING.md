# Contributing to Umbraloom

Thank you for your interest in contributing. This project is early and evolving; clear issues and focused pull requests are welcome.

## Before you start

- Read [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and [SECURITY.md](SECURITY.md).
- For non-trivial changes, open an issue first so the approach can be agreed on.
- Keep changes scoped to one concern.

## Requirements

- Node.js **22.12.0** or later (see [.nvmrc](.nvmrc)).
- pnpm **11.28.5** (the repository pins this in `packageManager`).

## Local setup

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm test
pnpm lint
pnpm format:check
```

Run the CLI after building:

```bash
node packages/cli/dist/index.js --help
```

## Development workflow

1. Fork the repository and create a topic branch from `main`.
2. Make the change with tests and documentation.
3. Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages.
4. Sign off every commit with the [Developer Certificate of Origin](https://developercertificate.org/):
   ```bash
   git commit -s
   ```
   This adds a `Signed-off-by: Name <email>` line using your configured Git identity. No CLA is required.
5. For user-visible changes, add a changeset:
   ```bash
   pnpm changeset
   ```
6. Open a pull request and complete the PR template.

## DCO

All contributions must be signed off under the Developer Certificate of Origin. By adding the sign-off you certify that you have the right to submit the contribution under the project's license.

## AI-assisted contributions

AI-assisted contributions are welcome. The human contributor remains responsible for correctness, licensing, and the final review. Please mention significant AI assistance in the pull request description. The DCO sign-off is still required.

## Pull requests

- Keep the pull request focused and link the related issue.
- CI must pass on all supported platforms.
- Add or update tests for behavior changes.
- Update `README.md` and `README.en.md` together for user-facing changes.
- Do not report security vulnerabilities in public issues or pull requests; follow [SECURITY.md](SECURITY.md).

## Code style

- TypeScript strict mode is enabled.
- Prefer small, explicit interfaces and functions.
- Validate data at boundaries; trust typed contracts inside the project.
- Choose a design pattern only when it addresses a real axis of change.

## License

By contributing, you agree that your contributions are licensed under [Apache License 2.0](LICENSE).
