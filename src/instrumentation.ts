// Start-Hook (ADR 0003). Die Logik liegt in instrumentation-node.ts, damit Node.js-APIs
// (process.exit) nicht in die Edge-Laufzeit gelangen.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { runStartup } = await import("./instrumentation-node");
    await runStartup();
  }
}
