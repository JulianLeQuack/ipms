import { expect, type Locator, type Page } from "@playwright/test";

// Meldungstexte aus design.md ("Meldungstexte"), Art. 14.
export const MELDUNG_ANMELDUNG_FEHLGESCHLAGEN =
  "Anmeldung fehlgeschlagen. E-Mail-Adresse oder Passwort ist falsch, oder die Anmeldung ist nach mehreren Fehlversuchen vorübergehend gesperrt.";
export const MELDUNG_ANMELDUNG_NICHT_MOEGLICH =
  "Die Anmeldung ist derzeit nicht möglich. Bitte versuchen Sie es später erneut.";
export const MELDUNG_DIENST_NICHT_VERFUEGBAR =
  "Der Dienst ist vorübergehend nicht verfügbar. Bitte versuchen Sie es später erneut.";
export const MELDUNG_EMAIL_UNGUELTIG = "Die E-Mail-Adresse ist ungültig.";
export const MELDUNG_EMAIL_VERGEBEN = "Diese E-Mail-Adresse ist bereits vergeben.";
export const MELDUNG_PASSWORT_KURZ = "Das Passwort muss mindestens 12 Zeichen lang sein.";
export const MELDUNG_PASSWORT_GLEICH = "Das neue Passwort muss sich vom bisherigen unterscheiden.";
export const MELDUNG_LETZTER_ADMIN =
  "Der letzte aktive Admin kann nicht deaktiviert oder herabgestuft werden.";
export const MELDUNG_KEINE_BERECHTIGUNG = "Keine Berechtigung für diese Seite.";

/**
 * Oberflächenvertrag der Tests (aus den Formularfeldern in design.md, "Server Actions"):
 * Felder werden über ihr `name`-Attribut angesprochen, Absenden über den Submit-Button des
 * jeweiligen Formulars. Die Rolle ist ein `<select name="rolle">` mit den Werten
 * admin, bearbeiter, lesen. Zeilenformulare der Benutzerliste enthalten ein verstecktes Feld
 * `benutzerId` mit der Benutzer-ID; das Formular "Rolle ändern" enthält zusätzlich `rolle`,
 * das Formular "Deaktivieren" nur `benutzerId`.
 */
export function field(scope: Page | Locator, name: string): Locator {
  return scope.locator(`[name="${name}"]`);
}

/** Wartet auf die Antwort der Server Action (POST), die durch `trigger` ausgelöst wird. */
export async function afterAction(page: Page, trigger: () => Promise<void>): Promise<void> {
  const response = page.waitForResponse((r) => r.request().method() === "POST");
  await trigger();
  await response;
}

export async function openLoginForm(page: Page): Promise<void> {
  await page.goto("/anmeldung");
  await expect(field(page, "email")).toBeVisible();
  await page.waitForLoadState("networkidle");
}

/** Füllt das Anmeldeformular aus und sendet es ab (ohne Erwartung an das Ergebnis). */
export async function submitLogin(page: Page, email: string, password: string): Promise<void> {
  await field(page, "email").fill(email);
  await field(page, "passwort").fill(password);
  await afterAction(page, () => page.locator('form button[type="submit"]').click());
}

/** Meldet über die Oberfläche an; wartet nicht auf ein bestimmtes Ziel. */
export async function login(page: Page, email: string, password: string): Promise<void> {
  await openLoginForm(page);
  await submitLogin(page, email, password);
}

/** Meldet an und erwartet die Startseite. */
export async function loginToHome(page: Page, email: string, password: string): Promise<void> {
  await login(page, email, password);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "IPMS" })).toBeVisible();
}

export function userForm(page: Page, userId: number, kind: "rolle" | "deaktivieren"): Locator {
  const base = `form:has(input[name="benutzerId"][value="${userId}"])`;
  return kind === "rolle"
    ? page.locator(`${base}:has([name="rolle"])`)
    : page.locator(`${base}:not(:has([name="rolle"]))`);
}

