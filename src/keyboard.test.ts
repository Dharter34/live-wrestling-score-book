import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyKeyboardScore, moveFromTapCount } from "./keyboard.ts";
import { createBout, scoreMove, scores, setPosition } from "./rules.ts";

function bout() {
  return createBout({
    ruleset: "nfhs",
    weight: "157",
    green: { name: "Green", team: "North" },
    red: { name: "Red", team: "South" },
    now: 1_000,
  });
}

describe("keyboard tap-to-move mapping", () => {
  it("maps three taps in neutral to a takedown", () => {
    assert.deepEqual(moveFromTapCount("neutral", "green", 3), { kind: "takedown" });
    assert.deepEqual(moveFromTapCount("neutral", "red", 3), { kind: "takedown" });
  });

  it("does not score one or two taps in neutral", () => {
    assert.equal(moveFromTapCount("neutral", "green", 1), null);
    assert.equal(moveFromTapCount("neutral", "green", 2), null);
    assert.equal(moveFromTapCount("neutral", "red", 1), null);
    assert.equal(moveFromTapCount("neutral", "red", 2), null);
  });

  it("maps one bottom tap to an escape and two bottom taps to a reversal", () => {
    assert.deepEqual(moveFromTapCount("green", "red", 1), { kind: "escape" });
    assert.deepEqual(moveFromTapCount("green", "red", 2), { kind: "reversal" });
    assert.deepEqual(moveFromTapCount("red", "green", 1), { kind: "escape" });
    assert.deepEqual(moveFromTapCount("red", "green", 2), { kind: "reversal" });
  });

  it("maps top taps to near fall 2, 3, and 4", () => {
    assert.deepEqual(moveFromTapCount("green", "green", 2), { kind: "nearfall", points: 2 });
    assert.deepEqual(moveFromTapCount("green", "green", 3), { kind: "nearfall", points: 3 });
    assert.deepEqual(moveFromTapCount("green", "green", 4), { kind: "nearfall", points: 4 });
    assert.deepEqual(moveFromTapCount("red", "red", 2), { kind: "nearfall", points: 2 });
    assert.deepEqual(moveFromTapCount("red", "red", 3), { kind: "nearfall", points: 3 });
    assert.deepEqual(moveFromTapCount("red", "red", 4), { kind: "nearfall", points: 4 });
  });

  it("does not score one tap for the wrestler on top", () => {
    assert.equal(moveFromTapCount("green", "green", 1), null);
    assert.equal(moveFromTapCount("red", "red", 1), null);
  });

  it("does not score illegal tap counts", () => {
    assert.equal(moveFromTapCount("neutral", "green", 4), null);
    assert.equal(moveFromTapCount("neutral", "red", 5), null);
    assert.equal(moveFromTapCount("green", "red", 3), null);
    assert.equal(moveFromTapCount("green", "green", 5), null);
    assert.equal(moveFromTapCount("green", "green", 0), null);
  });

  it("awards only moves the scoring buttons would allow", () => {
    let match = bout();
    match = applyKeyboardScore(match, "red", 3, 2_000);
    assert.deepEqual(scores(match), { green: 0, red: 3 });
    assert.equal(match.position, "red");

    match = applyKeyboardScore(match, "green", 1, 2_100);
    assert.deepEqual(scores(match), { green: 1, red: 3 });
    assert.equal(match.position, "neutral");

    match = scoreMove(match, "green", "takedown", 2_200);
    match = applyKeyboardScore(match, "green", 1, 2_300);
    assert.deepEqual(scores(match), { green: 4, red: 3 });
    assert.equal(match.position, "green");

    match = applyKeyboardScore(match, "green", 3, 2_400);
    assert.deepEqual(scores(match), { green: 7, red: 3 });

    match = applyKeyboardScore(setPosition(match, "neutral"), "green", 2, 2_500);
    assert.deepEqual(scores(match), { green: 7, red: 3 });
    assert.equal(match.position, "neutral");
  });
});
