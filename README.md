# Upkeep

A training log for a weekly program of three resistance sessions and three cardio sessions, built as an iPhone home-screen web app.

## Files

| File | Contents |
|---|---|
| `index.html` | Page shell and iOS home-screen settings |
| `app.css` | Design: SF Pro and New York (system fonts), light and dark |
| `data.js` | Program, sessions, exercises, alternates and substitutes |
| `app.js` | Recommendation, progression, sessions, timers, screens, backup |
| `sw.js` | Offline support |
| `manifest.webmanifest`, `icons/` | App name and icons |
| `netlify.toml` | Netlify publish settings and cache headers |

## Data

Logs are stored in the browser on the device (`localStorage`, key `upkeep.v3`). Plan → Export backup saves a JSON file; Plan → Import backup restores one. Older Upkeep exports can also be imported.

## Deploy

Netlify publishes the repository root on every push to `main`. There is no build step.
