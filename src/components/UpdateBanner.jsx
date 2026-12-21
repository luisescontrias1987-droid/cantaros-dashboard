// UpdateBanner.jsx — Aviso de versión nueva sin service worker.
//
// La app estará a prueba y error unos meses: tras cada despliegue, quien
// ya la visitó puede quedarse con la versión en caché. Este componente
// compara los assets con hash (/assets/index-*.js|css) que cargó esta
// pestaña contra los que referencia el index.html que sirve el servidor
// ahora (pedido con cache: 'no-store' y query único para saltar cualquier
// caché HTTP o de service worker viejo). Si difieren, muestra un aviso
// discreto con botón Recargar; nunca recarga solo, para no interrumpir
// una captura a la mitad.
//
// Revisa cada 5 minutos, al volver a la pestaña (visibilitychange/focus)
// y al recuperar conexión (online). Solo corre en producción.
import React, { useEffect, useRef, useState } from 'react';

const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const FIRST_CHECK_MS = 30 * 1000;

// Firma de una versión: lista ordenada de assets con hash referenciados.
function signatureFromHtml(html) {
  const found = html.match(/\/assets\/[A-Za-z0-9._-]+\.(?:js|css)/g) || [];
  return Array.from(new Set(found)).sort().join('|');
}

function signatureFromDocument() {
  const urls = [];
  document
    .querySelectorAll('script[src*="/assets/"], link[href*="/assets/"]')
    .forEach((el) => {
      try {
        urls.push(new URL(el.src || el.href, window.location.href).pathname);
      } catch {
        /* ignorar */
      }
    });
  return Array.from(new Set(urls)).sort().join('|');
}

export default function UpdateBanner() {
  const [updateReady, setUpdateReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const baselineRef = useRef('');

  useEffect(() => {
    if (!import.meta.env.PROD) return undefined;
    baselineRef.current = signatureFromDocument();
    // Sin assets con hash (p. ej. algo raro en el HTML) no hay firma
    // confiable: mejor no avisar que avisar en falso.
    if (!baselineRef.current) return undefined;

    let alive = true;
    let checking = false;

    const check = async () => {
      if (!alive || checking || document.visibilityState === 'hidden') return;
      checking = true;
      try {
        const res = await fetch(`/?__version_check=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
        });
        if (!res.ok) return;
        const serverSignature = signatureFromHtml(await res.text());
        if (alive && serverSignature && serverSignature !== baselineRef.current) {
          setUpdateReady(true);
        }
      } catch {
        // Sin red o servidor caído: se reintenta en el siguiente ciclo.
      } finally {
        checking = false;
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };

    const firstTimer = setTimeout(check, FIRST_CHECK_MS);
    const interval = setInterval(check, CHECK_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    window.addEventListener('online', check);

    return () => {
      alive = false;
      clearTimeout(firstTimer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
      window.removeEventListener('online', check);
    };
  }, []);

  if (!updateReady || dismissed) return null;

  const reload = async () => {
    // Antes de recargar, retirar cualquier service worker y caché viejo
    // (la PWA anterior precacheaba el index.html) para que la recarga
    // traiga de verdad la versión en vivo. Es acción del usuario, con
    // su clic, nunca automática.
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      /* si algo falla, la recarga normal sigue siendo el camino */
    }
    window.location.reload();
  };

  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-24 z-[100] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-amber-300/40 bg-[#0b1f33]/95 px-4 py-3 text-sm text-white shadow-2xl backdrop-blur lg:bottom-6"
    >
      <span className="flex-1">
        Hay una versión nueva del panel. Recarga cuando termines lo que estás capturando.
      </span>
      <button
        type="button"
        onClick={reload}
        className="shrink-0 rounded-xl bg-amber-400 px-3 py-2 font-semibold text-[#0b1f33] transition hover:bg-amber-300"
      >
        Recargar
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Cerrar aviso"
        className="shrink-0 rounded-xl px-2 py-2 text-white/70 transition hover:text-white"
      >
        ✕
      </button>
    </div>
  );
}
