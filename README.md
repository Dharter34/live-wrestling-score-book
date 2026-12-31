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

- High school (NFHS): 2:00 periods, near fall 2, 3, and 4, sudden victory, two tiebreakers, ultimate tiebreaker. No riding time.
- College (NCAA): 3:00, 2:00, 2:00, near fall 2, 3, and 4, riding time, 2:00 sudden victory and tiebreaker rounds.

Takedown is 3 points in both rule sets. Freestyle and Greco-Roman are not included.

Position scoring is enforced: takedowns only from neutral; escape and reversal only from the bottom; near fall and fall only for the wrestler on top. Stalling, cautions, and penalties stay available from any position. The period clock can be corrected with −5s / −1s / +1s / +5s. Remaining time cannot go below zero, and added time cannot exceed the period length by more than 30 seconds.

Finished bouts stay in this browser's scorebook. There is no account and no server sync.

Dual-meet team points use the two roster team names. A finished bout awards 3 for a decision, 4 for a major decision, 5 for a technical fall, and 6 for a fall, forfeit, default, or disqualification. Violations can deduct team points without changing the bout score. Team-score entries stay with the session and appear in CSV and printable exports.
