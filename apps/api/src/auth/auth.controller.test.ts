import { describe, expect, it } from "vitest";
import { safeReturnTo } from "./auth.controller";

describe("safeReturnTo", () => {
  it("keeps paths on our own site", () => {
    expect(safeReturnTo("/settings/team?tab=invites")).toBe("/settings/team?tab=invites");
  });

  it("refuses other origins and odd input", () => {
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "/a\r\nb",
      42,
    ]) {
      expect(safeReturnTo(bad)).toBe("/explorer");
    }
  });
});
