/* Vorrat fertiger Board-Bilder je Format (Abschlussprüfung I4).
   iOS lässt navigator.share nur kurz nach dem Tippen zu. Wird erst nach dem Tippen gezeichnet und kodiert,
   ist das Zeitfenster auf echten iPhones oft vorbei. Darum wird vorher gezeichnet; der Knopf nimmt das Bild synchron.
   stand = Fingerabdruck des Boards: ändert sich etwas, gilt kein altes Bild mehr. */
export function vorrat(zeichnen) {
  let aktuell = null;          // Stand, für den der Vorrat gilt
  const bilder = new Map();    // format → Bild (nur für aktuell)

  async function vorbereiten(formate, stand) {
    if (stand !== aktuell) { aktuell = stand; bilder.clear(); }
    for (const format of formate) {
      if (stand !== aktuell) return;            // überholt
      if (bilder.has(format)) continue;
      try {
        const bild = await zeichnen(format, stand);
        if (stand === aktuell) bilder.set(format, bild);
      } catch {
        // ohne Vorrat zeichnet der Knopf selbst (alter Weg mit Bild-groß-Ausweich)
      }
    }
  }

  const sofort = (format, stand) => (stand === aktuell && bilder.has(format) ? bilder.get(format) : null);

  return { vorbereiten, sofort };
}
