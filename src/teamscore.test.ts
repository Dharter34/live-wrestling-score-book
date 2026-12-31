import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addTeamDeduction,
  awardTeamPointsForBout,
  deleteBoutFromBook,
  parseDeductionPoints,
  reconcileTeamScore,
  removeBoutTeamPoints,
  replaceBoutTeamPoints,
  removeTeamScoreEntry,
  teamPointsForWin,
  teamTotals,
} from "./teamscore.ts";
import { bookToCsv, bookToPlainText } from "./export.ts";
import { buildScoutingReport } from "./scouting.ts";
import type { BookEntry, WinType } from "./rules.ts";

const TEAMS: [string, string] = ["Sample Valley HS", "Example City HS"];

function bookEntry(overrides: Partial<BookEntry> & { winType: WinType; winner?: "green" | "red" }): BookEntry {
  const winner = overrides.winner ?? "green";
  return {
    id: overrides.id ?? `bout-${overrides.winType}`,
    finishedAt: overrides.finishedAt ?? "2026-12-31T00:00:00.000Z",
    ruleset: "nfhs",
    weight: overrides.weight ?? "157",
    green: overrides.green ?? { name: "Alex Rivera", team: TEAMS[0] },
    red: overrides.red ?? { name: "Morgan Blake", team: TEAMS[1] },
    greenScore: overrides.greenScore ?? 8,
    redScore: overrides.redScore ?? 3,
    winner,
    winType: overrides.winType,
    resultLabel: overrides.resultLabel ?? overrides.winType,
    periods: [],
    actions: [],
  };
}

