import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildScoutingReport } from "./scouting.ts";
import type { BookEntry } from "./rules.ts";

function entry(
  partial: Pick<BookEntry, "winner" | "winType" | "greenScore" | "redScore"> &
    Partial<Pick<BookEntry, "green" | "red">>,
): BookEntry {
  return {
    id: crypto.randomUUID(),
    finishedAt: new Date().toISOString(),
    ruleset: "nfhs",
    weight: "157",
    green: partial.green ?? { name: "G1", team: "North" },
    red: partial.red ?? { name: "R1", team: "South" },
    greenScore: partial.greenScore,
    redScore: partial.redScore,
    winner: partial.winner,
    winType: partial.winType,
    resultLabel: "Decision",
    periods: [],
    actions: [],
  };
}

describe("scouting report", () => {
  it("aggregates team and wrestler totals", () => {
    const report = buildScoutingReport([
      entry({ winner: "green", winType: "decision", greenScore: 5, redScore: 3 }),
      entry({
        winner: "red",
        winType: "fall",
        greenScore: 0,
        redScore: 0,
        green: { name: "G1", team: "North" },
        red: { name: "R2", team: "South" },
      }),
    ]);
    assert.equal(report.boutCount, 2);
    assert.equal(report.resultCounts.decision, 1);
    assert.equal(report.resultCounts.fall, 1);
    const north = report.teams.find((t) => t.team === "North");
    assert.ok(north);
    assert.equal(north.wins, 1);
    assert.equal(north.losses, 1);
    assert.equal(north.pointsFor, 5);
    assert.equal(north.pointsAgainst, 3);
    const g1 = report.wrestlers.find((w) => w.name === "G1");
    assert.ok(g1);
    assert.equal(g1.wins, 1);
    assert.equal(g1.losses, 1);
  });
});