import { describe, expect, it } from "vitest";
import { cn } from "@/lib/cn";

describe("cn", () => {
  it("combines class values and ignores falsy values", () => {
    expect(cn("btn", false && "hidden", undefined, { active: true, muted: false })).toBe(
      "btn active"
    );
  });
});