describe("dual-meet team points", () => {
  it("awards 3, 4, 5, and 6 for decision, major, tech, and fall", () => {
    assert.equal(teamPointsForWin("decision"), 3);
    assert.equal(teamPointsForWin("major"), 4);
    assert.equal(teamPointsForWin("tech"), 5);
    assert.equal(teamPointsForWin("fall"), 6);

    let entries = awardTeamPointsForBout([], bookEntry({ id: "d", winType: "decision" }), TEAMS);
    entries = awardTeamPointsForBout(entries, bookEntry({ id: "m", winType: "major" }), TEAMS);
    entries = awardTeamPointsForBout(entries, bookEntry({ id: "t", winType: "tech" }), TEAMS);
    entries = awardTeamPointsForBout(entries, bookEntry({ id: "f", winType: "fall" }), TEAMS);
    assert.deepEqual(teamTotals(entries), [3 + 4 + 5 + 6, 0]);
    assert.deepEqual(
      entries.map((item) => item.points),
      [3, 4, 5, 6],
    );
  });

  it("awards 6 for forfeit, default, and disqualification", () => {
    assert.equal(teamPointsForWin("forfeit"), 6);
    assert.equal(teamPointsForWin("default"), 6);
    assert.equal(teamPointsForWin("dq"), 6);
    let entries = awardTeamPointsForBout([], bookEntry({ id: "ff", winType: "forfeit", resultLabel: "Forfeit" }), TEAMS);
    entries = awardTeamPointsForBout(entries, bookEntry({ id: "df", winType: "default", resultLabel: "Default" }), TEAMS);
    entries = awardTeamPointsForBout(entries, bookEntry({ id: "dq", winType: "dq", resultLabel: "Disqualification" }), TEAMS);
    assert.deepEqual(teamTotals(entries), [18, 0]);
    assert.equal(entries[0]?.resultLabel, "Forfeit");
    assert.equal(entries[1]?.resultLabel, "Default");
    assert.equal(entries[2]?.resultLabel, "Disqualification");
  });

  it("does not award the same bout twice", () => {
    const bout = bookEntry({ id: "once", winType: "decision" });
    let entries = awardTeamPointsForBout([], bout, TEAMS);
    entries = awardTeamPointsForBout(entries, bout, TEAMS);
    assert.equal(entries.length, 1);
    assert.deepEqual(teamTotals(entries), [3, 0]);
  });

  it("credits the winning roster team", () => {
    const entries = awardTeamPointsForBout(
      [],
      bookEntry({ id: "red-win", winType: "major", winner: "red", greenScore: 2, redScore: 12 }),
      TEAMS,
    );
    assert.equal(entries[0]?.teamIndex, 1);
    assert.deepEqual(teamTotals(entries), [0, 4]);
  });

  it("removes a bout's team points when the bout is deleted", () => {
    let entries = awardTeamPointsForBout([], bookEntry({ id: "keep", winType: "decision" }), TEAMS);
    entries = awardTeamPointsForBout(entries, bookEntry({ id: "drop", winType: "fall" }), TEAMS);
    entries = removeBoutTeamPoints(entries, "drop");
    assert.deepEqual(teamTotals(entries), [3, 0]);
    assert.equal(entries.some((item) => item.boutId === "drop"), false);
  });

  it("deletes one finished bout from the book and takes back its team points", () => {
    const keep = bookEntry({
      id: "keep",
      winType: "decision",
      green: { name: "Alex Rivera", team: TEAMS[0] },
      red: { name: "Morgan Blake", team: TEAMS[1] },
    });
    const drop = bookEntry({
      id: "drop",
      winType: "fall",
      winner: "red",
      greenScore: 0,
      redScore: 0,
      green: { name: "Taylor Brooks", team: TEAMS[0] },
      red: { name: "Drew Miller", team: TEAMS[1] },
      resultLabel: "Fall",
    });
    let teamScore = awardTeamPointsForBout([], keep, TEAMS);
    teamScore = awardTeamPointsForBout(teamScore, drop, TEAMS);
    const deducted = addTeamDeduction(teamScore, { id: "bench", teamIndex: 0, points: 1, note: "bench" });
    assert.ok(deducted);
    const next = deleteBoutFromBook([keep, drop], deducted, "drop");
    assert.deepEqual(
      next.book.map((item) => item.id),
      ["keep"],
    );
    assert.equal(next.teamScore.some((item) => item.boutId === "drop"), false);
    assert.equal(next.teamScore.some((item) => item.id === "bench"), true);
    assert.deepEqual(teamTotals(next.teamScore), [2, 0]);

    const report = buildScoutingReport(next.book);
    assert.equal(report.boutCount, 1);
    assert.equal(report.wrestlers.some((row) => row.name === "Drew Miller"), false);
    assert.equal(report.wrestlers.some((row) => row.name === "Alex Rivera"), true);

    const csv = bookToCsv(next.book, { teamNames: TEAMS, entries: next.teamScore });
    assert.match(csv, /Alex Rivera/);
    assert.doesNotMatch(csv, /Drew Miller/);
    assert.doesNotMatch(csv, /Taylor Brooks/);
    const summary = bookToPlainText(next.book, { teamNames: TEAMS, entries: next.teamScore });
    assert.match(summary, /Alex Rivera/);
    assert.doesNotMatch(summary, /Drew Miller/);
    assert.match(summary, /1 bout/);
  });

  it("lowers the team score for a violation without changing bout scores", () => {
    const bout = bookEntry({ id: "scored", winType: "decision", greenScore: 8, redScore: 3 });
    let entries = awardTeamPointsForBout([], bout, TEAMS);
    const before = { greenScore: bout.greenScore, redScore: bout.redScore };
    const deducted = addTeamDeduction(entries, { teamIndex: 0, points: 1, note: "unsportsmanlike bench" });
    assert.ok(deducted);
    entries = deducted;
    assert.deepEqual(teamTotals(entries), [2, 0]);
    assert.deepEqual({ greenScore: bout.greenScore, redScore: bout.redScore }, before);
    assert.equal(entries.at(-1)?.kind, "deduction");
    assert.equal(entries.at(-1)?.points, -1);
  });

  it("rejects zero, negative, and fractional deductions", () => {
    assert.equal(parseDeductionPoints(0), null);
    assert.equal(parseDeductionPoints(-2), null);
    assert.equal(parseDeductionPoints("0"), null);
    assert.equal(parseDeductionPoints("1.5"), null);
    assert.equal(parseDeductionPoints(""), null);
    assert.equal(parseDeductionPoints(2), 2);
    assert.equal(addTeamDeduction([], { teamIndex: 1, points: 0 }), null);
    assert.equal(addTeamDeduction([], { teamIndex: 1, points: -3 }), null);
  });

  it("lets a team score go negative after a deduction", () => {
    const deducted = addTeamDeduction([], { teamIndex: 0, points: 2, note: "bench" });
    assert.ok(deducted);
    assert.deepEqual(teamTotals(deducted), [-2, 0]);
  });

  it("reconciles awards from the session book after a reload", () => {
    const book = [
      bookEntry({ id: "a", winType: "decision" }),
      bookEntry({ id: "b", winType: "tech", winner: "red" }),
    ];
    const first = reconcileTeamScore([], book, TEAMS);
    const again = reconcileTeamScore(first, book, TEAMS);
    assert.equal(again.length, 2);
    assert.deepEqual(teamTotals(again), [3, 5]);
    const afterDelete = reconcileTeamScore(again, [book[1]!], TEAMS);
    assert.deepEqual(teamTotals(afterDelete), [0, 5]);
  });

  it("re-awards team points when a finished bout result is corrected", () => {
    const original = bookEntry({ id: "fix", winType: "decision", greenScore: 5, redScore: 2 });
    let entries = awardTeamPointsForBout([], original, TEAMS);
    assert.deepEqual(teamTotals(entries), [3, 0]);
    const corrected = bookEntry({
      id: "fix",
      winType: "major",
      greenScore: 10,
      redScore: 2,
      resultLabel: "Major Decision",
    });
    entries = replaceBoutTeamPoints(entries, corrected, TEAMS);
    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.points, 4);
    assert.equal(entries[0]?.resultLabel, "Major Decision");
    assert.deepEqual(teamTotals(entries), [4, 0]);
  });

  it("can remove a mistaken deduction", () => {
    let entries = awardTeamPointsForBout([], bookEntry({ id: "d", winType: "decision" }), TEAMS);
    const deducted = addTeamDeduction(entries, { id: "bad", teamIndex: 0, points: 1, note: "mistake" });
    assert.ok(deducted);
    entries = removeTeamScoreEntry(deducted, "bad");
    assert.deepEqual(teamTotals(entries), [3, 0]);
  });
});
