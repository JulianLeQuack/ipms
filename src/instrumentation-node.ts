import { shouldRunStartup, startup } from "./lib/startup";

/** Migrationen und erster Admin; bei Fehlern Meldung nach stderr und Abbruch mit Exit-Code 1. */
export async function runStartup(): Promise<void> {
  if (!shouldRunStartup(process.env)) return;
  try {
    await startup(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
