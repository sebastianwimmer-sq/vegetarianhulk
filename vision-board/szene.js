/* Himmel vor dem ersten Licht: Sterne in drei Tiefen (fern klein und blass, nah größer),
   leichtes Funkeln, die Berge folgen der Maus. Halte-Knopf für alles Endlose (WCAG 2.2.2),
   prefers-reduced-motion = Standbild. Gezeichnet wird nur, solange die Szene sichtbar ist. */
const TIEFEN = [
  { anzahl: 90, r: 0.7, alpha: 0.45, tempo: 0.15 },
  { anzahl: 45, r: 1.1, alpha: 0.7, tempo: 0.3 },
  { anzahl: 14, r: 1.7, alpha: 0.95, tempo: 0.55 },
];

export function szeneStarten({ szene, leinwand, knopf, telefon, texte }) {
  const ctx = leinwand.getContext('2d');
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
  let sterne = [];
  let sichtbar = true;
  let angehalten = ruhig.matches;
  let rahmen = 0;

  function messen() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const { width, height } = leinwand.getBoundingClientRect();
    leinwand.width = Math.round(width * dpr);
    leinwand.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sterne = TIEFEN.flatMap((t) => Array.from({ length: t.anzahl }, () => ({
      x: Math.random() * width, y: Math.random() * height * 0.75, phase: Math.random() * Math.PI * 2, ...t,
    })));
    malen(0);
  }

  function malen(zeit) {
    const { width, height } = leinwand.getBoundingClientRect();
    ctx.clearRect(0, 0, width, height);
    for (const s of sterne) {
      const funkeln = angehalten ? 1 : 0.65 + 0.35 * Math.sin(zeit / 900 * s.tempo + s.phase);
      const glanz = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 2.4);
      glanz.addColorStop(0, `rgba(255,255,255,${s.alpha * funkeln})`);
      glanz.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glanz;
      ctx.fillRect(s.x - s.r * 2.4, s.y - s.r * 2.4, s.r * 4.8, s.r * 4.8);
    }
  }

  function schleife(zeit) {
    rahmen = 0;
    if (angehalten || !sichtbar) return;
    malen(zeit);
    rahmen = requestAnimationFrame(schleife);
  }
  const weiter = () => { if (!rahmen && !angehalten && sichtbar) rahmen = requestAnimationFrame(schleife); };

  function knopfZeigen() {
    knopf.hidden = ruhig.matches;
    knopf.setAttribute('aria-pressed', String(angehalten));
    knopf.textContent = angehalten ? texte.sterne_weiter : texte.sterne_halt;
  }

  knopf.addEventListener('click', () => { angehalten = !angehalten; knopfZeigen(); if (angehalten) malen(0); else weiter(); });
  ruhig.addEventListener('change', () => { angehalten = ruhig.matches; knopfZeigen(); malen(0); weiter(); });
  new IntersectionObserver(([eintrag]) => { sichtbar = eintrag.isIntersecting; weiter(); }).observe(szene);
  new ResizeObserver(messen).observe(leinwand);

  if (matchMedia('(pointer: fine)').matches) {
    let geplant = false;
    let x = 0;
    addEventListener('pointermove', (e) => {
      if (ruhig.matches || angehalten) return;
      x = (e.clientX / innerWidth - 0.5) * 36;
      if (geplant) return;
      geplant = true;
      requestAnimationFrame(() => {
        geplant = false;
        szene.style.setProperty('--vb-mx', `${x.toFixed(1)}px`);
        telefon.style.setProperty('--vb-mx', `${x.toFixed(1)}px`);
      });
    }, { passive: true });
  }

  knopfZeigen();
  messen();
  weiter();
}
