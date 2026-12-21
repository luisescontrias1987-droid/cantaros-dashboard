import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // A prueba y error unos meses: el service worker precacheaba el
      // index.html y quien ya visitó la app veía la versión vieja tras
      // cada despliegue. selfDestroying genera un sw.js que se
      // desregistra y limpia sus cachés en los clientes que ya lo tienen;
      // la frescura queda en manos de los encabezados de vercel.json
      // (HTML sin caché, assets con hash inmutables) y del aviso de
      // versión nueva (src/components/UpdateBanner.jsx). Cuando la app
      // se estabilice se puede reactivar la PWA quitando esta línea.
      selfDestroying: true,
      registerType: 'autoUpdate',
      includeAssets: ['logo-cantaros.png', 'icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: 'Cántaros · Dashboard',
        short_name: 'Cántaros',
        description:
          'Panel de ventas, costos, inventario, horarios y documentos de Cántaros, Cazos y Cantares.',
        start_url: '/',
        display: 'standalone',
        background_color: '#0b1f33',
        theme_color: '#0b1f33',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/rest\/v1\/.*/i,
            handler: 'NetworkFirst',
            options: { cacheName: 'supabase-api', networkTimeoutSeconds: 8 },
          },
        ],
      },
    }),
  ],
  server: { port: 5173 },
  preview: { port: 4173 },
});
