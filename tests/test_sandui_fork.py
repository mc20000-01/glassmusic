"""The web client consumes sandUI's canonical kit and stylesheet.

Offline, deterministic checks: no network, no browser, no build output. They
guard the wiring (Vite alias, layered imports, token bridge) and the vendored
upstream copy.
"""
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "src"))

UI = os.path.join(ROOT, "ui")
SANDUI = os.path.join(UI, "src", "sandui")


def read(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as fh:
        return fh.read()


class SanduiForkTests(unittest.TestCase):
    def test_upstream_is_vendored_for_reference(self):
        for rel in ("ui/vendor/sandui/assets/styles.css",
                    "ui/vendor/sandui/assets/app-pages/shared.js"):
            with self.subTest(path=rel):
                self.assertTrue(os.path.isfile(os.path.join(ROOT, rel)))

    def test_vite_routes_flufi_components_to_the_fork(self):
        config = read("ui/vite.config.ts")
        self.assertIn("src/sandui/components.tsx", config)
        self.assertIn(r"/^flufi-ui\/components$/", config)

    def test_main_imports_the_layered_core(self):
        main = read("ui/src/main.tsx")
        self.assertIn('import "./sandui/core.css"', main)
        self.assertIn('import "./sandui/app.css"', main)
        # The app layer must load after the core layer declaration.
        self.assertLess(main.index('"./sandui/core.css"'),
                        main.index('"./sandui/app.css"'))
        core = read("ui/src/sandui/core.css")
        self.assertIn("@layer flufi, sandui;", core)
        self.assertIn('flufi-ui/style.css" layer(flufi)', core)
        self.assertIn('vendor/sandui/assets/styles.css" layer(sandui)', core)
        # flufi is declared below sandUI so sandUI's primitives win.
        self.assertLess(core.index("flufi, sandui"), core.index("layer(flufi)"))

    def test_components_fork_visual_controls_but_keep_logic(self):
        kit = read("ui/src/sandui/components.tsx")
        for name in ("Container", "Input", "Textarea",
                     "SelectBox", "Slider", "Tabs", "PopoutContainer", "Table"):
            with self.subTest(component=name):
                self.assertIn(f"export const {name} = fork(", kit)
        # Buttons/links render directly so aria-label/aria-current survive.
        for name in ("Button", "TextIconButton", "TextLinkButton"):
            with self.subTest(component=name):
                self.assertIn(f"export const {name} = Sand", kit)
        self.assertIn("sand-btn--primary", kit)
        self.assertIn("sand-card", kit)
        # Behaviour components must stay byte-for-byte flufi.
        for name in ("Branch", "Case", "Then", "Else", "If", "Switch", "openContextMenu"):
            with self.subTest(behaviour=name):
                self.assertIn(name, kit)

    def test_canonical_core_and_bridge(self):
        css = read("ui/vendor/sandui/assets/styles.css")
        for selector in (".sand-card", ".sand-btn", ".sand-pill", ".sand-tabs",
                         ".sand-input", ".sand-spinner"):
            with self.subTest(selector=selector):
                self.assertIn(selector, css)
        bridge = read("ui/src/sandui/app.css")
        self.assertIn("--sand-canvas: var(--back)", bridge)
        self.assertIn("--theme-primary: var(--accent)", bridge)
        # Upstream's showcase table min-width would break glassmusic's scrollable
        # admin tables on phones; the app layer neutralises it.
        self.assertIn("min-width: 0", bridge)

    def test_server_still_serves_the_built_client(self):
        import glassmusic
        self.assertEqual(os.path.basename(glassmusic.UI_DIR), "ui")


if __name__ == "__main__":
    unittest.main()
