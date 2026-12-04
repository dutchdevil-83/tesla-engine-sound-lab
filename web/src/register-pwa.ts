/// <reference types="vite/client" />

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const scope = new URL(import.meta.env.BASE_URL, document.baseURI);
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(new URL('sw.js', scope), {
      scope: scope.href, updateViaCache: 'none',
    }).catch(() => console.warn('Offline installation was unavailable.'));
  }, { once: true });
}
