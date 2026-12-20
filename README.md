# Elemental Battleground

[Play the game](https://elemental-battleground.vercel.app/) in a desktop browser or on a phone in landscape. This repository contains the game, built with React, TypeScript, Vite and the Canvas 2D API.

## Run locally

Use Node.js 24 and npm. From the project root:

```sh
npm ci
npm run dev
```

Open the local address printed by Vite (normally http://127.0.0.1:3000). Guest play needs no keys. Saves are specific to the browser, profile and origin. Local development, the production preview and the live game do not share local saves. Keep one active game tab when testing changes to a save.

## Optional cloud saves

Copy [.env.example](.env.example) to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the same Supabase project, then restart Vite. Vite embeds these values in the browser build. Never put database passwords, secret keys or service-role keys in this file. Keep it out of Git.

For a new development database, review and apply the [Supabase migrations](supabase/migrations) in timestamp order. Use a disposable test account for sign-in and conflict testing. Do not reapply migrations to a restored production project. If restoring access to an existing project, recover its browser settings from the owning dashboard instead of creating a new database.

## Verify

| Command | Checks |
| --- | --- |
| `npm run lint` | TypeScript (`tsc --noEmit`) |
| `npm test` | Logic, save migrations, combat, progression and UI regressions |
| `npm run test:browser` | Headless browser checks, including the two opt-in cases skipped by the default suite |
| `npm run build` | Production assets and service worker in `dist/` |
| `npm run preview` | Local production preview after a build |

For browser tests, install Chromium once with `npx playwright install chromium`, or set `$env:BROWSER_CHANNEL = 'chrome'` in PowerShell to use an installed Chrome. The tests start their own local servers and use isolated browser contexts.

For an offline check, open the production preview while online and let the service worker finish installing. Close all game tabs, then reopen the same address offline. The game shell, artwork, fonts and title video are cached. Music streams and cloud synchronization require a connection. An updated version takes over after the last tab using the previous worker closes; there is no forced reload during battle.
