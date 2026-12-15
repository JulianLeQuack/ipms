import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const dockerfile = readFileSync("Dockerfile", "utf8");
const compose = readFileSync("docker-compose.yml", "utf8");
const dockerignore = readFileSync(".dockerignore", "utf8");
const gitignore = readFileSync(".gitignore", "utf8");

describe("Container-Betrieb: Konfiguration", () => {
  it("REQ-100: Compose startet app nach gesunder db mit Datenbank ipms und Volume", () => {
    expect(compose).toMatch(/^ {2}app:/m);
    expect(compose).toMatch(/condition: service_healthy/);
    expect(compose).toMatch(/DATABASE_URL: postgres:\/\/postgres@db:5432\/ipms/);
    expect(compose).toMatch(/POSTGRES_DB: ipms/);
    expect(compose).toMatch(/ipms-db:\/var\/lib\/postgresql\/data/);
  });

  it("REQ-100: Admin-Werte kommen aus der Umgebung, kein Wert im Repo", () => {
    expect(compose).toMatch(/IPMS_ADMIN_PASSWORD: \$\{IPMS_ADMIN_PASSWORD:-\}/);
    expect(compose).toMatch(/IPMS_ADMIN_EMAIL: \$\{IPMS_ADMIN_EMAIL:-\}/);
    expect(dockerfile).not.toMatch(/PASSWORD/i);
  });

  it("REQ-101: Image ist mehrstufig und läuft ohne Root", () => {
    expect(dockerfile.match(/^FROM /gm)?.length).toBeGreaterThanOrEqual(3);
    const users = [...dockerfile.matchAll(/^USER (\S+)/gm)].map((m) => m[1]);
    expect(users.at(-1)).toBe("node");
    expect(dockerfile).toMatch(/\.next\/standalone/);
    expect(dockerfile).toMatch(/^CMD \["node", "server\.js"\]/m);
  });

  it("REQ-100: Standalone-Start setzt NEXT_RUNTIME, damit Migrationen und erster Admin laufen", () => {
    expect(dockerfile).toMatch(/^ENV NEXT_RUNTIME=nodejs$/m);
  });

  it("REQ-101: Healthcheck vorhanden", () => {
    expect(dockerfile).toMatch(/^HEALTHCHECK /m);
  });

  it("BUG-4: lokale Dokumente (data/) gelangen nicht in den Build-Kontext des Images", () => {
    expect(dockerignore).toMatch(/^\/?data\/?$/m);
  });

  it("REQ-101: .env bleibt aus Repo und Image, Ports nur an 127.0.0.1", () => {
    expect(dockerignore).toMatch(/^\.env$/m);
    expect(gitignore).toMatch(/^\.env$/m);
    const ports = [...compose.matchAll(/^\s+- "([^"]+:\d+)"$/gm)].map((m) => m[1]);
    expect(ports.length).toBeGreaterThanOrEqual(2);
    for (const p of ports) expect(p).toMatch(/^127\.0\.0\.1:/);
  });
});

describe("Container-Betrieb: make up", () => {
  function runUp(env: Record<string, string | undefined>) {
    const dir = mkdtempSync(path.join(tmpdir(), "ipms-up-"));
    copyFileSync("Makefile", path.join(dir, "Makefile"));
    return spawnSync("make", ["up"], { cwd: dir, encoding: "utf8", env: env as NodeJS.ProcessEnv });
  }

  it("REQ-100: ohne .env bricht make up mit deutscher Meldung ab", () => {
    // Fake-docker im PATH, damit der Test ohne Docker läuft und prüft, dass nichts gestartet wird.
    const bin = mkdtempSync(path.join(tmpdir(), "ipms-bin-"));
    execFileSync("sh", [
      "-c",
      `printf '#!/bin/sh\\necho GESTARTET >&2\\n' > ${bin}/docker && chmod +x ${bin}/docker`,
    ]);
    const r = runUp({ ...process.env, PATH: `${bin}:${process.env.PATH}` });
    expect(r.status).not.toBe(0);
    expect(r.stdout + r.stderr).toContain(".env fehlt");
    expect(r.stdout + r.stderr).toContain(".env.example");
    expect(r.stderr).not.toContain("GESTARTET");
  });

  it("REQ-100: ohne Docker bricht make up mit deutscher Meldung ab", () => {
    const bin = mkdtempSync(path.join(tmpdir(), "ipms-nodocker-"));
    for (const tool of ["sh", "make", "test"]) {
      execFileSync("sh", ["-c", `ln -s "$(command -v ${tool})" ${bin}/${tool}`]);
    }
    const r = runUp({ PATH: bin });
    expect(r.status).not.toBe(0);
    expect(r.stdout + r.stderr).toContain("Docker ist nicht installiert");
  });
});
