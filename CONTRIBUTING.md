# Contributing to Armanium

Bug reports, ideas and pull requests are welcome.

## Issues

- Search the existing issues first.
- For a bug, say what you did, what you expected and what happened, with the Armanium version or
  commit, the browser and the Alfresco version.
- Remove customer names, documents, credentials and tickets from screenshots and logs.
- Security problems are reported privately, see [SECURITY.md](SECURITY.md).

## Before you write code

For anything larger than a small fix, open an issue first so we can agree on the approach.
[docs/PLAN.md](docs/PLAN.md) lists what is decided and what is deferred, and
[design/README.md](design/README.md) describes how the interface should look and behave.

If the change is only for your own installation, it probably belongs in your fork's
`client-next/src/custom/` or in `app.config.json` instead, see
[docs/FORK-GUIDE.md](docs/FORK-GUIDE.md) and [docs/CONFIG.md](docs/CONFIG.md).

## Setup

You need a running Alfresco repository; [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) explains how
to start the local stack. Then:

```bash
cd client-next
npm install
npm run dev
```

## Rules for a change

- Product code goes in `client-next/src/core/`. `src/custom/` stays empty upstream; it is
  reserved for forks.
- Code, comments and commit messages are in English.
- Every text the user sees goes through the dictionaries, in both `en.ts` and `sv.ts`.
- The client works against a stock repository through the public REST API. A change must not
  require anything installed in Alfresco.
- No integrations with other products in the core, except for document editing. An integration
  belongs in a fork's `src/custom/`; if the core lacks the hook your fork needs, open an issue
  for that extension point.
- Actions are offered from the node's `allowableOperations`, not from guesses about roles.
- Lists from the repository (sites, people, groups, folders) must page and filter.
- Keep to WCAG 2.1 AA: everything works with the keyboard, has an accessible name and keeps
  the contrast of the theme tokens.
- A new option goes in `app.config.json` with its validation and a row in `docs/CONFIG.md`.
- No new dependency for something a few lines can do.

## Tests

Run these in `client-next/` before you open a pull request:

```bash
npm run build
```

```bash
npm test
```

```bash
npm run e2e
```

- Logic gets a unit test (Vitest). A new or changed view gets a path in the Playwright tests,
  which also run the axe accessibility checks.
- The Playwright tests use a mocked backend. The mock must return only what the real API
  returns for the same request, or it hides bugs.
- Say in the pull request what you checked against a real repository.

## Pull requests

- One topic per pull request, from a branch in your fork, against `main`.
- A short imperative subject line that says what changes, and why in the body when it is not
  obvious.
- Update the documentation the change touches (`client-next/README.md`, `docs/CONFIG.md`).

## Licence

Armanium is licensed under the [Apache License, Version 2.0](LICENSE). By submitting a
contribution you agree that it is licensed under the same terms (section 5 of the licence), and
that you have the right to submit it.
