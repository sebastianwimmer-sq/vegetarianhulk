/* Selbstende der Saison: ab dem 01.02.2027 (lokale Zeit) baut die Seite kein Board mehr
   und zeigt nur noch, dass es im Dezember wieder ein Board gibt. */
export const SAISON_ENDE = '2027-02-01';

const [JAHR, MONAT, TAG] = SAISON_ENDE.split('-').map(Number);

export function istSaison(heute) {
  const zeit = heute instanceof Date ? heute.getTime() : NaN;
  if (Number.isNaN(zeit)) return false;
  return zeit < new Date(JAHR, MONAT - 1, TAG, 0, 0, 0).getTime();
}
