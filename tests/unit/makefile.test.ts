import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Makefile", () => {
  it("BUG-2: nutzt kein .RECIPEPREFIX, das GNU Make 3.81 (macOS) nicht kennt", () => {
    expect(readFileSync("Makefile", "utf8")).not.toMatch(/^\.RECIPEPREFIX/m);
  });

  it("BUG-2: die Targets rufen weiterhin dieselben Befehle auf", () => {
    const out = execFileSync("make", ["-n", "setup", "lint", "build"], {
      encoding: "utf8",
    });
    expect(out).toContain("npm ci");
    expect(out).toContain("npx tsc --noEmit");
    expect(out).toContain("npm run build");
  });
});
