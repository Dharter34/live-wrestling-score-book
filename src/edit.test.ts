import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createBout,
  deleteBookAction,
  deleteBoutAction,
  endPeriod,
  finishBout,
  periodNotation,
  reviseBookAction,
  reviseBoutAction,
  scoreCaution,
  scoreMove,
  scoreNearFall,
  scores,
  setPosition,
  toBookEntry,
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

describe("scoring table corrections", () => {
  it("deleting a mistaken takedown removes those 3 points and returns control to the position before that takedown", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    assert.deepEqual(scores(match), { green: 3, red: 0 });
    assert.equal(match.position, "green");
    const takedownId = match.actions[0]!.id;
    const corrected = deleteBoutAction(match, takedownId);
    assert.ok(corrected);
    assert.deepEqual(scores(corrected), { green: 0, red: 0 });
    assert.equal(corrected.position, "neutral");
    assert.equal(periodNotation(corrected, "green", "p1"), "");
    assert.equal(corrected.actions.length, 0);
  });

  it("returns control to the earlier position when a later takedown is deleted", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreMove(match, "red", "escape", 2_100);
    match = scoreMove(match, "red", "takedown", 2_200);
    assert.equal(match.position, "red");
    const laterTakedown = match.actions[2]!.id;
    const corrected = deleteBoutAction(match, laterTakedown);
    assert.ok(corrected);
    assert.deepEqual(scores(corrected), { green: 3, red: 1 });
    assert.equal(corrected.position, "neutral");
    assert.equal(periodNotation(corrected, "red", "p1"), "E1");
  });

  it("changing a near fall from 2 to 3 updates the score by 1", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreNearFall(match, "green", 2, 2_100);
    assert.deepEqual(scores(match), { green: 5, red: 0 });
    const nearFallId = match.actions[1]!.id;
    const corrected = reviseBoutAction(match, nearFallId, { type: "nearfall", points: 3 });
    assert.ok(corrected);
    assert.deepEqual(scores(corrected), { green: 6, red: 0 });
    assert.equal(periodNotation(corrected, "green", "p1"), "(T3) N3");
    assert.equal(corrected.position, "green");
  });

  it("awards a takedown to the other wrestler when it was scored on the wrong side", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    const takedownId = match.actions[0]!.id;
    const corrected = reviseBoutAction(match, takedownId, { type: "actor", actor: "red" });
    assert.ok(corrected);
    assert.deepEqual(scores(corrected), { green: 0, red: 3 });
    assert.equal(corrected.position, "red");
    assert.equal(periodNotation(corrected, "green", "p1"), "");
    assert.equal(periodNotation(corrected, "red", "p1"), "(T3)");
  });

  it("refuses a correction that would be illegal for the position at that moment", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreNearFall(match, "green", 2, 2_100);
    const takedownId = match.actions[0]!.id;
    const refused = reviseBoutAction(match, takedownId, { type: "actor", actor: "red" });
    assert.equal(refused, null);
    assert.deepEqual(scores(match), { green: 5, red: 0 });
    assert.equal(match.position, "green");
    const deleted = deleteBoutAction(match, takedownId);
    assert.equal(deleted, null);
  });

  it("rebuilds control from a period-start choice after a reversal is deleted", () => {
    let match = bout();
    match = endPeriod(match, 2_000);
    match = setPosition(match, "red");
    match = scoreMove(match, "green", "reversal", 2_100);
    assert.equal(match.position, "green");
    const reversalId = match.actions[0]!.id;
    const corrected = deleteBoutAction(match, reversalId);
    assert.ok(corrected);
    assert.deepEqual(scores(corrected), { green: 0, red: 0 });
    assert.equal(corrected.position, "red");
  });

  it("editing a finished bout updates the book score", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreNearFall(match, "green", 2, 2_100);
    match = finishBout(match, "green", "decision", 2_200);
    const entry = toBookEntry(match);
    assert.equal(entry.greenScore, 5);
    assert.equal(entry.periods[0]?.green, "(T3) N2");
    const nearFallId = entry.actions[1]!.id;
    const corrected = reviseBookAction(entry, nearFallId, { type: "nearfall", points: 3 });
    assert.ok(corrected);
    assert.equal(corrected.greenScore, 6);
    assert.equal(corrected.redScore, 0);
    assert.equal(corrected.periods[0]?.green, "(T3) N3");
    assert.equal(corrected.winType, "decision");
  });

  it("rebuilds caution warnings and penalty points when a caution is deleted", () => {
    let match = bout();
    match = scoreCaution(match, "green", 2_000);
    match = scoreCaution(match, "green", 2_100);
    match = scoreCaution(match, "green", 2_200);
    assert.deepEqual(scores(match), { green: 0, red: 1 });
    assert.equal(match.cautions.green, 3);
    const penaltyId = match.actions[2]!.id;
    const corrected = deleteBoutAction(match, penaltyId);
    assert.ok(corrected);
    assert.equal(corrected.cautions.green, 2);
    assert.deepEqual(scores(corrected), { green: 0, red: 0 });
    assert.equal(periodNotation(corrected, "green", "p1"), "C C");
  });

  it("updates a finished book entry when a mistaken takedown is deleted", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreMove(match, "red", "escape", 2_100);
    match = finishBout(match, "green", "decision", 2_200);
    const entry = toBookEntry(match);
    const escapeId = entry.actions[1]!.id;
    const corrected = deleteBookAction(entry, escapeId);
    assert.ok(corrected);
    assert.equal(corrected.greenScore, 3);
    assert.equal(corrected.redScore, 0);
    assert.equal(corrected.periods[0]?.red, "");
    assert.equal(corrected.winner, "green");
  });
});
