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
export async function resetBestaetigen({ email, sprache, thema, schluessel }, deps) {
  const seite = RESET_SEITE[sprache === 'en' ? 'en' : 'de'];
  const was = bestaetigt(thema);
  /* Ein Link löst nur einmal Mails aus (Abschlussprüfung I2): wiederholte Klicks, Schleifen und Link-Scanner
     landen auf „unterwegs“ ohne neue Mail. Gemerkt wird erst nach Erfolg, ein Fehler darf neu versucht werden. */
  const schon = async () => { try { return Boolean(schluessel && deps.schonGesendet && (await deps.schonGesendet(schluessel))); } catch { return false; } };
  const merken = async () => { try { if (schluessel && deps.merken) await deps.merken(schluessel); } catch { /* nur Bremse */ } };
  if (await schon()) return `${seite}#reset-unterwegs`;
  try {
    await deps.sendReset(email, sprache);
  } catch (err) {
    console.error('vh-forms reset mail failed:', err.message || err);
    return `${seite}#reset-fehler`;
  }
  if (!was.letter) { await merken(); return `${seite}#reset-unterwegs`; }
  try {
    await deps.addToList(email, sprache);
  } catch (err) {
    console.error('vh-forms reset letter list failed:', err.message || err);
    return `${seite}#letter-fehler`;
  }
  try { await deps.sendStarter(email, sprache); } catch (err) { console.error('vh-forms reset starter failed:', err.message || err); }
  await merken();
  return `${seite}#reset-unterwegs`;
}

/* Satzende in der Bestätigungsmail ({{ vb.was }}): sagt genau, was nach dem Klick kommt. */
export const WAS = {
  de: { reset: 'den 3-Tage-Reset angehakt.', 'reset-letter': 'den 3-Tage-Reset und den Newsletter angehakt.' },
  en: { reset: 'ticked the 3-day reset.', 'reset-letter': 'ticked the 3-day reset and the newsletter.' },
};