export function createUserForm(page: Page): Locator {
  return page.locator('form:has([name="startpasswort"])');
}

export async function createUserViaUi(
  page: Page,
  user: { email: string; role: string; password: string },
): Promise<void> {
  const form = createUserForm(page);
  await field(form, "email").fill(user.email);
  await field(form, "rolle").selectOption(user.role);
  await field(form, "startpasswort").fill(user.password);
  await afterAction(page, () => form.locator('button[type="submit"]').click());
}

// --- Gesamtprotokoll (Feature audit, design.md "Seite /protokoll") ---------------------------

export const MELDUNG_KEINE_EINTRAEGE = "Keine Einträge gefunden.";
export const MELDUNG_VON_UNGUELTIG =
  "Das Datum im Feld „Von“ ist ungültig. Bitte ein gültiges Datum im Format TT.MM.JJJJ angeben.";
export const MELDUNG_ZEITRAUM_UMGEKEHRT = "Das Anfangsdatum liegt nach dem Enddatum.";
export const MELDUNG_OBJEKTTYP_UNBEKANNT = "Unbekannter Objekttyp.";
export const MELDUNG_BENUTZER_UNBEKANNT = "Der gewählte Benutzer existiert nicht.";
export const MELDUNG_NICHT_PROTOKOLLIERT =
  "Die Änderung wurde nicht gespeichert, weil sie nicht protokolliert werden konnte. Bitte versuchen Sie es später erneut.";

export const ZEITPUNKT_FORMAT = /^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}:\d{2}$/;

/**
 * Oberflächenvertrag des Gesamtprotokolls: Tabelle mit den Spalten Zeitpunkt, Benutzer,
 * Ereignis, Objekttyp, Objekt, Änderungen; Filterfelder `benutzer`, `typ`, `von`, `bis`
 * (GET-Formular, Schaltfläche "Filtern"); Blättern über die Links "Ältere Einträge" und
 * "Zu den neuesten Einträgen"; Fehler als `<p role="alert">`.
 */
export const PROTOKOLL_SPALTEN = [
  "Zeitpunkt",
  "Benutzer",
  "Ereignis",
  "Objekttyp",
  "Objekt",
  "Änderungen",
];

/** Zellentexte aller Zeilen der Protokolltabelle (leer, wenn keine Tabelle angezeigt wird). */
export async function protokollZeilen(page: Page): Promise<string[][]> {
  const rows = page.locator("table tbody tr");
  const count = await rows.count();
  const result: string[][] = [];
  for (let i = 0; i < count; i++) {
    const cells = await rows.nth(i).locator("td").allInnerTexts();
    result.push(cells.map((c) => c.trim()));
  }
  return result;
}

/** Öffnet /protokoll mit Suchparametern und wartet, bis die Seite geladen ist. */
export async function openProtokoll(page: Page, params: Record<string, string | number> = {}) {
  const query = new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)] as [string, string]),
  ).toString();
  await page.goto(`/protokoll${query ? `?${query}` : ""}`);
  await expect(page.getByRole("heading", { name: "Protokoll" })).toBeVisible();
}

/** Löst eine Aktion mit Rückfrage aus (REQ-137): erst den Auslöser, dann „Bestätigen“. */
export async function bestaetigt(form: Locator): Promise<void> {
  await form.getByRole("button").first().click();
  await form.getByRole("button", { name: "Bestätigen" }).click();
}

/** Öffnet einen Reiter der aktuell geöffneten Akte (REQ-138) und wartet auf die Hydration. */
export async function reiter(page: Page, name: string): Promise<void> {
  await page
    .getByRole("navigation", { name: "Bereiche dieser Akte" })
    .getByRole("link", { name: new RegExp(`^${name}`) })
    .click();
  await expect(
    page.getByRole("navigation", { name: "Bereiche dieser Akte" }).locator('[aria-current="true"]'),
  ).toHaveText(new RegExp(`^${name}`));
  await page.waitForLoadState("networkidle");
}
