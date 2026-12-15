import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Auswahl, Feld } from "../../../src/components/ui/feld";
import { Meldung } from "../../../src/components/ui/meldung";

const css = readFileSync("src/app/globals.css", "utf8");
const token = (n: string) => {
  const m = css.match(new RegExp(`--${n}:\\s*(#[0-9a-f]{6})`, "i"));
  if (!m) throw new Error(`Token ${n} fehlt`);
  return m[1]!;
};
const luminanz = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const kontrast = (a: string, b: string) => {
  const [hell, dunkel] = [luminanz(a), luminanz(b)].sort((x, y) => y - x);
  return (hell! + 0.05) / (dunkel! + 0.05);
};

describe("REQ-130: Design-Tokens", () => {
  it("REQ-130: definiert Farben, Abstände und Schrift als Tokens", () => {
    for (const n of ["farbe-text", "farbe-primaer", "abstand-3", "schrift"]) {
      expect(css).toContain(`--${n}:`);
    }
  });

  it("REQ-130: Text-/Hintergrund-Paare erreichen 4,5:1", () => {
    const paare: [string, string][] = [
      ["farbe-text", "farbe-hintergrund"],
      ["farbe-text", "farbe-flaeche"],
      ["farbe-text-gedaempft", "farbe-flaeche"],
      ["farbe-text-gedaempft", "farbe-hintergrund"],
      ["farbe-primaer-text", "farbe-primaer"],
      ["farbe-primaer", "farbe-flaeche"],
      ["farbe-fehler", "farbe-flaeche"],
      ["farbe-fehler", "farbe-fehler-grund"],
      ["farbe-erfolg", "farbe-erfolg-grund"],
    ];
    for (const [a, b] of paare) {
      expect(kontrast(token(a), token(b)), `${a} auf ${b}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("REQ-130: Fokus ist sichtbar hervorgehoben", () => {
    expect(css).toMatch(/:focus-visible\s*{[^}]*outline:\s*3px/);
  });
});

describe("REQ-130: Feld-Komponenten", () => {
  it("REQ-130: Beschriftung ist per for mit dem Feld verknüpft", () => {
    const html = renderToStaticMarkup(<Feld label="Titel" name="titel" />);
    const id = html.match(/<input id="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`<label for="${id}">Titel</label>`);
    expect(html).not.toContain("aria-invalid");
  });

  it("REQ-130: Fehler steht am Feld, per aria-describedby verknüpft, Feld ist ungültig markiert", () => {
    const html = renderToStaticMarkup(
      <Feld label="Titel" name="titel" fehler="Titel fehlt." hinweis="max. 300 Zeichen" />,
    );
    const id = html.match(/<input id="([^"]+)"/)?.[1];
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain(`aria-describedby="${id}-hinweis ${id}-fehler"`);
    expect(html).toContain(`id="${id}-fehler"`);
    expect(html).toContain("Titel fehlt.");
  });

  it("REQ-130: Auswahlfeld verknüpft Fehler ebenso und behält Optionen", () => {
    const html = renderToStaticMarkup(
      <Auswahl label="Land" name="land" fehler="Bitte wählen." defaultValue="DE">
        <option value="DE">Deutschland</option>
      </Auswahl>,
    );
    expect(html).toContain('aria-invalid="true"');
    expect(html).toMatch(/<select id="([^"]+)" aria-describedby="\1-fehler"/);
    expect(html).toContain("Deutschland");
  });

  it("REQ-130: Fehlermeldung wird vorgelesen", () => {
    expect(renderToStaticMarkup(<Meldung>Fehler</Meldung>)).toContain('role="alert"');
    expect(renderToStaticMarkup(<Meldung art="erfolg">Ok</Meldung>)).toContain('role="status"');
  });
});
