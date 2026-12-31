import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  adjustPeriodClock,
  boutHasMaterialProgress,
  CLOCK_CORRECT_MARGIN_MS,
  canAwardPin,
  canScoreMove,
  canScoreNearFall,
  controlLabel,
  createBout,
  currentPeriod,
  bookResultLabel,
  elapsedMatchMs,
  endPeriod,
  finishBout,
  periodClockCapMs,
  positionChoiceLabel,
  positionFromChoice,
  recordPin,
  toBookEntry,
  scoreCaution,
  cautionStatus,
  periodNotation,
  scoreMove,
  nearFallChoices,
  scoreNearFall,
  scorePenalty,
  scoreStalling,
  scores,
  setPosition,
  setRunning,
  startMedicalClock,
  stopMedicalClock,
  syncBout,
  syncClock,
} from "./rules.ts";

function bout(ruleset: "nfhs" | "ncaa" = "nfhs") {
  return createBout({
    ruleset,
    weight: "157",
    green: { name: "Green", team: "North" },
    red: { name: "Red", team: "South" },
    now: 1_000,
  });
}

describe("folkstyle scoring", () => {
  it("scores takedown, escape, reversal, and near fall", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreNearFall(match, "green", 3, 2_100);
    match = scoreMove(match, "red", "escape", 2_200);
    match = scoreMove(match, "green", "takedown", 2_250);
    match = scoreMove(match, "red", "reversal", 2_300);
    assert.deepEqual(scores(match), { green: 9, red: 3 });
    assert.equal(match.position, "red");
  });

  it("allows a takedown from neutral", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    assert.deepEqual(scores(match), { green: 3, red: 0 });
    assert.equal(match.position, "green");
    assert.equal(controlLabel(match.position), "Green in control");
  });

  it("rejects an escape from neutral", () => {
    let match = bout();
    match = scoreMove(match, "red", "escape", 2_000);
    assert.deepEqual(scores(match), { green: 0, red: 0 });
    assert.equal(match.position, "neutral");
    assert.equal(match.actions.length, 0);
    assert.equal(canScoreMove(match.position, "red", "escape"), false);
  });

  it("rejects an escape by the top wrestler", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreMove(match, "green", "escape", 2_100);
    assert.deepEqual(scores(match), { green: 3, red: 0 });
    assert.equal(match.position, "green");
  });

  it("allows an escape by the bottom wrestler", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreMove(match, "red", "escape", 2_100);
    assert.deepEqual(scores(match), { green: 3, red: 1 });
    assert.equal(match.position, "neutral");
    assert.equal(controlLabel(match.position), "Neutral");
  });

  it("rejects a reversal by the top wrestler", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreMove(match, "green", "reversal", 2_100);
    assert.deepEqual(scores(match), { green: 3, red: 0 });
    assert.equal(match.position, "green");
  });

  it("rejects a near fall from neutral", () => {
    let match = bout();
    match = scoreNearFall(match, "green", 2, 2_000);
    assert.deepEqual(scores(match), { green: 0, red: 0 });
    assert.equal(match.position, "neutral");
    assert.equal(canScoreNearFall(match.position, "green"), false);
  });

  it("rejects a near fall by the bottom wrestler", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreNearFall(match, "red", 3, 2_100);
    assert.deepEqual(scores(match), { green: 3, red: 0 });
    assert.equal(match.position, "green");
  });

  it("allows a near fall by the top wrestler", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreNearFall(match, "green", 3, 2_100);
    assert.deepEqual(scores(match), { green: 6, red: 0 });
    assert.equal(match.position, "green");
  });

  it("rejects a takedown while someone is on top", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreMove(match, "green", "takedown", 2_100);
    match = scoreMove(match, "red", "takedown", 2_200);
    assert.deepEqual(scores(match), { green: 3, red: 0 });
    assert.equal(match.position, "green");
    assert.equal(canScoreMove("green", "red", "takedown"), false);
  });

  it("awards a fall only to the wrestler on top", () => {
    let match = bout();
    match = recordPin(match, "green", 2_000);
    assert.equal(match.status, "live");
    match = scoreMove(match, "green", "takedown", 2_100);
    match = recordPin(match, "red", 2_200);
    assert.equal(match.status, "live");
    assert.equal(canAwardPin(match.position, "green"), true);
    match = recordPin(match, "green", 2_300);
    assert.equal(match.result?.winType, "fall");
  });

  it("keeps stalling, cautions, and penalties available from any position", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreStalling(match, "green", 2_100);
    match = scoreCaution(match, "red", 2_200);
    match = scorePenalty(match, "green", "technical", 2_300);
    assert.equal(match.stalling.green, 1);
    assert.equal(match.cautions.red, 1);
    assert.deepEqual(scores(match), { green: 3, red: 1 });
  });

  it("labels period-start choices by corner color", () => {
    assert.equal(positionChoiceLabel("top", "green"), "Green takes top");
    assert.equal(positionChoiceLabel("top", "red"), "Red takes top");
    assert.equal(positionChoiceLabel("down", "green"), "Green takes down");
    assert.equal(positionChoiceLabel("down", "red"), "Red takes down");
    assert.equal(positionFromChoice("top", "green"), "green");
    assert.equal(positionFromChoice("down", "green"), "red");
    assert.equal(positionFromChoice("down", "red"), "green");
  });

  it("adds and subtracts period time within the clock cap", () => {
    let match = bout();
    match = adjustPeriodClock(match, -5_000, 2_000);
    assert.equal(match.remainingMs, 115_000);
    assert.equal(match.running, false);
    match = adjustPeriodClock(match, -1_000, 2_000);
    match = adjustPeriodClock(match, 1_000, 2_000);
    match = adjustPeriodClock(match, 5_000, 2_000);
    assert.equal(match.remainingMs, 120_000);
    match = adjustPeriodClock(match, 40_000, 2_000);
    assert.equal(match.remainingMs, currentPeriod(match).durationMs + CLOCK_CORRECT_MARGIN_MS);
    assert.equal(periodClockCapMs(match), 150_000);
    match.remainingMs = 2_000;
    match = adjustPeriodClock(match, -5_000, 2_000);
    assert.equal(match.remainingMs, 0);
    assert.equal(match.pending, "period");
    match = adjustPeriodClock(match, 5_000, 2_000);
    assert.equal(match.remainingMs, 5_000);
    assert.equal(match.pending, null);
  });

  it("pauses a running period clock before correcting it", () => {
    let match = bout();
    match = setRunning(match, true, 0);
    match = adjustPeriodClock(match, -5_000, 4_000);
    assert.equal(match.running, false);
    assert.equal(match.remainingMs, 111_000);
  });

  it("leaves injury time unchanged when the period clock is corrected", () => {
    let match = bout();
    match = startMedicalClock(match, "green", "injury", 0);
    match = syncBout(match, 10_000);
    const injuryLeft = match.injuryRemainingMs.green;
    match = adjustPeriodClock(match, -5_000, 10_000);
    assert.equal(match.injuryRemainingMs.green, injuryLeft);
    assert.equal(match.medicalActive?.kind, "injury");
    assert.equal(match.remainingMs, 115_000);
  });

  it("walks the stalling chart and disqualifies on the fifth call", () => {
    let match = bout();
    match = scoreStalling(match, "red", 2_000);
    assert.deepEqual(scores(match), { green: 0, red: 0 });
    match = scoreStalling(match, "red", 2_100);
    match = scoreStalling(match, "red", 2_200);
    match = scoreStalling(match, "red", 2_300);
    assert.deepEqual(scores(match), { green: 4, red: 0 });
    match = scoreStalling(match, "red", 2_400);
    assert.equal(match.pending, "dq-stall");
  });

  it("turns the third caution into a point", () => {
    let match = bout();
    match = scoreCaution(match, "green", 2_000);
    match = scoreCaution(match, "green", 2_100);
    match = scoreCaution(match, "green", 2_200);
    assert.deepEqual(scores(match), { green: 0, red: 1 });
  });

  it("awards no points for the first two cautions, then 1 for each later caution", () => {
    let match = bout();
    match = scoreCaution(match, "green", 2_000);
    assert.deepEqual(scores(match), { green: 0, red: 0 });
    assert.equal(match.actions[0]?.notation, "C");
    assert.equal(cautionStatus(match, "green").firstWarningUsed, true);
    assert.equal(cautionStatus(match, "green").secondWarningUsed, false);
    assert.equal(cautionStatus(match, "green").next, "warning");
    match = scoreCaution(match, "green", 2_100);
    assert.deepEqual(scores(match), { green: 0, red: 0 });
    assert.equal(match.actions[1]?.notation, "C");
    assert.equal(cautionStatus(match, "green").secondWarningUsed, true);
    assert.equal(cautionStatus(match, "green").next, "penalty");
    match = scoreCaution(match, "green", 2_200);
    assert.deepEqual(scores(match), { green: 0, red: 1 });
    assert.equal(match.actions[2]?.notation, "C1");
    assert.equal(match.cautions.green, 3);
    match = scoreCaution(match, "green", 2_300);
    assert.deepEqual(scores(match), { green: 0, red: 2 });
    assert.equal(match.actions[3]?.notation, "C1");
    assert.equal(match.actions[3]?.points, 1);
    match = scoreCaution(match, "red", 2_400);
    assert.deepEqual(scores(match), { green: 0, red: 2 });
    assert.equal(match.cautions.red, 1);
    assert.equal(match.actions[4]?.notation, "C");
    assert.equal(cautionStatus(match, "red").next, "warning");
    assert.equal(periodNotation(match, "green", "p1"), "C C (C1) C1");
    assert.equal(periodNotation(match, "red", "p1"), "C");
  });

  it("awards college riding time at the end of regulation", () => {
    let match = bout("ncaa");
    match = setPosition(match, "green");
    match = setRunning(match, true, 0);
    match = syncClock(match, 61_000);
    match = setRunning(match, false, 61_000);
    match = endPeriod(match, 61_000);
    match = endPeriod(match, 61_000);
    match = endPeriod(match, 61_000);
    assert.equal(match.status, "finished");
    assert.equal(match.result?.winType, "decision");
    assert.equal(match.result?.greenScore, 1);
  });

  it("sends a tied high school bout to 1:00 sudden victory", () => {
    let match = bout();
    match = endPeriod(match, 2_000);
    match = endPeriod(match, 2_000);
    match = endPeriod(match, 2_000);
    assert.equal(match.status, "live");
    assert.equal(match.periods[match.periodIndex].short, "SV");
    assert.equal(match.remainingMs, 60_000);
    match = scoreMove(match, "red", "takedown", 3_000);
    assert.equal(match.pending, "sudden");
  });

  it("uses a 1:00 sudden victory for college", () => {
    let match = bout("ncaa");
    match = endPeriod(match, 2_000);
    match = endPeriod(match, 2_000);
    match = endPeriod(match, 2_000);
    assert.equal(match.status, "live");
    assert.equal(match.periods[match.periodIndex].short, "SV");
    assert.equal(match.remainingMs, 60_000);
    assert.equal(match.periods[match.periodIndex].durationMs, 60_000);
  });

  it("sends a still-tied high school sudden victory to 30-second tiebreakers", () => {
    let match = bout();
    match = endPeriod(match, 2_000);
    match = endPeriod(match, 2_000);
    match = endPeriod(match, 2_000);
    match = endPeriod(match, 3_000);
    assert.equal(match.status, "live");
    assert.equal(match.periods[match.periodIndex].id, "tb1-1");
    assert.equal(match.remainingMs, 30_000);
    match = setPosition(match, "green");
    match = endPeriod(match, 4_000);
    assert.equal(match.status, "live");
    assert.equal(match.periods[match.periodIndex].id, "tb1-2");
    assert.equal(match.remainingMs, 30_000);
    match = setPosition(match, "red");
    match = endPeriod(match, 5_000);
    assert.equal(match.status, "live");
    assert.equal(match.periods[match.periodIndex].id, "utb");
  });

  it("sends a still-tied college sudden victory to 30-second ride-outs", () => {
    let match = bout("ncaa");
    match = endPeriod(match, 2_000);
    match = endPeriod(match, 2_000);
    match = endPeriod(match, 2_000);
    match = endPeriod(match, 3_000);
    assert.equal(match.status, "live");
    assert.equal(match.periods[match.periodIndex].id, "ro1");
    match = setPosition(match, "green");
    match = endPeriod(match, 4_000);
    match = setPosition(match, "red");
    match = endPeriod(match, 5_000);
    assert.equal(match.status, "finished");
    assert.equal(match.result?.winner, "red");
    assert.equal(match.result?.rideOut, true);
    assert.equal(match.actions.at(-1)?.kind, "rideout");
  });

  it("keeps wrestling a high school tiebreaker after a score", () => {
    let match = bout();
    match = endPeriod(match, 2_000);
    match = endPeriod(match, 2_000);
    match = endPeriod(match, 2_000);
    match = endPeriod(match, 3_000);
    match = setPosition(match, "green");
    match = scoreMove(match, "red", "escape", 3_500);
    assert.equal(match.pending, null);
    assert.equal(match.status, "live");
    assert.deepEqual(scores(match), { green: 0, red: 1 });
  });

  it("records a fall and keeps the running score", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = recordPin(match, "green", 2_500);
    assert.equal(match.result?.winType, "fall");
    assert.equal(match.result?.greenScore, 3);
  });

  it("records elapsed match time when a wrestler wins by fall", () => {
    let match = bout();
    match = setRunning(match, true, 0);
    match = syncClock(match, 14_000);
    match = setRunning(match, false, 14_000);
    match = endPeriod(match, 14_000);
    match = setPosition(match, "green");
    match = setRunning(match, true, 14_000);
    match = syncClock(match, 28_000);
    match = recordPin(match, "green", 28_000);
    assert.equal(match.result?.winType, "fall");
    assert.equal(match.result?.fallTimeMs, 134_000);
    assert.equal(match.result?.label, "Fall · F 2:14");
    assert.equal(elapsedMatchMs(match), 134_000);
    const entry = toBookEntry(match);
    assert.equal(entry.fallTimeMs, 134_000);
    assert.equal(bookResultLabel(entry), "F 2:14");
    assert.equal(bookResultLabel({ winType: "fall", resultLabel: "Fall" }), "Fall · F");
  });

  it("classifies a major decision", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreNearFall(match, "green", 3, 2_100);
    match = scoreMove(match, "red", "escape", 2_200);
    match = scoreMove(match, "green", "takedown", 2_250);
    match = finishBout(match, "green", "major", 2_300);
    assert.equal(match.result?.label, "Major Decision · MD");
    assert.equal(match.result?.greenScore, 9);
  });

  it("offers near fall 2, 3, and 4 in high school and college", () => {
    assert.deepEqual(nearFallChoices("nfhs"), [2, 3, 4]);
    assert.deepEqual(nearFallChoices("ncaa"), [2, 3, 4]);
  });

  it("scores a high school four-point near fall", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreNearFall(match, "green", 4, 2_100);
    assert.deepEqual(scores(match), { green: 7, red: 0 });
    assert.equal(match.actions.at(-1)?.notation, "N4");
    assert.equal(match.position, "green");
  });

  it("pauses the period clock while injury time runs", () => {
    let match = bout();
    match = setRunning(match, true, 0);
    match = setRunning(match, false, 5_000);
    assert.equal(match.remainingMs, 115_000);
    match = startMedicalClock(match, "green", "injury", 5_000);
    assert.equal(match.medicalActive?.kind, "injury");
    match = syncBout(match, 35_000);
    assert.equal(match.injuryRemainingMs.green, 60_000);
    assert.equal(match.remainingMs, 115_000);
    match = stopMedicalClock(match, 35_000);
    match = setRunning(match, true, 35_500);
    match = syncBout(match, 95_500);
    assert.equal(match.remainingMs, 55_000);
  });

  it("stops injury at zero without finishing the bout", () => {
    let match = bout();
    match.injuryRemainingMs.green = 5_000;
    match = startMedicalClock(match, "green", "injury", 0);
    match = syncBout(match, 10_000);
    assert.equal(match.injuryRemainingMs.green, 0);
    assert.equal(match.medicalActive, null);
    assert.equal(match.status, "live");
  });

  it("only runs one wrestler medical clock at a time", () => {
    let match = bout();
    match = startMedicalClock(match, "green", "injury", 0);
    match = startMedicalClock(match, "red", "blood", 1_000);
    assert.equal(match.medicalActive?.side, "red");
    assert.equal(match.medicalActive?.kind, "blood");
  });

  it("uses the progressive penalty chart", () => {
    let match = bout();
    match = scorePenalty(match, "green", "technical", 2_000);
    match = scorePenalty(match, "green", "illegal", 2_100);
    match = scorePenalty(match, "green", "roughness", 2_200);
    assert.deepEqual(scores(match), { green: 0, red: 4 });
  });

  it("scores the four locked-hands calls as 1, 1, 2, then DQ", () => {
    let match = bout();
    match = scorePenalty(match, "green", "locked", 2_000);
    assert.deepEqual(scores(match), { green: 0, red: 1 });
    assert.equal(match.lockedHands.green, 1);
    assert.equal(match.chart.green, 0);
    assert.equal(match.actions.at(-1)?.kind, "penalty");
    assert.equal(match.actions.at(-1)?.label, "Locked hands");
    assert.equal(match.actions.at(-1)?.detail, "locked");
    assert.equal(match.actions.at(-1)?.notation, "TV1");
    assert.equal(match.actions.at(-1)?.beneficiary, "red");
    match = scorePenalty(match, "green", "locked", 2_100);
    assert.deepEqual(scores(match), { green: 0, red: 2 });
    assert.equal(match.actions.at(-1)?.notation, "TV1");
    match = scorePenalty(match, "green", "locked", 2_200);
    assert.deepEqual(scores(match), { green: 0, red: 4 });
    assert.equal(match.actions.at(-1)?.notation, "TV2");
    match = scorePenalty(match, "green", "locked", 2_300);
    assert.equal(match.pending, "dq-chart");
    assert.equal(match.actions.at(-1)?.notation, "DQ");
    assert.equal(match.actions.at(-1)?.label, "Locked hands");
    assert.equal(match.lockedHands.green, 4);
  });

  it("does not score locked hands from the other-penalty chart", () => {
    let match = bout();
    match = scorePenalty(match, "green", "technical", 2_000);
    match = scorePenalty(match, "green", "illegal", 2_100);
    match = scorePenalty(match, "green", "locked", 2_200);
    assert.deepEqual(scores(match), { green: 0, red: 3 });
    assert.equal(match.actions.at(-1)?.notation, "TV1");
    assert.equal(match.chart.green, 2);
    assert.equal(match.lockedHands.green, 1);
    match = scorePenalty(match, "red", "locked", 2_300);
    match = scorePenalty(match, "red", "locked", 2_400);
    match = scorePenalty(match, "red", "locked", 2_500);
    match = scorePenalty(match, "red", "locked", 2_600);
    assert.equal(match.pending, "dq-chart");
    assert.equal(match.pendingSide, "red");
    assert.equal(match.chart.red, 0);
    assert.equal(match.lockedHands.red, 4);
  });

  it("detects material progress for back-to-setup warnings", () => {
    let match = bout();
    assert.equal(boutHasMaterialProgress(match), false);
    match = scoreMove(match, "green", "takedown", 2_000);
    assert.equal(boutHasMaterialProgress(match), true);
    match = bout();
    match = setRunning(match, true, 0);
    match = syncClock(match, 5_000);
    assert.equal(boutHasMaterialProgress(match), true);
  });
});
