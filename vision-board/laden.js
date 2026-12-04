/* Board herunterladen. Handy: Teilen-Blatt (dort „Bild sichern“). Desktop: Download.
   Geht beides nicht (Instagram-Browser, altes iOS): das Bild groß zeigen, lange drücken zum Sichern. */
import { alsBlob } from './zeichnen.js';

const dateiname = (format) => `vision-board-2027-${format}.png`;

/* vorab: schon gezeichnetes Bild (vorrat.js). Dann läuft bis navigator.share kein await, das Tippen zählt noch. */
export async function laden({ format, zustand, bilder, t, dialog, bildEl, vorab = null }) {
  const blob = vorab || (await alsBlob(zustand, format, bilder, t));
  const datei = new File([blob], dateiname(format), { type: 'image/png' });
  const handy = matchMedia('(pointer: coarse)').matches;

  if (handy && navigator.canShare && navigator.canShare({ files: [datei] })) {
    try {
      await navigator.share({ files: [datei] });
      return 'geteilt';
    } catch (fehler) {
      if (fehler && fehler.name === 'AbortError') return 'abgebrochen';
      // sonst: weiter zum Zeigen
    }
  } else if (!handy && 'download' in HTMLAnchorElement.prototype) {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: dateiname(format) });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return 'geladen';
  }

  const alt = bildEl.src;
  if (alt.startsWith('blob:')) URL.revokeObjectURL(alt);
  bildEl.src = URL.createObjectURL(blob);
  bildEl.alt = t.bild_alt;
  dialog.showModal();
  return 'gezeigt';
}
