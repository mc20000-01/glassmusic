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

// The built client is served by Flask from web/ui/ under /static/ui/, so a
// deep link (/artist/..., /set/...) and every asset URL keep working from the
// same origin with the session cookie.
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
    // Tauri bundles assets from the filesystem/tauri protocol; the web app is
    // served by Flask under /static/ui/.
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
