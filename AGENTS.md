# Repository rules and instructions

Read this before changing code in this repository.

## Planning

1. Keep a task list in `TASKS.md`. Break every request into the smallest parts
   that can be implemented and tested independently; tick them off as they land.
2. Add a line to `CHANGELOG.md` for every landed change, including small fixes.
3. If a request is ambiguous or destructive, ask before implementing it.

## Builds and tests

- **All builds are tested on GitHub Actions CI, not on a local device.** Use the
  workflow in `.github/workflows/` as the source of truth for build commands.
- Local unit/type checks are fine for fast feedback, but they are not the final
  verification. Never claim a build is verified unless CI ran it.
- The pinned toolchain lives in `.toolchain/`. Use it for local checks; do not
  commit generated build output.
- Add tests for new logic, especially grouping, session/session-safety and
  scoring code. Keep tests offline and deterministic.

## Code conventions

- Server code lives in `src/`; Flask blueprints in `src/routes/`.
- Native clients: `gui/android/`, `app/ios/`. Web client: `ui/` (Preact/TypeScript).
- Keep the tolerant JSON style on the iOS client; servers older than the current
  release must keep working.
- Never log tokens, passwords or request credentials.

## Security

- Admin-only features must stay admin-only on the server; UI checks are not
  enough.
- Arbitrary shell execution must be opt-in by the server operator, audit-logged,
  time-limited and disabled by default.
- User-submitted text is stored, never executed. Keep it out of git.
