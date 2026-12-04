<p align="center">
  <img src="https://raw.githubusercontent.com/DeadsmileGames/launcher/main/public/readme.png" width="120px" alt="Deadsmile Games">
</p>

<h3 align="center">

`Deadsmile Games API`

</h3>

<p align="center">
  <img src="https://img.shields.io/badge/STATUS-OPERATIONAL-green" alt="Status: Operational">
  <img src="https://img.shields.io/badge/VERSION-1.7.2-gold" alt="Version 1.7.2">
  <img src="https://img.shields.io/badge/PLATFORM-API-red" alt="Platform: API">
  <img src="https://img.shields.io/badge/TECH-Node.js%20%7C%20Express%20%7C%20PostgreSQL-blue" alt="Node.js, Express and PostgreSQL">
  <img src="https://img.shields.io/badge/LICENSE-Proprietary-lightgrey" alt="License: Proprietary">
</p>

<p align="center">
  The API powering Deadsmile Games accounts, games, the website and Windows launcher.
</p>

<p align="center">
  Proprietary software. See LICENSE for usage restrictions.
</p>

<p align="center">
  <a href="https://deadsmilegames.onrender.com">Website</a>
  •
  <a href="https://github.com/DeadsmileGames/launcher">Launcher</a>
  •
  <a href="https://github.com/DeadsmileGames/API/issues">Issues</a>
</p>


## What it powers

The service provides the shared backend for Deadsmile Games accounts, profiles, game entitlements, news, videos, site updates, careers, support and the Windows launcher.

## Main API areas

- `/api/auth` and `/api/account` — account access, profiles and settings.
- `/api/games`, `/api/library` and `/api/launcher` — game catalog, entitlements and launcher services.
- `/api/newswire`, `/api/videos`, `/api/soundtracks` and `/api/site-updates` — published content and versioned release notes, including image metadata.
- `/api/site-pages/access/:pageKey` — public website page-access status.
- `/api/search` — typo-tolerant, multilingual content search with local synonym expansion; search text is not sent to an external translation service.
- `/api/careers` — published positions and signed-in applications.
- `/api/admin` — protected studio publishing, release management and per-page access switches.
- `/api/health` — service health check.

## Local development

Requires Node.js 24 or newer and a PostgreSQL database.

```bash
npm ci
npm run db:migrate
npm run dev
```

Copy `.env.example` to `.env` and configure the database URL, frontend/backend URLs, and independent `SESSION_SECRET` and `DATA_ENCRYPTION_KEY` values. For a new database, run `npm run db:bootstrap` before `npm run db:migrate`. Existing databases need a backup before applying migrations. The production start command applies pending migrations automatically.

## Project conventions

Authentication uses secure server-side sessions. Browser write requests must include the CSRF token returned by `/api/csrf`. Database changes belong in a new, ordered SQL migration; do not edit migrations that have already been applied. Website page restrictions are evaluated only for requests originating from configured frontend origins so the native Launcher and Companion can continue using their shared content APIs. The page switch controls website visibility; it must not be used as the sole authorization boundary for confidential data.
