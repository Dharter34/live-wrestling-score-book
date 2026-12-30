# Live Wrestling Score Book

Mat-side folkstyle scorer for high school and college bouts. Green and red wrestlers, a period clock, the usual scoring buttons, and a session scorebook that stays in the browser after a refresh.

## Run

```bash
npm install
npm run dev
```

Open the local URL Vite prints. Production build:

```bash
npm run build
npm run preview
```

## What it scores

- High school (NFHS): 2:00 periods, near fall 2 and 3, sudden victory, two tiebreakers, ultimate tiebreaker. No riding time.
- College (NCAA): 3:00, 2:00, 2:00, near fall 2, 3, and 4, riding time, 2:00 sudden victory and tiebreaker rounds.

Takedown is 3 points in both rule sets. Freestyle and Greco-Roman are not included.

Finished bouts stay in this browser's scorebook. There is no account and no server sync.
