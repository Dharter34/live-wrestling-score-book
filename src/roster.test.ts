import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addRosterWrestler,
  DEFAULT_TEAM_NAMES,
  migrateFlatRoster,
  normalizeRosterStorage,
  removeRosterWrestler,
  rosterLabel,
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

  it("reads legacy flat JSON arrays from storage shape", () => {
    const state = normalizeRosterStorage([
      { id: "1", name: "A", team: DEFAULT_TEAM_NAMES[0], weight: "120" },
    ]);
    assert.equal(state.version, 2);
    assert.deepEqual(state.teamNames[0], DEFAULT_TEAM_NAMES[0]);
  });
});