import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  boutHasMaterialProgress,
  createBout,
  endPeriod,
  finishBout,
  recordPin,
  scoreCaution,
  scoreMove,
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
    match = scoreMove(match, "red", "reversal", 2_300);
    assert.deepEqual(scores(match), { green: 6, red: 3 });
    assert.equal(match.position, "red");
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

  it("sends a tied high school bout to sudden victory", () => {
    let match = bout();
    match = endPeriod(match, 2_000);
    match = endPeriod(match, 2_000);
    match = endPeriod(match, 2_000);
    assert.equal(match.status, "live");
    assert.equal(match.periods[match.periodIndex].short, "SV");
    match = scoreMove(match, "red", "takedown", 3_000);
    assert.equal(match.pending, "sudden");
  });

  it("records a fall and keeps the running score", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = recordPin(match, "green", 2_500);
    assert.equal(match.result?.winType, "fall");
    assert.equal(match.result?.greenScore, 3);
  });

  it("classifies a major decision", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreMove(match, "green", "takedown", 2_100);
    match = scoreNearFall(match, "green", 2, 2_200);
    match = finishBout(match, "green", "major", 2_300);
    assert.equal(match.result?.label, "Major Decision");
    assert.equal(match.result?.greenScore, 8);
  });

  it("rejects a four-point near fall in high school", () => {
    let match = bout();
    match = scoreNearFall(match, "green", 4, 2_000);
    assert.deepEqual(scores(match), { green: 0, red: 0 });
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
