import babel from '@rolldown/plugin-babel'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'

export default defineConfig({
  plugins: [
    react(),
    babel({
      presets: [reactCompilerPreset()],
    }),
    viteStaticCopy({
      targets: [
        {
          src: 'docs/presentation/introduction/**/*',
          dest: 'docs/presentation/introduction',
          rename: { stripBase: 3 },
        },
      ],
    }),
  ],

  optimizeDeps: {
    include: ['react', 'react-dom', 'react/jsx-runtime'],
  },
  build: {
    rollupOptions: {
      input: { gallery: 'index.html', editor: 'editor.html' },
      output: {
        manualChunks(id) {
          const normalizedId = id.replace(/\\/g, '/')

          if (!normalizedId.includes('node_modules'))
            return
          // `?raw` framework styles are lazy imports. Let Rollup keep each variant in its own
          // chunk instead of folding all Bootswatch CSS into the eagerly shared vendor chunk.
          if (
            normalizedId.includes('/node_modules/bootswatch/dist/')
            || normalizedId.includes('/node_modules/bootstrap/dist/css/')
          ) {
            return
          }
          if (
            normalizedId.includes('/node_modules/react/')
            || normalizedId.includes('/node_modules/react-dom/')
            || normalizedId.includes('/node_modules/scheduler/')
            || normalizedId.includes('/node_modules/use-sync-external-store/')
            || normalizedId.includes('/node_modules/react-is/')
            || normalizedId.includes('/node_modules/prop-types/')
          ) {
            return 'react'
          }
          if (normalizedId.includes('@patternfly'))
            return 'patternfly'
          if (
            normalizedId.includes('@codemirror')
            || normalizedId.includes('@lezer')
            || normalizedId.includes('/@uiw/')
            || normalizedId.includes('/style-mod/')
            || normalizedId.includes('/w3c-keyname/')
            || normalizedId.includes('/crelt/')
          ) {
            return 'codemirror'
          }
          if (normalizedId.includes('/zustand/'))
            return 'zustand'
          if (normalizedId.includes('@mdi'))
            return 'mdi'
          if (normalizedId.includes('fflate'))
            return 'fflate'
          return 'vendor'
        },
      },
    },
  },
})
