import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'

// Every bare lucide-preact import (app code and flufi-ui internals) goes
// through the shared registry so icon width/fill settings apply everywhere.
const lucideRegistry = fileURLToPath(new URL('./src/common/lucide.tsx', import.meta.url))

// The glassmusic component kit is a fork of sandUI: same behaviour contract as
// flufi-ui/components, but every visual control wears sandUI classes and uses
// the forked stylesheet imported by main.tsx.
const sanduiComponents = fileURLToPath(new URL('./src/sandui/components.tsx', import.meta.url))

// scripts/build_ui.sh builds the hosted client with TAURI_BUILD=1 and base `/`,
// so Flask serves the same fingerprinted `/assets/...` bundle that Tauri embeds.
// A bare `npm run build` still defaults to `/static/ui/` for older workflows.
//
// Preview builds (scripts/build_ui_preview.sh) pass UI_BASE=/prev/web/ and
// UI_OUT=web/prev/.artifacts/web so the same app is mountable under /prev/web/.
const uiBase = process.env.UI_BASE || (process.env.TAURI_BUILD === '1' ? '/' : '/static/ui/');
export default defineConfig({
    plugins: [preact()],
    resolve: {
        alias: [
            { find: /^lucide-preact$/, replacement: lucideRegistry },
            { find: /^flufi-ui\/components$/, replacement: sanduiComponents },
        ],
    },
    define: {
        'import.meta.env.VITE_APP_BASE': JSON.stringify(process.env.UI_BASE || '/'),
    },
    // Tauri bundles assets from the filesystem/tauri protocol; the hosted
    // bundle (scripts/build_ui.sh) uses the same root base served at /assets/.
    base: uiBase,
    build: {
        outDir: process.env.UI_OUT || '../web/ui',
        emptyOutDir: true,
    },
    server: {
        allowedHosts: ["vite.flufi.uk"],
        proxy: { '/api': 'http://127.0.0.1:8000' },
    },
})
