# Roadmap

**Status: proposal, open for comments.** Nothing here is final. Comment on the
line you disagree with, or add what is missing.

## Goal

Every new backend starts from this repo and is ready to build features on the
first day, with the common mistakes already blocked.

Three rules decide what belongs here:

1. **Useful to every project.** If only one project needs it, it stays there.
2. **Enforced, not only documented.** A rule that matters is a test, a lint
   rule or a CI check. Docs explain why.
3. **Light by default.** Large features are optional and easy to remove.

## Stages

Each item is its own small pull request, with the problem, how to reproduce it
and a test that proves the fix.

### 1. Fix the foundation

- [ ] Migration commands work on Windows, macOS and Linux
- [ ] Entities match the migrated schema, with a command that checks it
- [ ] Auth and configuration hardening
- [ ] `/health` reports the real state of the database and Redis
- [ ] A duplicate value returns `409`, not a generic `400`
- [ ] Validation messages are fully translated to Arabic
- [ ] Dependency updates, and a supported Node.js version in Docker

### 2. Lock the door

- [ ] CI on every pull request: typecheck, lint, tests, migration check, and
      e2e on real Postgres and Redis
- [ ] Routes need a login unless marked `@Public()`
- [ ] Secret scanning, in the git hook and in CI
- [ ] Automatic dependency update pull requests

### 3. Start a project in minutes

- [ ] `pnpm init:project`: sets the name, ports and containers, generates real
      secrets, and can remove the `articles` example
- [ ] A module generator that follows `docs/ADD_A_MODULE.md`
- [ ] Ready deployment workflow

### 4. AI agents follow the same rules

- [ ] `AGENTS.md` and `CLAUDE.md`: short, project facts only
- [ ] `docs/PROJECT_CONTEXT.md` and `docs/open-items.md` templates
- [ ] Shared Claude Code settings that keep agents away from `.env` files

Personal agent settings stay in each developer's own config.

### 5. Major upgrades

- [ ] NestJS 12
- [ ] TypeORM 1.x
- [ ] BullMQ in place of Bull, which the docs already name

## Open decisions

| #   | Question                                                                         | Suggestion                                                |
| --- | -------------------------------------------------------------------------------- | --------------------------------------------------------- |
| 1   | NestJS 12 now or later?                                                          | After CI exists, so the upgrade is tested                 |
| 2   | Which optional modules: OTP, payments, S3 uploads, notifications, multi-tenancy? | Start with the ones we rebuilt in the last three projects |
| 3   | Should existing projects receive fixes from here?                                | Case by case, listed in a changelog                       |

## How to contribute

- One topic per pull request, reviewed before merge.
- Say what changed, how you tested it, and whether every project benefits.
- Report security problems privately to the maintainers, not in a public issue
  or pull request.
