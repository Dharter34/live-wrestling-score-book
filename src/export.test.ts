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
    assert.match(csv, /Major Decision · MD/);
    assert.match(csv, /P1 G:2t R:—/);
  });

  it("builds plain-text summary", () => {
    const text = bookToPlainText(sample);
    assert.match(text, /Folkstyle Session Scorebook/);
    assert.match(text, /Alex Green/);
    assert.match(text, /12-4/);
  });

  it("keeps bout CSV columns and appends team score", () => {
    const csv = bookToCsv(sample, {
      teamNames: ["North", "South"],
      entries: [
        {
          id: "bout-1",
          kind: "bout",
          teamIndex: 0,
          points: 4,
          label: "157 · Alex Green vs Riley Red · Major Decision · +4",
          boutId: "1",
          boutLabel: "157 · Alex Green vs Riley Red",
          resultLabel: "Major Decision",
          recordedAt: "2026-01-15T18:30:00.000Z",
        },
        {
          id: "deduct-1",
          kind: "deduction",
          teamIndex: 1,
          points: -1,
          label: "Violation · stalling · −1",
          note: "stalling",
          recordedAt: "2026-01-15T18:40:00.000Z",
        },
      ],
    });
    assert.match(csv, /^Date\/Time,Ruleset,Weight,Green Name,Green Team,Red Name,Red Team,Green Score,Red Score,Winner,Result,Period Notation/);
    assert.match(csv, /Team Score,Team,Entry,Result,Points/);
    assert.match(csv, /Team totals,North,,,4/);
    assert.match(csv, /Team totals,South,,,-1/);
    assert.match(csv, /Major Decision,4/);
    assert.match(csv, /Violation,-1/);
  });

  it("includes team score in the printable summary", () => {
    const text = bookToPlainText(sample, {
      teamNames: ["North", "South"],
      entries: [
        {
          id: "bout-1",
          kind: "bout",
          teamIndex: 0,
          points: 4,
          label: "Major",
          boutId: "1",
          boutLabel: "157 · Alex Green vs Riley Red",
          resultLabel: "Major Decision",
          recordedAt: "2026-01-15T18:30:00.000Z",
        },
      ],
    });
    assert.match(text, /Team score/);
    assert.match(text, /North: 4/);
    assert.match(text, /Major Decision/);
  });

  it("shows fall time in CSV and the printable summary", () => {
    const fall: BookEntry = {
      ...sample[0]!,
      id: "fall-1",
      winType: "fall",
      resultLabel: "Fall · F 2:14",
      fallTimeMs: 134_000,
      endTimeMs: 134_000,
      greenScore: 3,
      redScore: 0,
    };
    const csv = bookToCsv([fall]);
    const text = bookToPlainText([fall]);
    assert.match(csv, /F 2:14/);
    assert.match(text, /F 2:14/);
    const older: BookEntry = {
      ...sample[0]!,
      id: "old-fall",
      winType: "fall",
      resultLabel: "Fall",
    };
    assert.match(bookToCsv([older]), /,Fall · F,/);
    assert.match(bookToPlainText([older]), /wins · Fall · F/);
  });

  it("includes choices, sequence, and referee verification in exports", () => {
    const entry: BookEntry = {
      ...sample[0]!,
      choices: [
        {
          periodId: "p2",
          diskWinner: "green",
          deferred: true,
          chooser: "red",
          selected: "top",
          wording: "Green defers · Red takes top",
        },
      ],
      actions: [
        {
          id: "td",
          periodId: "p1",
          clockMs: 120_000,
          actor: "green",
          beneficiary: "green",
          kind: "takedown",
          points: 3,
          notation: "T3",
          label: "Takedown",
        },
      ],
    };
    const csv = bookToCsv([entry], {
      teamNames: ["North", "South"],
      entries: [],
      referee: { name: "Pat Referee", verified: true, verifiedAt: "2026-12-31T18:05:00.000Z" },
    });
    const text = bookToPlainText([entry], {
      teamNames: ["North", "South"],
      entries: [],
      referee: { name: "Pat Referee", verified: false },
    });
    assert.match(csv, /Green defers · Red takes top/);
    assert.match(csv, /G:\(T3\)/);
    assert.match(csv, /Pat Referee,Verified/);
    assert.match(text, /Choices: P2 Green defers · Red takes top/);
    assert.match(text, /Sequence: G:\(T3\)/);
    assert.match(text, /Status: Unsigned/);
  });
});