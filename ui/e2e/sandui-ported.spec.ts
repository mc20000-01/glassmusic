/** Browser checks ported from sandUI's `tests/` suite to mcmusic.
 *
 * sandUI drives Chromium over raw CDP (`browser.mjs`, `browser-check.mjs`,
 * `ui-a11y.test.mjs`, `responsive.test.mjs`). mcmusic already runs Playwright
 * against the built client, so the same checks live here:
 *
 *  - structure + accessible names for every route,
 *  - shell navigation affordances at each breakpoint,
 *  - a bounded, non-destructive interaction sweep that fails on uncaught
 *    exceptions or arrow controls that lose their glyph,
 *  - contrast on text over real composited backgrounds.
 *
 * Destructive controls (log out, delete, revoke, approve…) are deliberately
 * skipped: the sandUI sweep ran against a throwaway demo server, while these
 * tests run against the real app with stubbed API responses.
 */
import { expect, type Page } from "@playwright/test";

import { ROUTES, openRoute, test } from "./fixtures";

const SWEEP_ROUTES = [
    "/",
    "/search",
    "/artists",
    "/playlists",
    "/settings",
    "/devices",
    "/upload",
    "/offline",
    "/listeners",
] as const;

const DESTRUCTIVE = new RegExp(
    [
        "log out", "logout", "sign out", "delete", "remove", "unlink",
        "disconnect", "revoke", "reset", "clear", "ban", "block", "approve",
        "deny", "reject", "stop", "cancel", "leave", "wipe", "purge",
        "sign out", "deauthorize",
    ].join("|"),
    "i",
);

type ControlReport = {
    label: string;
    tag: string;
    reason: string;
};

