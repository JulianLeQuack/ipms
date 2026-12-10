import { format } from "node:util";

export type Captured<T> = { value: T | undefined; error: unknown; output: string };

const METHODS = ["log", "info", "warn", "error", "debug", "trace"] as const;

/**
 * Fängt Konsolenausgaben (console.* und direkte Schreibzugriffe auf stdout/stderr) während
 * `fn` ab. Fehler von `fn` werden nicht geworfen, sondern zurückgegeben, damit Tests auch
 * die Ausgabe prüfen können, wenn die Funktion scheitert.
 */
export async function captureConsole<T>(fn: () => Promise<T> | T): Promise<Captured<T>> {
  const chunks: string[] = [];
  const originals = new Map<string, (...args: unknown[]) => void>();
  for (const m of METHODS) {
    originals.set(m, console[m].bind(console));
    console[m] = (...args: unknown[]) => {
      chunks.push(format(...args));
    };
  }
  const stdoutWrite = process.stdout.write;
  const stderrWrite = process.stderr.write;
  const sink = ((chunk: unknown) => {
    chunks.push(typeof chunk === "string" ? chunk : Buffer.from(chunk as Uint8Array).toString());
    return true;
  }) as typeof process.stdout.write;
  process.stdout.write = sink;
  process.stderr.write = sink;
  try {
    const value = await fn();
    return { value, error: undefined, output: chunks.join("\n") };
  } catch (error) {
    return { value: undefined, error, output: chunks.join("\n") };
  } finally {
    process.stdout.write = stdoutWrite;
    process.stderr.write = stderrWrite;
    for (const m of METHODS) console[m] = originals.get(m) as never;
  }
}

/** Text einer Fehlerkette (message, cause, code) für Prüfungen auf Geheimnisse. */
export function errorText(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;
  for (let i = 0; i < 5 && current; i++) {
    if (current instanceof Error) {
      parts.push(current.name, current.message, String(current.stack ?? ""));
      const code = (current as { code?: unknown }).code;
      if (code !== undefined) parts.push(String(code));
      current = (current as { cause?: unknown }).cause;
    } else {
      parts.push(String(current));
      break;
    }
  }
  return parts.join("\n");
}
