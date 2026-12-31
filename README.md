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

- High school (NFHS): 2:00 periods, near fall 2, 3, and 4, 1:00 sudden victory, two 30-second tiebreakers, then a 30-second ultimate tiebreaker. No riding time.
- College (NCAA): 3:00, 2:00, 2:00, near fall 2, 3, and 4, riding time, 1:00 sudden victory, then a 30-second ride-out for each wrestler.

Takedown is 3 points in both rule sets. Freestyle and Greco-Roman are not included.

Position scoring is enforced: takedowns only from neutral; escape and reversal only from the bottom; near fall and fall only for the wrestler on top. Stalling, cautions, and penalties stay available from any position. The live bout screen has a Cautions tab with a section for each wrestler. The first two cautions for a wrestler are warnings; every later caution awards 1 point to the opponent. The Caution pad button uses the same counts. The penalty sheet includes Locked hands, counted separately from other penalties: the opponent receives 1 point on the first and second locked-hands calls, 2 points on the third, and the fourth call is a disqualification. High school book marks use TV for technical violations, including locked hands, P for illegal holds or unnecessary roughness, UCM for unsportsmanlike conduct, and FMC for flagrant misconduct. Period choices are written as Top, Down, Neutral, and Defer. Other penalties keep the usual chart. If regulation ends tied, sudden victory is 1:00 for both high school and college. High school then wrestles two 30-second tiebreakers to completion, and if still tied a 30-second ultimate tiebreaker. College keeps its sudden-victory ride-out sequence. A fall, technical fall, default, or DQ records the elapsed match time, shown with the official abbreviation such as F 2:14 or TF 4:25. The period clock can be corrected with −5s / −1s / +1s / +5s. Remaining time cannot go below zero, and added time cannot exceed the period length by more than 30 seconds.

Tap a period cell on the scoring table to correct that wrestler's actions for the period. You can delete a mistaken action or change it, such as near fall 2 to near fall 3 or a takedown awarded to the wrong wrestler. The table, points, and control rebuild from the remaining actions. Undo reverses a table edit the same way it reverses other bout changes. Finished bouts in the book can be corrected the same way; the saved score, result, and team points update with the correction. An edit that would be illegal for the position at that moment is refused and the score stays as it was.

On the live bout screen, Space starts and pauses the period clock. Left arrow scores green and right arrow scores red: tap count is the point value, and the move depends on control. In neutral, three taps score a takedown. The bottom wrestler scores an escape with one tap or a reversal with two. The top wrestler scores near fall 2, 3, or 4 with that many taps. The count is shown on that wrestler's side, then scored after a short pause if it is legal. Pin, stalling, penalties, cautions, and clock correction stay on the buttons.

Finished bouts stay in this browser's scorebook. There is no account and no server sync.

Each finished bout on the session scorebook list has a Delete control. Confirming removes that bout from the book, drops the team points it awarded, and leaves it out of the scouting report and later CSV or print exports. The bout detail page still has Delete from book, with the same confirmation. Deleting one bout does not clear the rest of the session book.

High school bout setup starts with 107, 114, 121, 127, 133, 139, 145, 152, 160, 172, 189, 215, and 285. College starts with 125, 133, 141, 149, 157, 165, 174, 184, 197, and 285. Weight classes can be added, changed, removed, reordered, or sorted for the active ruleset, so the same scorer can be used for girls wrestling or another division. Edited lists stay in this browser, separately for high school and college, and can be restored to the defaults. Bout setup, roster weight entry, and Finish match completeness use the current list for that ruleset. Finished bouts keep the weight they were scored at, even if that class is later removed from the list.

When every weight in the active ruleset list has at least one finished bout, Finish match saves the dual: both school names, ruleset, final team score, every bout result, and the finish time. Weights that have not wrestled stay listed as open. Finish match can still save after a confirmation that names those missing weights. Saving clears the live bout, session book, and team score. The next dual asks for two new school names and keeps roster wrestlers unless a school name is replaced. Saved matches stay in the match log with school names, final team score, and date.

The Completed duals tab lists those saved duals. Open any finished dual to review its bouts, scores, and results. Opening a review does not start the next dual or replace the current dual. After Finish match, the Next dual screen still waits for the two school names; use Completed duals to review the dual that was just saved without starting that next dual.

Deleting a saved match, or the current dual as a whole, asks for a delete password stored in this browser. The first whole-match delete sets that password. A wrong password deletes nothing. After the password is accepted, a confirmation is still required. Single-bout delete stays on the earlier confirmation and does not use this password.

Dual-meet team points use the two roster team names. A finished bout awards 3 for a decision, 4 for a major decision, 5 for a technical fall, and 6 for a fall, forfeit, default, or disqualification. Violations can deduct team points without changing the bout score. Team-score entries stay with the session and appear in CSV and printable exports.