/** Collect visible controls missing an accessible name, plus duplicate ids. */
async function auditStructure(page: Page) {
    return page.evaluate(() => {
        const name = (el: Element): string => {
            const aria = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby");
            if (aria) return aria;
            const title = el.getAttribute("title");
            if (title) return title;
            const alt = el.getAttribute("alt");
            if (alt) return alt;
            const placeholder = el.getAttribute("placeholder");
            if (placeholder) return placeholder;
            if (el.id) {
                const labelled = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
                if (labelled) return (labelled.textContent || "").trim();
            }
            if (el.closest("label")) return "label";
            const text = (el as HTMLElement).innerText || el.textContent || "";
            return text.replace(/\s+/g, " ").trim();
        };
        const visible = (el: Element) => {
            const cs = getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden") return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
        };
        const label = (el: Element) => {
            const tag = el.tagName.toLowerCase();
            const id = el.id ? `#${el.id}` : "";
            const cls = typeof el.className === "string" && el.className
                ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}`
                : "";
            const text = ((el as HTMLElement).innerText || "").replace(/\s+/g, " ").trim().slice(0, 40);
            return `${tag}${id}${cls}${text ? ` "${text}"` : ""}`;
        };

        const missing: Array<{ label: string; tag: string; reason: string }> = [];
        const selectors = [
            "button",
            "a[href]",
            "input:not([type=hidden])",
            "select",
            "textarea",
            '[role="button"]',
            '[role="link"]',
            '[role="switch"]',
            '[role="checkbox"]',
            "img",
        ];
        for (const sel of selectors) {
            for (const el of Array.from(document.querySelectorAll(sel))) {
                if (!visible(el)) continue;
                if (el.getAttribute("aria-hidden") === "true") continue;
                if (el.closest('[aria-hidden="true"]')) continue;
                if (sel === "img" && el.getAttribute("alt") === "") continue;
                if (!name(el)) missing.push({ label: label(el), tag: sel, reason: "no accessible name" });
            }
        }

        const seen = new Map<string, number>();
        for (const el of Array.from(document.querySelectorAll("[id]"))) {
            const id = el.id;
            seen.set(id, (seen.get(id) || 0) + 1);
        }
        const dupes = Array.from(seen.entries()).filter(([, count]) => count > 1);

        return {
            missing,
            dupes: dupes.map(([id, count]) => `${id} ×${count}`),
            main: !!document.querySelector('main[class^="content-"]'),
            headings: document.querySelectorAll("h1, h2, h3, h4, h5, h6").length,
        };
    });
}

for (const route of ROUTES) {
    test(`structure and accessible names: ${route}`, async ({ signedInPage: page }) => {
        await page.setViewportSize({ width: 1280, height: 900 });
        await openRoute(page, route);

        const report = await auditStructure(page);
        expect(report.main, `missing <main> on ${route}`).toBe(true);
        expect(report.headings, `no heading on ${route}`).toBeGreaterThan(0);
        expect(report.dupes, `duplicate ids on ${route}`).toEqual([]);
        expect(
            report.missing,
            `unlabelled controls on ${route}:\n${report.missing.map((m: ControlReport) => `${m.tag}: ${m.label}`).join("\n")}`,
        ).toEqual([]);
    });
}

test("shell navigation affordances follow the breakpoints", async ({ signedInPage: page }) => {
    const cases = [
        { width: 320, tier: "phone", menu: true },
        { width: 430, tier: "phone", menu: true },
        { width: 799, tier: "tablet", menu: true },
        { width: 800, tier: "compact", menu: false },
        { width: 1099, tier: "compact", menu: false },
        { width: 1100, tier: "full", menu: false },
        { width: 1280, tier: "full", menu: false },
    ] as const;

    for (const item of cases) {
        await page.setViewportSize({ width: item.width, height: 800 });
        await openRoute(page, "/");

        await expect(page.locator("#app > div").first()).toHaveAttribute("data-tier", item.tier);
        const menu = page.getByTitle("Open menu");
        if (item.menu) {
            await expect(menu, `menu trigger at ${item.width}px`).toBeVisible();
            const box = await menu.boundingBox();
            expect(box, `menu trigger has no box at ${item.width}px`).not.toBeNull();
            expect(box!.width).toBeGreaterThanOrEqual(32);
            expect(box!.height).toBeGreaterThanOrEqual(32);
            expect(box!.x).toBeGreaterThanOrEqual(-1);
            expect(box!.x + box!.width).toBeLessThanOrEqual(item.width + 1);
        } else {
            await expect(menu).toHaveCount(0);
            const sidebar = page.locator("#left-sidebar");
            await expect(sidebar).toBeVisible();
            expect((await sidebar.boundingBox())!.width).toBeGreaterThan(0);
        }
    }
});

test("the mobile drawer opens and closes from the menu trigger", async ({ signedInPage: page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await openRoute(page, "/");

    const sidebar = page.locator("#left-sidebar");
    const trigger = page.getByTitle("Open menu");
    await expect(sidebar).toHaveClass(/mobile/);
    await expect(sidebar).not.toHaveClass(/\bopen\b/);
    await expect(sidebar).toHaveCSS("visibility", "hidden");

    await trigger.click();
    await expect(sidebar).toHaveClass(/\bopen\b/);
    await expect(sidebar).toHaveCSS("visibility", "visible");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTitle("Close menu")).toBeVisible();
    const inside = await page.evaluate(() =>
        document.querySelector("#left-sidebar .mobile-drawer")?.contains(document.activeElement) ?? false);
    expect(inside, "focus moves into the drawer").toBe(true);

    await page.keyboard.press("Escape");
    await expect(sidebar).not.toHaveClass(/\bopen\b/);
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expect(sidebar).toHaveClass(/\bopen\b/);
    await page.getByTitle("Close menu").click();
    await expect(sidebar).not.toHaveClass(/\bopen\b/);
});

/** The sandUI interaction sweep, bounded to visible controls inside <main>.
 *  It records before/after arrow glyphs and fails on uncaught exceptions. */
async function sweepRoute(page: Page, route: string) {
    return page.evaluate(async (destructiveSource: string) => {
        const destructive = new RegExp(destructiveSource, "i");
        const filePicker = /choose file|browse|select file|upload file|pick file/i;
        const arrow = /(^|[-_])(arrow|chevron|caret)([-_]|$)/i;
        const failures: string[] = [];
        const raf = () => new Promise<void>(resolve =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

        const visible = (el: Element) => {
            const cs = getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden") return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
        };
        const label = (el: Element) => {
            const text = (el as HTMLElement).innerText || "";
            return text.replace(/\s+/g, " ").trim().slice(0, 60) ||
                el.getAttribute("aria-label") || el.getAttribute("title") || el.tagName;
        };
        const iconNames = (el: Element) =>
            Array.from(el.querySelectorAll("svg, [data-lucide], [class*='lucide-']"))
                .map(node => node.getAttribute("data-lucide") ||
                    Array.from(node.classList).find(c => c.startsWith("lucide-")) || "")
                .filter(Boolean);
        const isArrow = (el: Element) => iconNames(el).some(name => arrow.test(name));
        const marker = (el: Element, id: string) => {
            el.setAttribute("data-e2e-sweep", id);
            return `[data-e2e-sweep="${id}"]`;
        };

        const buttons = Array.from(document.querySelectorAll("main button"))
            .filter((el): el is HTMLButtonElement => el instanceof HTMLButtonElement && visible(el));
        let index = 0;
        for (const button of buttons) {
            if (button.disabled) continue;
            const text = label(button);
            if (destructive.test(text) || filePicker.test(text)) continue;
            if (button.querySelector('input[type="file"]')) continue;
            const hadArrow = isArrow(button);
            const sel = marker(button, String(index++));
            const pathBefore = location.pathname;
            button.click();
            await raf();
            const after = document.querySelector(sel);
            if (!document.querySelector('main[class^="content-"]')) {
                failures.push(`"${text}" removed <main>`);
                break;
            }
            if (hadArrow && after && !isArrow(after)) {
                failures.push(`"${text}" lost its arrow glyph`);
            }
            if (location.pathname !== pathBefore) break;
        }

        const inputs = Array.from(document.querySelectorAll("main input, main select, main textarea"))
            .filter((el): el is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
                el instanceof HTMLElement && visible(el) && !el.hasAttribute("disabled"));
        for (const input of inputs) {
            const type = (input.getAttribute("type") || input.tagName).toLowerCase();
            if (type === "hidden" || type === "file" || type === "password") continue;
            const text = label(input);
            if (destructive.test(text)) continue;
            try {
                if (input instanceof HTMLSelectElement) {
                    if (input.options.length > 1) {
                        input.selectedIndex = (input.selectedIndex + 1) % input.options.length;
                    }
                    input.dispatchEvent(new Event("change", { bubbles: true }));
                } else if (input instanceof HTMLInputElement &&
                    (type === "checkbox" || type === "radio")) {
                    input.click();
                } else if (input instanceof HTMLInputElement && type === "range") {
                    const min = Number(input.min || 0);
                    const max = Number(input.max || 100);
                    input.value = String(min + (max - min) / 2);
                    input.dispatchEvent(new Event("input", { bubbles: true }));
                    input.dispatchEvent(new Event("change", { bubbles: true }));
                } else {
                    input.value = "check";
                    input.dispatchEvent(new Event("input", { bubbles: true }));
                    input.dispatchEvent(new Event("change", { bubbles: true }));
                }
            } catch (err) {
                failures.push(`input "${text}" threw: ${(err as Error).message}`);
            }
            await raf();
        }

        return failures;
    }, DESTRUCTIVE.source);
}

for (const route of SWEEP_ROUTES) {
    test(`interaction sweep: ${route}`, async ({ signedInPage: page }) => {
        const errors: string[] = [];
        page.on("pageerror", err => errors.push(err.message));
        await page.setViewportSize({ width: 1280, height: 900 });
        await openRoute(page, route);

        const failures = await sweepRoute(page, route);
        expect(failures, `interaction failures on ${route}:\n${failures.join("\n")}`).toEqual([]);
        expect(errors, `uncaught page errors on ${route}:\n${errors.join("\n")}`).toEqual([]);
    });
}

test("text keeps readable contrast in the light and dark palettes", async ({ signedInPage: page }) => {
    const measure = async () => page.evaluate(() => {
        const parse = (value: string) => {
            const match = value.match(/rgba?\(([^)]+)\)/);
            if (!match) return null;
            const [r, g, b, a = "1"] = match[1].split(",").map(v => v.trim());
            return { r: Number(r), g: Number(g), b: Number(b), a: Number(a) };
        };
        const lum = (c: { r: number; g: number; b: number }) => {
            const channel = (v: number) => {
                const n = v / 255;
                return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
            };
            return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
        };
        const blend = (fg: any, bg: any) => ({
            r: fg.r * fg.a + bg.r * (1 - fg.a),
            g: fg.g * fg.a + bg.g * (1 - fg.a),
            b: fg.b * fg.a + bg.b * (1 - fg.a),
            a: 1,
        });
        const background = (el: Element) => {
            const stack: any[] = [];
            for (let node: Element | null = el; node; node = node.parentElement) {
                const bg = parse(getComputedStyle(node).backgroundColor);
                if (bg && bg.a > 0) stack.push(bg);
                if (bg && bg.a >= 1) break;
            }
            let out = { r: 255, g: 255, b: 255, a: 1 };
            for (let i = stack.length - 1; i >= 0; i -= 1) out = blend(stack[i], out);
            return out;
        };

        const failures: string[] = [];
        for (const el of Array.from(document.querySelectorAll("main *"))) {
            if (!(el instanceof HTMLElement)) continue;
            // WCAG 1.4.3 exempts inactive controls; sandUI fades them with
            // opacity, which a computed-colour probe cannot see anyway.
            if (el.matches(":disabled, [aria-disabled='true']")) continue;
            const cs = getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden") continue;
            const box = el.getBoundingClientRect();
            if (box.width < 2 || box.height < 2) continue;
            const text = Array.from(el.childNodes)
                .filter(node => node.nodeType === Node.TEXT_NODE)
                .map(node => node.textContent || "")
                .join(" ")
                .replace(/\s+/g, " ")
                .trim();
            if (!text) continue;
            const fg = parse(cs.color);
            if (!fg) continue;
            const bg = background(el);
            const f = blend(fg, bg);
            const ratio = (Math.max(lum(f), lum(bg)) + 0.05) / (Math.min(lum(f), lum(bg)) + 0.05);
            const size = parseFloat(cs.fontSize);
            const large = size >= 24 || (size >= 18.66 && parseInt(cs.fontWeight, 10) >= 700);
            if (ratio < (large ? 3 : 4.5)) {
                failures.push(`${el.tagName.toLowerCase()}.${String(el.className).split(/\s+/).slice(0, 2).join(".")} "${text.slice(0, 40)}" ${ratio.toFixed(2)}:1`);
            }
        }
        return failures;
    });

    const settings = {
        volume: 0.8, covers: true, hide_explicit: false, offline_audio: false,
        rotur_activity: false, discord_activity: false, theme: "violet-dark",
        accent: "", autoplay: false,
    };

    for (const route of ["/", "/settings", "/admin", "/devices"] as const) {
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.unroute("**/api/settings");
        await page.route("**/api/settings", r => r.fulfill({
            status: 200,
            contentType: "application/json; charset=utf-8",
            body: JSON.stringify({ ...settings, theme: "violet-light" }),
        }));
        await openRoute(page, route);
        // The palette swap animates button colours for 160ms; measure once the
        // transition has settled so a mid-fade colour cannot read as a failure.
        await page.waitForTimeout(300);
        const light = await measure();
        expect(light, `light contrast on ${route}:\n${light.join("\n")}`).toEqual([]);

        await page.unroute("**/api/settings");
        await page.route("**/api/settings", r => r.fulfill({
            status: 200,
            contentType: "application/json; charset=utf-8",
            body: JSON.stringify(settings),
        }));
        await openRoute(page, route);
        await page.waitForTimeout(300);
        const dark = await measure();
        expect(dark, `dark contrast on ${route}:\n${dark.join("\n")}`).toEqual([]);
    }
});
