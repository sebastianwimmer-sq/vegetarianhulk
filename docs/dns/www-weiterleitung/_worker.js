// www.vegetarianhulk.de leitet nur weiter. Als Skript statt _redirects, weil Pages eigene Kopfzeilen (HSTS) nicht auf Weiterleitungen setzt (gemessen 29.12.2026).
export default {
  fetch(anfrage) {
    const u = new URL(anfrage.url);
    return new Response(null, { status: 301, headers: {
      Location: 'https://vegetarianhulk.de' + u.pathname + u.search,
      'Strict-Transport-Security': 'max-age=2592000',
      'X-Content-Type-Options': 'nosniff',
    } });
  },
};
