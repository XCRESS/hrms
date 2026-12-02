import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from "path"
import { fileURLToPath } from 'url';
import tailwindcss from '@tailwindcss/vite'
import { sentryVitePlugin } from '@sentry/vite-plugin'
import process from 'node:process'

const uploadSourcemaps = !!process.env.SENTRY_AUTH_TOKEN;

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Vendor grouping shared by the chunking strategy below. Rolldown removed the
// object form of `manualChunks`, so the same intent is expressed as an explicit
// id -> chunk lookup driven by `advancedChunks.groups`.
const VENDOR_CHUNKS = {
  'router-vendor': ['react-router'],
  'ui-vendor': [
    '@radix-ui/react-select',
    '@radix-ui/react-popover',
    '@radix-ui/react-tabs',
    'lucide-react',
  ],
  'date-vendor': ['date-fns', 'date-fns-tz', 'luxon'],
  'form-vendor': ['react-hook-form', '@hookform/resolvers', 'zod'],
  'auth-vendor': ['jwt-decode'],
  'utils-vendor': ['clsx', 'tailwind-merge'],
  'map-vendor': ['leaflet', 'react-leaflet'],
  // jspdf was removed: nothing imported it. Salary slip PDFs go through
  // utils/pdfGenerator.ts, which builds HTML and calls window.print().
  'office-vendor': ['xlsx'],
};

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    // React Compiler (stable 1.0) auto-memoizes components, so manual
    // useMemo/useCallback/React.memo are no longer the default tool.
    // plugin-react v6 runs on oxc rather than Babel, so the compiler is opted
    // into via `babel` here — the plugin pulls in @rolldown/plugin-babel to run
    // just this one Babel pass and leaves the rest of the transform on oxc.
    react({
      babel: {
        plugins: [['babel-plugin-react-compiler', {}]],
      },
    }),
    tailwindcss(),
    // Maps are uploaded to Sentry then deleted, so they are never served publicly.
    uploadSourcemaps && sentryVitePlugin({
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
      telemetry: false,
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    sourcemap: uploadSourcemaps ? 'hidden' : false,
    // Ensure proper MIME types for JS modules
    assetsInlineLimit: 0,
    rollupOptions: {
      treeshake: {
        moduleSideEffects: false,
        propertyReadSideEffects: false,
        tryCatchDeoptimization: false
      },
      output: {
        // Add cache busting for better service worker handling
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
        // Oxc is the default minifier in Vite 8. `esbuild.drop` moved here.
        minify: {
          compress: {
            dropConsole: mode === 'production',
            dropDebugger: mode === 'production',
          },
        },
        // Replaces the removed object form of `manualChunks`. Each group tests
        // module ids against the package name so only real node_modules matches
        // are grouped — a substring test alone would also catch app files whose
        // path happens to contain the dependency name.
        //
        // Still worth keeping under Rolldown (measured 2026-08-21): with these
        // groups removed, Rolldown inlines shared vendors into every route that
        // imports them rather than splitting them out — EmployeeDirectory went
        // 93 kB -> 308 kB and TaskReportGenerator -> 291 kB, because xlsx and
        // leaflet were duplicated per route instead of cached once.
        advancedChunks: {
          groups: Object.entries(VENDOR_CHUNKS).map(([name, packages]) => ({
            name,
            test: new RegExp(
              `[\\\\/]node_modules[\\\\/](${packages
                .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
                .join('|')})[\\\\/]`
            ),
          })),
        },
      }
    }
  }
}))
