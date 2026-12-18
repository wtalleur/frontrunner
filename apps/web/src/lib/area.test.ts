import { describe, expect, it } from "vitest";
import { parseZipArea } from "./area";

describe("parseZipArea", () => {
  it("accepts commas and spaces and removes duplicates", () => {
    expect(parseZipArea("74012, 74133 74012")).toEqual({ type: "zips", zips: ["74012", "74133"] });
  });

  it("explains what is wrong", () => {
    expect(parseZipArea("")).toBe("Enter at least one ZIP code");
    expect(parseZipArea("7401")).toBe('"7401" is not a 5-digit ZIP code');
  });
});
