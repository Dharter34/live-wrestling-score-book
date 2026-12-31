import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { boutLayout } from "./layout.ts";

describe("boutLayout", () => {
  it("uses the phone layout on a typical phone portrait viewport", () => {
    assert.equal(boutLayout(390, 844), "phone");
  });

  it("uses the phone layout on a short phone landscape viewport", () => {
    assert.equal(boutLayout(844, 390), "phone");
  });

  it("uses the tablet layout on a typical tablet portrait viewport", () => {
    assert.equal(boutLayout(820, 1180), "tablet");
  });

  it("uses the tablet layout on a tablet landscape viewport under laptop width", () => {
    assert.equal(boutLayout(1024, 768), "tablet");
  });

  it("uses the laptop layout on common laptop viewports", () => {
    assert.equal(boutLayout(1280, 800), "laptop");
    assert.equal(boutLayout(1366, 768), "laptop");
    assert.equal(boutLayout(1440, 900), "laptop");
  });

  it("keeps the laptop layout when a laptop window is short", () => {
    assert.equal(boutLayout(1280, 600), "laptop");
    assert.equal(boutLayout(1100, 500), "laptop");
  });

  it("does not switch a wide short window to the phone layout", () => {
    assert.equal(boutLayout(1100, 400), "laptop");
  });
});
