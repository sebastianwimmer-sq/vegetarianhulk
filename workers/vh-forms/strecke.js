/* Wer schickt den Berg-Starter? (Sebi 05.12.2026 über cc: „Ja, umstellen“)
   Die Begrüßungsstrecke läuft als Brevo-Automatisierung: Mail 1 Berg-Starter sofort, Mail 2 Touren nach 3 Tagen,
   Mail 3 „Warum 4 Uhr“ nach 7 Tagen, DE (#5) und EN (#8). Dann setzt Brevo die Ein-Klick-Abmeldung (List-Unsubscribe,
   RFC 8058), die der Versand über /smtp/email nicht hat, und niemand bekommt zwei Begrüßungen.
   STARTER_VERSAND = "brevo" erst setzen, wenn die Automatisierung den Testversand an Sebis Adresse bestanden hat;
   bis dahin (und bei jedem anderen Wert) schickt der Worker den Starter wie bisher, damit keine Anmeldung leer ausgeht. */
export const starterVomWorker = (env) => String(env?.STARTER_VERSAND || 'worker').trim() !== 'brevo';
