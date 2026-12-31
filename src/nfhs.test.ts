import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { finishDual } from "./dual.ts";
import { rebuildBoutActionDeductions, teamTotals } from "./teamscore.ts";
import {
  bookResultLabel,
  createBout,
  deleteBoutAction,
  endPeriod,
  firstPointActionIds,
  firstRegulationScore,
  finishBout,
  normalizeBout,
  periodNotation,
  recordDefault,
  recordInjuryChoice,
  recordPeriodChoice,
  scoreCaution,
  scoreCoachCall,
  scoreMove,
  scorePenalty,
  scoreStalling,
  scores,
  setPosition,
  startMedicalClock,
  stopMedicalClock,
  toBookEntry,
  ultimateTiebreakChooser,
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

function tiedThroughSudden(match = bout()) {
  match = endPeriod(match, 2_000);
  match = endPeriod(match, 2_000);
  match = endPeriod(match, 2_000);
  return endPeriod(match, 3_000);
}

describe("NFHS scorebook", () => {
  it("circles the first regulation points, including a penalty-only first score", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    assert.equal(firstRegulationScore(match.actions).side, "green");
    assert.match(periodNotation(match, "green", "p1"), /^\(T3\)/);

    match = bout();
    match = scorePenalty(match, "red", "technical", 2_000);
    assert.equal(firstRegulationScore(match.actions).side, "green");
    assert.equal(match.actions[0]?.notation, "TV1");
    assert.match(periodNotation(match, "red", "p1"), /^\(TV1\)/);
  });

  it("does not count a no-point warning as first score", () => {
    let match = bout();
    match = scoreStalling(match, "green", 2_000);
    match = scoreCaution(match, "red", 2_100);
    match = scoreCoachCall(match, "green", "cmw", 2_200);
    assert.equal(firstRegulationScore(match.actions).side, null);
    match = scoreMove(match, "red", "takedown", 2_300);
    assert.equal(firstRegulationScore(match.actions).side, "red");
    assert.equal(periodNotation(match, "green", "p1").includes("(Sw)"), false);
    assert.match(periodNotation(match, "red", "p1"), /\(T3\)/);
  });

  it("treats simultaneous points to both wrestlers as no first score", () => {
    let match = bout();
    match = scoreStalling(match, "green", 2_000);
    match = scoreStalling(match, "red", 2_000);
    match = scoreStalling(match, "green", 2_100);
    match = scoreStalling(match, "red", 2_100);
    assert.deepEqual(scores(match), { green: 1, red: 1 });
    assert.equal(firstRegulationScore(match.actions).side, null);
  });

  it("moves the first-points circle when the circled action is deleted", () => {
    let match = bout();
    match = scoreCaution(match, "green", 2_000);
    match = scoreCaution(match, "green", 2_050);
    match = scoreCaution(match, "green", 2_080);
    match = scoreMove(match, "red", "takedown", 2_100);
    const cautionPoint = match.actions[2]!.id;
    const corrected = deleteBoutAction(match, cautionPoint);
    assert.ok(corrected);
    assert.equal(firstRegulationScore(corrected.actions).side, "red");
    assert.match(periodNotation(corrected, "red", "p1"), /^\(T3\)/);
  });

  it("logs who chose, a deferral, and the recorded selection", () => {
    let match = bout();
    match = endPeriod(match, 2_000);
    match = recordPeriodChoice(match, "green", true, "red", "top", 2_100);
    assert.equal(match.choices[0]?.diskWinner, "green");
    assert.equal(match.choices[0]?.deferred, true);
    assert.equal(match.choices[0]?.chooser, "red");
    assert.equal(match.choices[0]?.selected, "top");
    assert.match(match.choices[0]?.wording ?? "", /Green defers/);
    assert.match(match.choices[0]?.wording ?? "", /Red takes top/);
    assert.equal(match.position, "red");
    assert.equal(match.actions.some((action) => action.notation === "Defer"), true);
    assert.equal(match.actions.some((action) => action.notation === "Top"), true);
    assert.equal(match.actions.some((action) => action.notation === "s"), false);
    const choice = match.actions.find((action) => action.notation === "Top");
    assert.equal(choice?.points, 0);
    assert.equal(firstPointActionIds(match.actions).has(choice!.id), false);
    assert.equal(periodNotation(match, "red", "p2"), "Top");
    assert.match(match.choices[0]?.wording ?? "", /Green defers · Red takes top/);
  });

  it("records TV, P, UCM, and FMC marks and keeps locked hands on the 1/1/2/DQ chart", () => {
    let match = bout();
    match = scorePenalty(match, "green", "technical", 2_000);
    match = scorePenalty(match, "green", "illegal", 2_100);
    match = scorePenalty(match, "green", "unsportsmanlike", 2_200);
    assert.equal(match.actions[0]?.notation, "TV1");
    assert.equal(match.actions[1]?.notation, "P1");
    assert.equal(match.actions[2]?.notation, "UCM2");
    match = bout();
    match = scorePenalty(match, "red", "locked", 2_000);
    assert.equal(match.actions.at(-1)?.notation, "TV1");
    assert.equal(match.actions.at(-1)?.label, "Locked hands");
    match = scorePenalty(match, "red", "locked", 2_100);
    match = scorePenalty(match, "red", "locked", 2_200);
    assert.equal(match.actions.at(-1)?.notation, "TV2");
    match = scorePenalty(match, "red", "locked", 2_300);
    assert.equal(match.pending, "dq-chart");
    match = bout();
    match = scorePenalty(match, "green", "flagrant", 2_400);
    assert.equal(match.actions.some((action) => action.notation === "FMC"), true);
    assert.equal(match.result?.winType, "dq");
    assert.match(bookResultLabel(toBookEntry(match)), /^DQ /);
  });

  it("gives the opponent choice after a second injury time-out and defaults on a third", () => {
    let match = bout();
    match = startMedicalClock(match, "green", "injury", 1_000);
    match = stopMedicalClock(match, 6_000);
    assert.equal(match.injuryTimeouts.green, 1);
    assert.equal(match.pending, null);
    match = startMedicalClock(match, "green", "injury", 7_000);
    match = stopMedicalClock(match, 12_000);
    assert.equal(match.injuryTimeouts.green, 2);
    assert.equal(match.pending, "injury-choice");
    assert.equal(match.pendingSide, "red");
    match = recordInjuryChoice(match, "red", "top", 12_100);
    assert.equal(match.position, "red");
    assert.equal(match.actions.some((action) => action.notation === "IT Top" && action.detail === "top"), true);
    match = startMedicalClock(match, "green", "injury", 13_000);
    assert.equal(match.pending, "default");
    assert.equal(match.pendingSide, "red");
    match = recordDefault(match, "red", 13_100, "Third injury time-out");
    assert.equal(match.result?.winType, "default");
    assert.match(bookResultLabel(toBookEntry(match)), /^Def /);
  });

  it("does not take HNC time out of the 90-second injury clock", () => {
    let match = bout();
    const injuryLeft = match.injuryRemainingMs.green;
    match = startMedicalClock(match, "green", "hnc", 1_000);
    match = stopMedicalClock(match, 21_000);
    assert.equal(match.injuryRemainingMs.green, injuryLeft);
    assert.equal(match.hncUsed.green, true);
    assert.equal(match.actions.some((action) => action.detail === "hnc" && action.notation.startsWith("HNC")), true);
    match = startMedicalClock(match, "green", "hnc", 22_000);
    assert.equal(match.pending, "default");
    assert.equal(match.pendingReason, "Second HNC evaluation");
  });

  it("does not apply the high school third-timeout default to college", () => {
    let match = bout("ncaa");
    match = startMedicalClock(match, "green", "injury", 1_000);
    match = stopMedicalClock(match, 2_000);
    match = startMedicalClock(match, "green", "injury", 3_000);
    match = stopMedicalClock(match, 4_000);
    match = startMedicalClock(match, "green", "injury", 5_000);
    assert.equal(match.pending, null);
    assert.equal(match.medicalActive?.kind, "injury");
    assert.equal(match.actions.filter((action) => action.detail === "injury").length, 2);
  });

  it("gives ultimate-tiebreaker choice from first regulation points and unsportsmanlike precedence", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreMove(match, "red", "escape", 2_100);
    match = scoreMove(match, "red", "takedown", 2_200);
    match = scoreMove(match, "green", "escape", 2_300);
    assert.deepEqual(scores(match), { green: 4, red: 4 });
    match = tiedThroughSudden(match);
    match = setPosition(match, "green");
    match = endPeriod(match, 4_000);
    match = setPosition(match, "red");
    match = endPeriod(match, 5_000);
    assert.equal(match.periods[match.periodIndex].id, "utb");
    assert.equal(ultimateTiebreakChooser(match), "green");

    match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = scoreMove(match, "red", "escape", 2_100);
    match = scoreMove(match, "red", "takedown", 2_200);
    match = scoreMove(match, "green", "escape", 2_300);
    match = scorePenalty(match, "green", "unsportsmanlike", 2_400);
    match = scoreMove(match, "green", "takedown", 2_500);
    match = scoreMove(match, "red", "escape", 2_600);
    assert.equal(ultimateTiebreakChooser(match), "red");
  });

  it("records a scoreless ultimate tiebreaker as a ride-out", () => {
    let match = bout();
    match = tiedThroughSudden(match);
    match = setPosition(match, "green");
    match = endPeriod(match, 4_000);
    match = setPosition(match, "red");
    match = endPeriod(match, 5_000);
    match = setPosition(match, "green");
    match = endPeriod(match, 6_000);
    assert.equal(match.status, "finished");
    assert.equal(match.result?.rideOut, true);
    assert.equal(match.result?.winner, "green");
    assert.equal(match.result?.greenScore, 1);
    assert.match(bookResultLabel(toBookEntry(match)), /^RO/);
  });

  it("stores elapsed time for technical fall, default, and DQ", () => {
    let match = bout();
    match = finishBout(match, "green", "tech", 5_000);
    assert.equal(match.result?.endTimeMs != null, true);
    assert.match(bookResultLabel(toBookEntry(match)), /^TF /);

    match = bout();
    match = recordDefault(match, "red", 6_000, "Injury time expired");
    assert.match(bookResultLabel(toBookEntry(match)), /^Def /);

    match = bout();
    match = finishBout(match, "green", "dq", 7_000);
    assert.match(bookResultLabel(toBookEntry(match)), /^DQ /);
  });

  it("deducts coach and team points and can rebuild them after an edit", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 1_900);
    match = scoreCoachCall(match, "green", "cmw", 2_000);
    match = scoreCoachCall(match, "green", "cm", 2_100);
    match = scoreCoachCall(match, "red", "uct", 2_200);
    match = finishBout(match, "green", "decision", 2_300);
    const entry = toBookEntry(match);
    let teamScore = rebuildBoutActionDeductions([], entry, ["North", "South"]);
    assert.deepEqual(teamTotals(teamScore), [-1, -1]);
    const cm = entry.actions.find((action) => action.detail === "cm");
    assert.ok(cm);
    const corrected = deleteBoutAction(
      {
        ...match,
        status: "finished",
      },
      cm.id,
    );
    assert.ok(corrected);
    teamScore = rebuildBoutActionDeductions([], toBookEntry(corrected), ["North", "South"]);
    assert.deepEqual(teamTotals(teamScore), [0, -1]);
  });

  it("stores referee verification on a saved match", () => {
    let match = bout();
    match = scoreMove(match, "green", "takedown", 2_000);
    match = finishBout(match, "green", "decision", 2_100);
    const saved = finishDual([], {
      id: "verified-dual",
      teamNames: ["North", "South"],
      ruleset: "nfhs",
      book: [toBookEntry(match)],
      teamScore: [],
      referee: {
        name: "Pat Referee",
        verified: true,
        verifiedAt: "2026-12-31T18:00:00.000Z",
      },
    });
    assert.equal(saved.match.referee?.verified, true);
    assert.equal(saved.match.referee?.name, "Pat Referee");
  });

  it("normalizes an in-progress high school ride-out into a tiebreaker", () => {
    let match = bout();
    match = tiedThroughSudden(match);
    const legacy = {
      ...match,
      periods: match.periods.map((period) =>
        period.id === "tb1-1" ? { ...period, id: "ro1", short: "RO1", kind: "rideout" as const } : period,
      ),
      actions: match.actions.map((action) => (action.periodId === "tb1-1" ? { ...action, periodId: "ro1" } : action)),
    };
    const loaded = normalizeBout(legacy);
    assert.equal(loaded.periods.at(-1)?.id, "tb1-1");
    assert.equal(loaded.periods.at(-1)?.kind, "tiebreak");
  });
});
