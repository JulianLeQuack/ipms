import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const compose = readFileSync("docker-compose.yml", "utf8");
const env = readFileSync(".env.example", "utf8");

describe("Entwicklungsdatenbank", () => {
  it("BUG-3: docker-compose legt die Datenbank aus DATABASE_URL an", () => {
    const url = env.match(/^DATABASE_URL=(\S+)/m)?.[1] ?? "";
    const name = new URL(url).pathname.slice(1);
    expect(compose).toMatch(new RegExp(`^\\s+POSTGRES_DB: ${name}$`, "m"));
  });
});
