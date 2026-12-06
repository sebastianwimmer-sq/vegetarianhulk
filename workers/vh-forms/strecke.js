/* Wer schickt den Berg-Starter? (Sebi 05.12.2026 über cc: „Ja, umstellen“)
   Die Begrüßungsstrecke läuft als Brevo-Automatisierung: Mail 1 Berg-Starter sofort, Mail 2 Touren nach 3 Tagen,
   Mail 3 „Warum 4 Uhr“ nach 7 Tagen, DE (#5) und EN (#8). Dann setzt Brevo die Ein-Klick-Abmeldung (List-Unsubscribe,
   RFC 8058), die der Versand über /smtp/email nicht hat, und niemand bekommt zwei Begrüßungen.
   STARTER_VERSAND = "brevo" erst setzen, wenn die Automatisierung den Testversand an Sebis Adresse bestanden hat;
   bis dahin (und bei jedem anderen Wert) schickt der Worker den Starter wie bisher, damit keine Anmeldung leer ausgeht. */
export const starterVomWorker = (env) => String(env?.STARTER_VERSAND || 'worker').trim() !== 'brevo';

/* Vorname (cc 06.12.2026: Testanmeldung mit „Sebi“, die Mail sagte trotzdem „Hey du“). Das Formular schickt
   firstName mit, der Worker warf ihn bis hierher weg. Jetzt reist er im signierten Bestätigungs-Link mit und
   landet beim Klick im Brevo-Feld VORNAME, das die Vorlagen als {{ contact.VORNAME | default : "du" }} lesen.
   Bereinigt: nur Buchstaben, Leerzeichen, Bindestrich, Apostroph und Punkt, höchstens 40 Zeichen; der Trenner „|“
   des Links und Steuerzeichen fallen damit von selbst weg. Leer heißt: kein Feld, die Vorlage sagt „du“. */
const VORNAME_MAX = 40;
export function vornameVon(wert) {
  if (typeof wert !== 'string') return '';
  return wert.normalize('NFC').replace(/[^\p{L}\p{M} '’.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, VORNAME_MAX).trim();
}

/* Body für POST /contacts: Liste immer, VORNAME nur, wenn einer da ist (ein leeres Feld überschriebe einen alten). */
export function kontaktDaten(email, liste, vorname = '') {
  const v = vornameVon(vorname);
  return { email, listIds: [liste], updateEnabled: true, ...(v ? { attributes: { VORNAME: v } } : {}) };
}

/* Anrede in den Mails, die der Worker selbst schickt (DOI, Rückfall-Starter, Radar-Willkommen): der bereinigte
   Vorname, HTML-sicher, sonst der Standard der Vorlage („du“ / „there“). cc 06.12.2026: DOI sagte „Hey du“. */
export function anrede(vorname, ersatz) {
  const v = vornameVon(vorname);
  return v ? v.replace(/['’]/g, (c) => (c === "'" ? '&#39;' : c)) : ersatz;
}
