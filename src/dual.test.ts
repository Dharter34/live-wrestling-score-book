import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createPasswordRecord,
  deleteSavedMatchIfPasswordOk,
  passwordMatches,
} from "./deletepass.ts";
import {
  emptyDualSession,
  finishDual,
  finishMatchReady,
  missingWeights,
  removeSavedMatch,
} from "./dual.ts";
import { WEIGHTS, type BookEntry, type WinType } from "./rules.ts";
import { awardTeamPointsForBout, teamTotals, type TeamScoreEntry } from "./teamscore.ts";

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

function bookForWeights(ruleset: "nfhs" | "ncaa", weights: string[]): BookEntry[] {
  return weights.map((weight, index) =>
    bookEntry({
      id: `${ruleset}-${weight}`,
      ruleset,
      weight,
      winType: "decision",
      green: { name: `Green ${index}`, team: TEAMS[0] },
      red: { name: `Red ${index}`, team: TEAMS[1] },
    }),
  );
}

describe("finish dual", () => {
  it("is available when every ruleset weight has a bout", () => {
    const incomplete = bookForWeights("nfhs", WEIGHTS.nfhs.slice(0, -1));
    assert.equal(finishMatchReady(incomplete, "nfhs"), false);
    assert.deepEqual(missingWeights(incomplete, "nfhs"), ["285"]);

    const completeHs = bookForWeights("nfhs", WEIGHTS.nfhs);
    assert.equal(finishMatchReady(completeHs, "nfhs"), true);
    assert.deepEqual(missingWeights(completeHs, "nfhs"), []);

    const completeCollege = bookForWeights("ncaa", WEIGHTS.ncaa);
    assert.equal(finishMatchReady(completeCollege, "ncaa"), true);
    assert.equal(finishMatchReady(completeCollege, "nfhs"), false);

    const edited = ["100", "110"];
    const editedBook = bookForWeights("nfhs", ["100"]);
    assert.equal(finishMatchReady(editedBook, "nfhs", edited), false);
    assert.deepEqual(missingWeights(editedBook, "nfhs", edited), ["110"]);
    assert.equal(finishMatchReady(bookForWeights("nfhs", edited), "nfhs", edited), true);
  });

  it("saving a match keeps its team score and bouts", () => {
    const book = [
      bookEntry({ id: "a", weight: "106", winType: "decision" }),
      bookEntry({ id: "b", weight: "113", winType: "fall", winner: "red" }),
    ];
    let teamScore: TeamScoreEntry[] = awardTeamPointsForBout([], book[0]!, TEAMS);
    teamScore = awardTeamPointsForBout(teamScore, book[1]!, TEAMS);
    const saved = finishDual([], {
      id: "dual-1",
      finishedAt: "2026-12-31T18:00:00.000Z",
      teamNames: TEAMS,
      ruleset: "nfhs",
      book,
      teamScore,
    });
    assert.equal(saved.match.book.length, 2);
    assert.deepEqual(
      saved.match.book.map((item) => item.id),
      ["a", "b"],
    );
    assert.deepEqual(saved.match.teamTotals, [3, 6]);
    assert.deepEqual(teamTotals(saved.match.teamScore), [3, 6]);
    assert.equal(saved.match.teamNames[0], TEAMS[0]);
    assert.equal(saved.match.teamNames[1], TEAMS[1]);
    assert.equal(saved.match.finishedAt, "2026-12-31T18:00:00.000Z");
  });

  it("stores referee verification on a saved match", () => {
    const book = [bookEntry({ id: "a", weight: "106", winType: "decision" })];
    const saved = finishDual([], {
      id: "ref-dual",
      teamNames: TEAMS,
      ruleset: "nfhs",
      book,
      teamScore: awardTeamPointsForBout([], book[0]!, TEAMS),
      referee: { name: "Pat Referee", verified: true, verifiedAt: "2026-12-31T18:05:00.000Z" },
    });
    assert.equal(saved.match.referee?.name, "Pat Referee");
    assert.equal(saved.match.referee?.verified, true);
    const unsigned = finishDual([], {
      id: "unsigned-dual",
      teamNames: TEAMS,
      ruleset: "nfhs",
      book,
      teamScore: awardTeamPointsForBout([], book[0]!, TEAMS),
      referee: { name: "", verified: false },
    });
    assert.equal(unsigned.match.referee?.verified, false);
  });

  it("clearing the session leaves the saved match", () => {
    const book = [bookEntry({ id: "keep", weight: "157", winType: "major" })];
    const teamScore = awardTeamPointsForBout([], book[0]!, TEAMS);
    const saved = finishDual([], {
      id: "kept-dual",
      teamNames: TEAMS,
      ruleset: "nfhs",
      book,
      teamScore,
    });
    const session = emptyDualSession();
    assert.deepEqual(session.book, []);
    assert.deepEqual(session.teamScore, []);
    assert.equal(session.current, null);
    assert.equal(saved.matches.length, 1);
    assert.equal(saved.matches[0]?.id, "kept-dual");
    assert.equal(saved.matches[0]?.book[0]?.id, "keep");
    assert.deepEqual(saved.matches[0]?.teamTotals, [4, 0]);
    assert.equal(saved.session.book.length, 0);
    assert.equal(saved.session.teamScore.length, 0);
  });

  it("a wrong password does not delete the saved match", async () => {
    const record = await createPasswordRecord("mat-side");
    assert.ok(record);
    assert.equal(await passwordMatches(record, "wrong"), false);
    const book = [bookEntry({ id: "bout", winType: "decision" })];
    const saved = finishDual([], {
      id: "locked",
      teamNames: TEAMS,
      ruleset: "nfhs",
      book,
      teamScore: awardTeamPointsForBout([], book[0]!, TEAMS),
    });
    const attempt = await deleteSavedMatchIfPasswordOk(saved.matches, "locked", record, "wrong");
    assert.equal(attempt.deleted, false);
    assert.equal(attempt.matches.length, 1);
    assert.equal(attempt.matches[0]?.id, "locked");
  });

  it("the correct password deletes the saved match", async () => {
    const record = await createPasswordRecord("mat-side");
    assert.ok(record);
    assert.equal(await passwordMatches(record, "mat-side"), true);
    const book = [bookEntry({ id: "bout", winType: "decision" })];
    const saved = finishDual([], {
      id: "locked",
      teamNames: TEAMS,
      ruleset: "nfhs",
      book,
      teamScore: awardTeamPointsForBout([], book[0]!, TEAMS),
    });
    const attempt = await deleteSavedMatchIfPasswordOk(saved.matches, "locked", record, "mat-side");
    assert.equal(attempt.deleted, true);
    assert.equal(attempt.matches.length, 0);
    assert.deepEqual(removeSavedMatch(saved.matches, "locked"), []);
  });
});
