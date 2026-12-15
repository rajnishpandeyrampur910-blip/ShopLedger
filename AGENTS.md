# Repository Guidelines

## Project Structure & Module Organization

This is a small Node.js/Express application. `server.js` creates the app and mounts API routes from `routes/`. Business rules live in `lib/` (inventory, orders, pricing, tax, coupons, ledger, and reports). The browser interface and assets are under `public/`; persistent sample data is in `data/db.json`; shop and tax defaults are in `config.js`. `docs/architecture.svg` diagrams the verified application and order flow. No separate test directory is present.

## Build, Test, and Development Commands

Run commands from the project root:

- `npm install` installs dependencies listed in `package.json`.
- `npm start` launches `node server.js`; the default local URL is `http://localhost:3000` (override with `PORT`).
- `npm test` currently prints “Error: no test specified” and exits unsuccessfully. There is no configured build, lint, or test suite.

## Coding Style & Naming Conventions

Follow the existing CommonJS JavaScript style (`require` / `module.exports`) and two-space indentation. Keep route handlers in `routes/` and reusable business logic in `lib/`; use descriptive lower camelCase functions and variables. Preserve the project’s existing semicolon and single-quote conventions. No formatter or linter is configured, so keep changes consistent with adjacent code.

## Testing Guidelines

There is no test framework or coverage requirement configured. For behavior changes, manually exercise the relevant API flow locally and inspect the resulting data carefully. In particular, order placement and cancellation affect `data/db.json`; use a disposable copy when a check could alter the sample records. Do not claim `npm test` validates behavior.

## Commit & Pull Request Guidelines

The repository contains no Git commits to establish a commit-message convention. Use a short imperative subject, such as `Fix stock release on cancellation`. A pull request should explain the observed behavior, the change, and how it was checked; include screenshots for visible UI changes and link a related issue when one exists.

## Security & Configuration

`config.js` contains shop details and an admin key used by the export endpoint. Treat these as configuration values, do not expose real credentials in commits, and review access checks when changing admin routes. The app stores operational data in a local JSON file; avoid overwriting real data during development.
