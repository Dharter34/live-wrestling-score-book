import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addRosterWrestler,
  compareWeightClasses,
  createSampleRosterState,
  DEFAULT_TEAM_NAMES,
  groupWrestlersByTeamAndWeight,
  groupWrestlersByWeightClass,
  migrateFlatRoster,
  normalizeRosterStorage,
  removeRosterWrestler,
  rosterLabel,
  sortWrestlersByWeightClass,
  updateRosterWrestler,
} from "./roster.ts";

describe("roster helpers", () => {
  it("formats roster labels with team and weight", () => {
    assert.equal(rosterLabel({ id: "1", name: "Pat", team: "North", weight: "157" }), "Pat · North · 157 lbs");
  });

  it("adds, updates, and removes wrestlers immutably", () => {
    const base = [{ id: "a", name: "A", team: "T", weight: "120" }];
    const added = addRosterWrestler(base, { name: "B", team: "U", weight: "126" });
    assert.equal(added.length, 2);
    const updated = updateRosterWrestler(added, added[1].id, { name: "Bob", team: "U", weight: "132" });
    assert.equal(updated[1].name, "Bob");
    const removed = removeRosterWrestler(updated, added[1].id);
    assert.deepEqual(removed, base);
  });

  it("migrates a flat roster into two team groups by team name count", () => {
    const flat = [
      { id: "1", name: "A", team: "Alpha", weight: "120" },
      { id: "2", name: "B", team: "Alpha", weight: "126" },
      { id: "3", name: "C", team: "Beta", weight: "132" },
      { id: "4", name: "D", team: "Gamma", weight: "138" },
    ];
    const state = migrateFlatRoster(flat);
    assert.deepEqual(state.teamNames, ["Alpha", "Beta"]);
    assert.equal(state.wrestlers.length, 4);
    assert.equal(state.wrestlers.find((w) => w.id === "4")?.team, "Gamma");
  });

  it("sorts weight classes numerically and puts empty weight last", () => {
    assert.ok(compareWeightClasses("132", "157") < 0);
    assert.equal(compareWeightClasses("", "120"), 1);
    const groups = groupWrestlersByWeightClass([
      { id: "1", name: "A", team: "T", weight: "157" },
      { id: "2", name: "B", team: "T", weight: "126" },
      { id: "3", name: "C", team: "T", weight: "" },
    ]);
    assert.deepEqual(
      groups.map((g) => g.displayLabel),
      ["126 lbs", "157 lbs", "No weight"],
    );
    const sorted = sortWrestlersByWeightClass([
      { id: "1", name: "Z", team: "T", weight: "157" },
      { id: "2", name: "A", team: "T", weight: "126" },
    ]);
    assert.deepEqual(sorted.map((w) => w.weight), ["126", "157"]);
  });

  it("groups roster by team then weight for display", () => {
    const state = createSampleRosterState();
    const grouped = groupWrestlersByTeamAndWeight(state);
    assert.equal(grouped.length, 2);
    assert.equal(grouped[0]?.team, DEFAULT_TEAM_NAMES[0]);
    const firstWeights = grouped[0]?.weightGroups.map((g) => g.weightClass) ?? [];
    assert.deepEqual(firstWeights, ["127", "133", "152", "160"]);
    assert.equal(grouped[0]?.weightGroups.find((g) => g.weightClass === "160")?.wrestlers.length, 2);
  });

  it("keeps wrestlers whose stored weight is off the current list", () => {
    const groups = groupWrestlersByWeightClass([
      { id: "1", name: "Jamie Carter", team: "T", weight: "141" },
      { id: "2", name: "Sam Parker", team: "T", weight: "149" },
      { id: "3", name: "Pat No Weight", team: "T", weight: "" },
    ]);
    assert.deepEqual(
      groups.map((g) => g.displayLabel),
      ["141 lbs", "149 lbs", "No weight"],
    );
    assert.equal(groups[0]?.wrestlers[0]?.name, "Jamie Carter");
    assert.equal(groups[1]?.wrestlers[0]?.name, "Sam Parker");
    assert.equal(groups[2]?.wrestlers[0]?.name, "Pat No Weight");
  });

  it("reads legacy flat JSON arrays from storage shape", () => {
    const state = normalizeRosterStorage([
      { id: "1", name: "A", team: DEFAULT_TEAM_NAMES[0], weight: "120" },
    ]);
    assert.equal(state.version, 2);
    assert.deepEqual(state.teamNames[0], DEFAULT_TEAM_NAMES[0]);
  });
});