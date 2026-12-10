import { type ChildProcess, spawn } from "node:child_process";
import { createServer } from "node:net";
import path from "node:path";

export async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

export type ServerEnv = {
  DATABASE_URL: string;
  IPMS_ADMIN_EMAIL?: string;
  IPMS_ADMIN_PASSWORD?: string;
  [key: string]: string | undefined;
};

export type ServerHandle = {
  readonly port: number;
  readonly baseUrl: string;
  readonly stdout: () => string;
  readonly stderr: () => string;
  /** Beendet sich der Prozess, liefert das Versprechen den Exit-Code (null bei Signal). */
  readonly exited: Promise<number | null>;
  hasExited(): boolean;
  stop(): Promise<void>;
};

/**
 * Startet `next start` (nach dem Build des Akzeptanzlaufs) als Kindprozess auf eigenem Port
 * mit eigener Umgebung. Die Umgebung des Testlaufs wird nicht vererbt, außer PATH/HOME usw.,
 * damit keine Admin-Konfiguration "durchrutscht".
 */
export async function startServer(env: ServerEnv): Promise<ServerHandle> {
  const port = await freePort();
  const childEnv: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined) continue;
    if (key.startsWith("IPMS_ADMIN_") || key === "DATABASE_URL" || key === "PORT") continue;
    childEnv[key] = value;
  }
  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined) childEnv[key] = value;
  }
  childEnv.PORT = String(port);
  childEnv.NODE_ENV = "production";

  const nextBin = path.resolve("node_modules/next/dist/bin/next");
  const child: ChildProcess = spawn(
    process.execPath,
    [nextBin, "start", "-p", String(port), "-H", "127.0.0.1"],
    { env: childEnv as NodeJS.ProcessEnv, stdio: ["ignore", "pipe", "pipe"] },
  );
  let out = "";
  let err = "";
  child.stdout?.on("data", (d) => (out += String(d)));
  child.stderr?.on("data", (d) => (err += String(d)));
  let exited = false;
  const exitedPromise = new Promise<number | null>((resolve) => {
    child.on("exit", (code) => {
      exited = true;
      resolve(code);
    });
    child.on("error", (e) => {
      err += `\n[spawn] ${e.message}`;
      exited = true;
      resolve(-1);
    });
  });

  return {
    port,
    baseUrl: `http://127.0.0.1:${port}`,
    stdout: () => out,
    stderr: () => err,
    exited: exitedPromise,
    hasExited: () => exited,
    async stop() {
      if (exited) return;
      child.kill("SIGTERM");
      const timer = setTimeout(() => child.kill("SIGKILL"), 5000);
      await exitedPromise;
      clearTimeout(timer);
    },
  };
}

/** Wartet, bis der Server HTTP-Anfragen beantwortet oder sich beendet hat. */
export async function waitUntilReady(server: ServerHandle, timeoutMs = 60_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (server.hasExited()) {
      throw new Error(
        `Server hat sich beendet (Exit-Code ${await server.exited}). stderr: ${server.stderr()}`,
      );
    }
    try {
      const res = await fetch(`${server.baseUrl}/anmeldung`, { redirect: "manual" });
      if (res.status > 0) return;
    } catch {
      // noch nicht bereit
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server wurde nicht rechtzeitig bereit. stderr: ${server.stderr()}`);
}

export type RunResult = {
  code: number | null;
  timedOut: boolean;
  stdout: string;
  stderr: string;
};

/** Startet den Server und wartet auf sein Ende (Startabbruch). Nach der Frist wird er beendet. */
export async function runUntilExit(env: ServerEnv, timeoutMs = 60_000): Promise<RunResult> {
  const server = await startServer(env);
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    void server.stop();
  }, timeoutMs);
  const code = await server.exited;
  clearTimeout(timer);
  return { code, timedOut, stdout: server.stdout(), stderr: server.stderr() };
}
