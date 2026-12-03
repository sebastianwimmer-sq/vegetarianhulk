/* Vision Board (vegetarianhulk.de/vision-board, 03.12.2026): zwei getrennte, freiwillige Häkchen.
   „3-Tage-Reset“ = eine Mail mit dem Link aufs Blatt, KEIN Listeneintrag.
   „Newsletter“ = der bestehende Weg (Liste je Sprache + Berg-Starter).
   Beide zusammen gehen als Thema reset-letter durch EINE Bestätigungsmail. */
export const RESET_SEITE = {
  de: 'https://vegetarianhulk.de/vision-board/',
  en: 'https://vegetarianhulk.de/en/vision-board/',
};

export function bestaetigt(thema) {
  if (thema === 'reset') return { reset: true, letter: false };
  if (thema === 'reset-letter') return { reset: true, letter: true };
  if (thema === '') return { reset: false, letter: true };
  return { reset: false, letter: false };
}

/* Nach dem Klick im Bestätigungslink. deps: sendReset, addToList, sendStarter (je (email, sprache)).
   Gibt die Adresse zurück, auf die der Browser weitergeleitet wird; der Zustand steht hinter dem #. */
export async function resetBestaetigen({ email, sprache, thema }, deps) {
  const seite = RESET_SEITE[sprache === 'en' ? 'en' : 'de'];
  const was = bestaetigt(thema);
  try {
    await deps.sendReset(email, sprache);
  } catch (err) {
    console.error('vh-forms reset mail failed:', err.message || err);
    return `${seite}#reset-fehler`;
  }
  if (!was.letter) return `${seite}#reset-unterwegs`;
  try {
    await deps.addToList(email, sprache);
  } catch (err) {
    console.error('vh-forms reset letter list failed:', err.message || err);
    return `${seite}#letter-fehler`;
  }
  try { await deps.sendStarter(email, sprache); } catch (err) { console.error('vh-forms reset starter failed:', err.message || err); }
  return `${seite}#reset-unterwegs`;
}

/* Satzende in der Bestätigungsmail ({{ vb.was }}): sagt genau, was nach dem Klick kommt. */
export const WAS = {
  de: { reset: 'den 3-Tage-Reset angehakt.', 'reset-letter': 'den 3-Tage-Reset und den Newsletter angehakt.' },
  en: { reset: 'ticked the 3-day reset.', 'reset-letter': 'ticked the 3-day reset and the newsletter.' },
};
