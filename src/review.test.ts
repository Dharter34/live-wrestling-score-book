import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { finishDual, type DualSession } from "./dual.ts";
import { createBout, type BookEntry, type WinType } from "./rules.ts";
import { awardTeamPointsForBout } from "./teamscore.ts";
import {
  currentDualTabView,
  listCompletedDuals,
  reviewCompletedDual,
} from "./review.ts";

const TEAMS: [string, string] = ["Sample Valley HS", "Example City HS"];

function bookEntry(
  overrides: Partial<BookEntry> & { winType: WinType; winner?: "green" | "red" },
): BookEntry {
  const winner = overrides.winner ?? "green";
  return {
    id: overrides.id ?? `bout-${overrides.weight ?? "157"}-${overrides.winType}`,
    finishedAt: overrides.finishedAt ?? "2026-12-31T00:00:00.000Z",
    ruleset: overrides.ruleset ?? "nfhs",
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

function finishedDual(id: string, book: BookEntry[]) {
  let teamScore = awardTeamPointsForBout([], book[0]!, TEAMS);
  for (const entry of book.slice(1)) {
    teamScore = awardTeamPointsForBout(teamScore, entry, TEAMS);
  }
  return finishDual([], {
    id,
    finishedAt: "2026-12-31T18:00:00.000Z",
    teamNames: TEAMS,
    ruleset: "nfhs",
    book,
    teamScore,
  });
}

describe("completed dual review", () => {
  it("lists every saved dual for review", () => {
    const first = finishedDual("dual-1", [bookEntry({ id: "a", weight: "107", winType: "decision" })]);
    const second = finishedDual("dual-2", [
      bookEntry({ id: "b", weight: "114", winType: "fall", winner: "red" }),
    ]);
    const listed = listCompletedDuals([second.match, first.match]);
    assert.deepEqual(
      listed.map((item) => item.id),
      ["dual-2", "dual-1"],
    );
    assert.equal(listed[0]?.book[0]?.greenScore, 8);
    assert.equal(listed[0]?.book[0]?.resultLabel, "fall");
  });

  it("opens a completed dual without starting a new dual or replacing the current one", () => {
    const live = createBout({
      ruleset: "nfhs",
      weight: "121",
      green: { name: "Current Green", team: "North HS" },
      red: { name: "Current Red", team: "South HS" },
    });
    const currentBook = [bookEntry({ id: "live-book", weight: "107", winType: "decision" })];
    const currentScore = awardTeamPointsForBout([], currentBook[0]!, ["North HS", "South HS"]);
    const session: DualSession = {
      book: currentBook,
      teamScore: currentScore,
      current: live,
    };
    const saved = finishedDual("kept", [
      bookEntry({ id: "saved-a", weight: "107", winType: "decision" }),
      bookEntry({ id: "saved-b", weight: "114", winType: "major" }),
    ]);
    const opened = reviewCompletedDual(
      {
        session,
        nextDualPending: true,
        rosterTeamNames: ["North HS", "South HS"],
      },
      saved.matches,
      "kept",
    );

    assert.equal(opened.match?.id, "kept");
    assert.equal(opened.match?.book.length, 2);
    assert.deepEqual(
      opened.match?.book.map((entry) => [entry.weight, entry.greenScore, entry.redScore, entry.winType]),
      [
        ["107", 8, 3, "decision"],
        ["114", 8, 3, "major"],
      ],
    );
    assert.equal(opened.session.book[0]?.id, "live-book");
    assert.equal(opened.session.current?.id, live.id);
    assert.deepEqual(opened.session.teamScore, currentScore);
    assert.equal(opened.nextDualPending, true);
    assert.deepEqual(opened.rosterTeamNames, ["North HS", "South HS"]);
    assert.equal(session.book[0]?.id, "live-book");
    assert.equal(session.current?.id, live.id);
  });

  it("keeps the next-dual prompt until Derek starts that dual", () => {
    assert.equal(currentDualTabView(true), "nextDual");
    assert.equal(currentDualTabView(false), "home");
  });

  it("does not invent a match when the saved dual is gone", () => {
    const opened = reviewCompletedDual(
      {
        session: { book: [], teamScore: [], current: null },
        nextDualPending: false,
        rosterTeamNames: TEAMS,
      },
      [],
      "missing",
    );
    assert.equal(opened.match, null);
    assert.deepEqual(opened.session.book, []);
    assert.equal(opened.nextDualPending, false);
  });
});
