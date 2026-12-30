import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addRosterWrestler,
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
});