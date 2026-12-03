/* Die zwei freiwilligen Häkchen. Ohne Haken keine Anfrage nach außen (auch kein Turnstile).
   Mit Haken geht nur die Mail-Adresse an den Worker, nie das Board. Danke erst nach Server-OK. */
const ENDPUNKT = 'https://vh-forms.peaking.workers.dev/newsletter/subscribe';
const TURNSTILE_SITEKEY = '0x4AAAAAAEUfGlaYARQSJ-Co';
const MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function themaFuer(reset, letter) {
  if (reset && letter) return 'reset-letter';
  if (reset) return 'reset';
  return '';
}

let turnstileLaden = null;
function turnstile() {
  if (turnstileLaden) return turnstileLaden;
  turnstileLaden = new Promise((ok, nein) => {
    if (window.turnstile) { ok(window.turnstile); return; }
    window.__vbTurnstile = () => ok(window.turnstile);
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__vbTurnstile';
    s.async = true;
    s.onerror = () => { turnstileLaden = null; nein(new Error('netz')); };
    document.head.append(s);
  });
  return turnstileLaden;
}

export function hakenStarten({ form, t, sprache }) {
  const reset = form.querySelector('#vb-haken-reset');
  const letter = form.querySelector('#vb-haken-letter');
  const zeile = form.querySelector('#vb-mailzeile');
  const mail = form.querySelector('#vb-mail');
  const honig = form.querySelector('#vb-honig');
  const knopf = form.querySelector('#vb-senden');
  const meldung = form.querySelector('#vb-meldung');
  const platz = form.querySelector('#vb-turnstile');
  let widget = null;
  let token = '';

  const melden = (text, art = 'ok') => { meldung.textContent = text; meldung.dataset.art = art; meldung.hidden = !text; };

  async function widgetZeigen() {
    if (widget !== null) return;
    try {
      const ts = await turnstile();
      widget = ts.render(platz, { sitekey: TURNSTILE_SITEKEY, language: sprache, callback: (wert) => { token = wert; }, 'expired-callback': () => { token = ''; } });
    } catch {
      widget = null;   // kein Netz: Abschicken meldet es, das Board ist davon unberührt
    }
  }

  function wechsel() {
    const an = reset.checked || letter.checked;
    zeile.hidden = !an;
    melden('');
    if (an) widgetZeigen();
  }
  reset.addEventListener('change', wechsel);
  letter.addEventListener('change', wechsel);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!reset.checked && !letter.checked) return;
    const adresse = mail.value.trim();
    if (!MAIL_RE.test(adresse)) { mail.setAttribute('aria-invalid', 'true'); melden(t.mail_pruefen, 'fehler'); mail.focus(); return; }
    mail.removeAttribute('aria-invalid');
    knopf.disabled = true;
    try {
      const antwort = await fetch(ENDPUNKT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: adresse, brand: 'vegetarianhulk', sprache, thema: themaFuer(reset.checked, letter.checked), turnstileToken: token, _honey: honig.value }),
      });
      if (!antwort.ok) throw new Error(String(antwort.status));
      zeile.hidden = true; reset.disabled = true; letter.disabled = true;
      melden(t.senden_ok);
    } catch (fehler) {
      melden(fehler instanceof TypeError ? t.senden_netz : t.senden_fehler, 'fehler');
      if (widget !== null && window.turnstile) { window.turnstile.reset(widget); token = ''; }
    } finally {
      knopf.disabled = false;
    }
  });
}
