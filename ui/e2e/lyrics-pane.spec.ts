/** Guards for the full-screen Lyrics pane: the player bar and the now-playing
 *  sheet both link to it, the active line follows playback, and the pane stays
 *  inside the viewport at the common desktop widths.
 */
import { expect, type Page } from "@playwright/test";
import { openRoute, test } from "./fixtures";

const LRC = [
    "[00:00.00]First line",
    "[00:08.00]Second line",
    "[00:20.00]Whenever there's a lull between the void",
    "[00:32.00]Last line",
].join("\n");

async function stubLyrics(page: Page) {
    await page.route("**/api/tracks/**/lyrics", route => route.fulfill({
        status: 200,
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify({ lyrics: LRC, source: "lrclib" }),
    }));
}

/** Deep-link to the pane without depending on a control that folds at compact
 *  widths; the player-bar link itself is covered by its own test at 1280. */
async function openPane(page: Page) {
    await openRoute(page, "/");
    await page.evaluate(() => {
        history.pushState(null, "", "/lyrics");
        window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await expect(page.locator(".lyrics-pane")).toBeVisible();
}

test("the player bar opens the full-screen lyrics pane", async ({ signedInPage }) => {
    await signedInPage.setViewportSize({ width: 1280, height: 800 });
    await stubLyrics(signedInPage);
    await openRoute(signedInPage, "/");

    await signedInPage.locator("#player-bar .control-lyrics-full").click();
    await expect(signedInPage).toHaveURL(url => url.pathname === "/lyrics");
    await expect(signedInPage.locator(".lyrics-pane")).toBeVisible();
});

test("the now-playing sheet opens the full-screen lyrics pane", async ({ signedInPage }) => {
    await signedInPage.setViewportSize({ width: 1280, height: 800 });
    await stubLyrics(signedInPage);
    await openRoute(signedInPage, "/");

    await signedInPage.locator("#player-bar .control-lyrics").click();
    const sheet = signedInPage.locator(".now-playing-panel");
    await expect(sheet).toBeVisible();
    await sheet.locator(".np-fullscreen-link").click();
    await expect(signedInPage).toHaveURL(url => url.pathname === "/lyrics");
    await expect(signedInPage.locator(".lyrics-pane")).toBeVisible();
});

test("the pane highlights the active line and carries the playback bar", async ({ signedInPage }) => {
    await signedInPage.setViewportSize({ width: 1280, height: 800 });
    await stubLyrics(signedInPage);
    await openPane(signedInPage);

    const pane = signedInPage.locator(".lyrics-pane");
    await expect(pane).toBeVisible();
    await expect(pane.locator(".lyrics-pane-nowplaying")).toHaveText("NOW PLAYING");
    await expect(pane.locator(".lyrics-pane-tab")).toHaveCount(3);
    await expect(pane.locator(".lyrics-pane-tab.active")).toHaveText("Lyrics");

    await expect(pane.locator(".lyrics-pane-line")).toHaveCount(4);
    // The restored snapshot sits at 0:12, so the 0:08 line is current.
    await expect(pane.locator(".lyrics-pane-line.active")).toHaveText("Second line");

    await expect(pane.locator(".lyrics-pane-title")).toHaveText("E2E Track");
    await expect(pane.locator('.lyrics-pane-btn[aria-label="Play"]')).toBeVisible();
    await expect(pane.locator('.lyrics-pane-btn[aria-label="Previous"]')).toBeVisible();
    await expect(pane.locator('.lyrics-pane-btn[aria-label="Next"]')).toBeVisible();
    await expect(pane.locator(".lyrics-pane-scrubber")).toBeVisible();
});

test("phone now-playing sheet keeps its controls and one-row tabs at 320px", async ({ signedInPage }) => {
    await signedInPage.setViewportSize({ width: 320, height: 568 });
    await stubLyrics(signedInPage);
    await openRoute(signedInPage, "/");
    await signedInPage.locator(".mini-open").click();

    const sheet = signedInPage.locator(".now-playing-panel");
    await expect(sheet).toBeVisible();
    await expect(sheet.locator(".np-sheet-title")).toBeVisible();
    await expect(sheet.locator(".lyrics-line")).toHaveCount(4);
    await signedInPage.waitForTimeout(300);

    const state = await sheet.evaluate(el => ({
        scrollTop: el.scrollTop,
        tabTops: Array.from(el.querySelectorAll(".sheet-tab"))
            .map(tab => Math.round(tab.getBoundingClientRect().top)),
    }));
    expect(state.scrollTop).toBe(0);
    expect(Math.max(...state.tabTops) - Math.min(...state.tabTops)).toBeLessThanOrEqual(1);

    const panelBox = await sheet.boundingBox();
    const titleBox = await sheet.locator(".np-sheet-title").boundingBox();
    expect(titleBox!.y).toBeGreaterThanOrEqual(panelBox!.y);
});

for (const width of [800, 1024, 1280]) {
    test(`lyrics pane screenshot at ${width}px`, async ({ signedInPage }, testInfo) => {
        await signedInPage.setViewportSize({ width, height: 800 });
        await stubLyrics(signedInPage);
        await openPane(signedInPage);

        const box = await signedInPage.locator(".lyrics-pane").boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeLessThanOrEqual(0);
        expect(box!.y).toBeLessThanOrEqual(0);
        expect(box!.x + box!.width).toBeGreaterThanOrEqual(width - 1);
        expect(box!.y + box!.height).toBeGreaterThanOrEqual(800 - 1);
        expect(await signedInPage.evaluate(() => document.documentElement.scrollWidth))
            .toBeLessThanOrEqual(width + 1);

        await signedInPage.screenshot({
            path: testInfo.outputPath(`lyrics-pane-${width}.png`),
        });
    });
}
