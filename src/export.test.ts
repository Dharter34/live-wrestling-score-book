import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bookToCsv, bookToPlainText, formatEntryPeriodNotation } from "./export.ts";
import type { BookEntry } from "./rules.ts";

const sample: BookEntry[] = [
  {
    id: "1",
    finishedAt: "2026-01-15T18:30:00.000Z",
    ruleset: "nfhs",
    weight: "157",
    green: { name: "Alex Green", team: "North" },
    red: { name: "Riley Red", team: "South" },
    greenScore: 12,
    redScore: 4,
    winner: "green",
    winType: "major",
    resultLabel: "Major Decision",
    periods: [
      { id: "p1", short: "P1", green: "2t", red: "" },
      { id: "p2", short: "P2", green: "3n", red: "1e" },
    ],
    actions: [],
  },
];

describe("export", () => {
  it("formats period notation from book entries", () => {
    assert.equal(formatEntryPeriodNotation(sample[0]), "P1 G:2t R:—; P2 G:3n R:1e");
  });

  it("builds CSV with header and escaped fields", () => {
    const csv = bookToCsv(sample);
    assert.match(csv, /^Date\/Time,Ruleset,Weight/);
    assert.match(csv, /Alex Green/);
    assert.match(csv, /Major Decision/);
    assert.match(csv, /P1 G:2t R:—/);
  });

  it("builds plain-text summary", () => {
    const text = bookToPlainText(sample);
    assert.match(text, /Folkstyle Session Scorebook/);
    assert.match(text, /Alex Green/);
    assert.match(text, /12-4/);
  });
});