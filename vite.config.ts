import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => {
  // `npm run demo` : version de test autonome (un seul fichier JS), données dans le navigateur
  const demo = mode === 'demo'

  return {
    // NEXT_PUBLIC_* : noms utilisés par l'intégration Supabase de Vercel, acceptés aussi
    envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
    build: demo
      ? { outDir: 'dist-demo', rollupOptions: { output: { inlineDynamicImports: true } } }
      : {
          rollupOptions: {
            output: {
              manualChunks: {
                react: ['react', 'react-dom'],
                supabase: ['@supabase/supabase-js'],
              },
            },
          },
        },
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: 'Secret',
          short_name: 'Secret',
          description: 'Mon budget du mois, rien qu’à moi.',
          lang: 'fr',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#070B18',
          theme_color: '#070B18',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        },
      }),
    ],
  }
})
