# client-next

Web client for the Alfresco repository (React, Vite, TypeScript). Milestone M0: config,
English/Swedish UI, login and the app shell. See `../docs/PLAN.md` and `../design/README.md`.

## Commands

| Command | What it does |
|---------|--------------|
| `npm install` | Install dependencies |
| `npm run dev` | Dev server on http://localhost:5173, proxies `/alfresco` to `http://localhost:8080` |
| `npm run build` | Type-check (`tsc -b`) and build to `dist/` |
| `npm test` | Vitest unit tests (pure logic) |
| `npm run e2e` | Playwright + axe-core against the dev server, backend mocked. First run: `npx playwright install chromium` |

## Configuration

`public/app.config.json` is fetched (no cache) before the first render and validated by
`parseConfig` in `src/core/config/config.ts`. Invalid or missing fields fall back to defaults
and are reported with `console.warn`.

| Field | Meaning |
|-------|---------|
| `appName` | Name in the header, login page and browser title |
| `logoText`, `logoUrl` | Header logo: image if `logoUrl` is set, else the text |
| `languages` | Languages offered (`en`, `sv`) |
| `defaultLanguage` | Used until the user picks one (stored in localStorage) |
| `theme` | CSS custom properties (`--name`: value) applied to `<html>` |

`public/theme.css` is an optional per-customer stylesheet. The core styles are in a CSS cascade layer (`@layer core`), so unlayered rules in `theme.css` override them regardless of load order.

Theme precedence, lowest to highest: core defaults, then `theme.css`, then `theme` in `app.config.json`. The config values are set as inline custom properties on `<html>`, so they override the same token in `theme.css`; `theme.css` overrides the core defaults and can also style elements directly.

`nginx.conf.template` refuses the Solr tracking API (including Tomcat path-parameter tricks); `sh nginx-block-check.sh [base-url]` probes a running client (default `http://localhost:8082`) and exits non-zero on any mismatch.

## Core and custom

- `src/core/` is the product. Customers never edit it.
- `src/custom/index.ts` is the customer extension entry (currently string overrides in `messages`).
  Customer forks edit only this folder and their config files, so upstream merges stay conflict-free.
