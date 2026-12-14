# Changelog

All notable changes to Umbraloom will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- P0 engineering scaffold: pnpm workspace, engine, CLI, and test-kit packages.
- CLI entry point with planned command shells and dependency composition.
- Testing foundation with a temporary directory helper, fake clock, and sequential ID generator.
- Apache-2.0 license, bilingual README, community files, CI, and release scaffolding.
- P1 local index and folder storage backend with file-based locking.
- Personal and team Core creation, joining, listing, and default-Core switching.
- Project attachment through `.umbraloom/project.yaml`, upward pointer resolution, and Core-side project records.
- CLI commands for Core and project management, plus a `doctor` command.
