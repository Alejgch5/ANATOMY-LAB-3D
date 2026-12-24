// Aplica el tema y el idioma guardados antes de pintar (evita parpadeos). Es un archivo y no
// un script en línea para que la Content-Security-Policy no tenga que permitir scripts en
// línea (ADR 0052).
(function () {
  try {
    var stored = JSON.parse(localStorage.getItem('alab-preferences') || '{}').state || {};
    document.documentElement.classList.toggle('dark', stored.theme !== 'light');
    if (stored.locale === 'en' || stored.locale === 'es') {
      document.documentElement.lang = stored.locale;
    }
  } catch (error) {
    document.documentElement.classList.add('dark');
  }
})();
