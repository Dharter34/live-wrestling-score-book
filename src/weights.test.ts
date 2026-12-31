import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { finishMatchReady, missingWeights } from "./dual.ts";
import { WEIGHTS, type BookEntry, type WinType } from "./rules.ts";
import {
  addWeightClass,
  defaultWeightList,
  defaultWeightLists,
  moveWeight,
  removeWeightClass,
  replaceWeightClass,
  resolveWeightList,
  restoreDefaultWeightLists,
  sortWeightList,
} from "./weights.ts";

const NEW_HS = ["107", "114", "121", "127", "133", "139", "145", "152", "160", "172", "189", "215", "285"];
const COLLEGE = ["125", "133", "141", "149", "157", "165", "174", "184", "197", "285"];

function bookEntry(weight: string, ruleset: "nfhs" | "ncaa" = "nfhs"): BookEntry {
  return {
    id: `bout-${weight}`,
    finishedAt: "2026-12-31T00:00:00.000Z",
    ruleset,
    weight,
    green: { name: "Alex Rivera", team: "Sample Valley HS" },
    red: { name: "Morgan Blake", team: "Example City HS" },
    greenScore: 8,
    redScore: 3,
    winner: "green",
    winType: "decision" as WinType,
    resultLabel: "decision",
    periods: [],
    actions: [],
  };
}

describe("editable weight lists", () => {
  it("uses the 13 high school default weights", () => {
    assert.deepEqual(WEIGHTS.nfhs, NEW_HS);
    assert.equal(WEIGHTS.nfhs.length, 13);
    assert.deepEqual(defaultWeightList("nfhs"), NEW_HS);
    assert.deepEqual(WEIGHTS.ncaa, COLLEGE);
  });

  it("checks finish-match completeness against an edited list", () => {
    const edited = ["100", "110", "120"];
    const partial = [bookEntry("100"), bookEntry("110")];
    assert.equal(finishMatchReady(partial, "nfhs", edited), false);
    assert.deepEqual(missingWeights(partial, "nfhs", edited), ["120"]);

    const complete = [...partial, bookEntry("120")];
    assert.equal(finishMatchReady(complete, "nfhs", edited), true);
    assert.deepEqual(missingWeights(complete, "nfhs", edited), []);

    const oldDefaults = NEW_HS.map((weight) => bookEntry(weight));
    assert.equal(finishMatchReady(oldDefaults, "nfhs"), true);
    assert.equal(finishMatchReady(oldDefaults, "nfhs", edited), false);
    assert.deepEqual(missingWeights(oldDefaults, "nfhs", edited), edited);
  });

  it("restores the high school default list without changing college", () => {
    let lists = defaultWeightLists();
    lists = { ...lists, nfhs: ["100", "110"], ncaa: ["125", "285"] };
    lists = restoreDefaultWeightLists(lists, "nfhs");
    assert.deepEqual(lists.nfhs, NEW_HS);
    assert.deepEqual(lists.ncaa, ["125", "285"]);
    lists = restoreDefaultWeightLists(lists, "ncaa");
    assert.deepEqual(lists.ncaa, COLLEGE);
  });

  it("adds, changes, removes, reorders, and re-sorts weight classes", () => {
    let list = ["110", "100"];
    list = addWeightClass(list, " 120 ") ?? list;
    assert.deepEqual(list, ["110", "100", "120"]);
    assert.equal(addWeightClass(list, "110"), null);
    list = replaceWeightClass(list, 1, "105") ?? list;
    assert.deepEqual(list, ["110", "105", "120"]);
    list = moveWeight(list, 2, -1);
    assert.deepEqual(list, ["110", "120", "105"]);
    list = sortWeightList(list);
    assert.deepEqual(list, ["105", "110", "120"]);
    list = removeWeightClass(list, 1) ?? list;
    assert.deepEqual(list, ["105", "120"]);
    assert.equal(removeWeightClass(["285"], 0), null);
  });

  it("falls back to defaults when a stored list is empty or invalid", () => {
    assert.deepEqual(resolveWeightList("nfhs", null), NEW_HS);
    assert.deepEqual(resolveWeightList("nfhs", []), NEW_HS);
    assert.deepEqual(resolveWeightList("nfhs", [" 130 ", "", "130", "140"]), ["130", "140"]);
    assert.deepEqual(resolveWeightList("ncaa", "nope"), COLLEGE);
  });
});
