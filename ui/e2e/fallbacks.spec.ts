/** Artwork and avatar failures must render a designed fallback, not a broken
 *  image icon. The suite blocks avatars.rotur.dev and returns 404 for cover
 *  routes, so both fallbacks are exercised without touching the network.
 */
import { expect } from "@playwright/test";
import { openRoute, test } from "./fixtures";

test("broken cover art falls back to a tonal placeholder", async ({ signedInPage }) => {
    await signedInPage.unroute("**/api/albums*");
    await signedInPage.route("**/api/albums*", route => route.fulfill({
        status: 200,
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify({
            total: 1,
            albums: [{
                album: "Broken Cover With An Extremely Long Album Name",
                artist: "The Velvet Underground Collective",
                n: 1,
                cover_id: 7,
            }],
        }),
    }));
    await openRoute(signedInPage, "/");

    const card = signedInPage.locator(".album-grid .library-card").first();
    await expect(card).toBeVisible();
    const overflow = await card.evaluate(el => ({
        card: el.scrollWidth - el.clientWidth,
        link: el.querySelector(".library-link")!.getBoundingClientRect().width - el.clientWidth,
        title: el.querySelector(".card-title")!.getBoundingClientRect().width - el.clientWidth,
    }));
    expect(overflow.card).toBeLessThanOrEqual(1);
    expect(overflow.link).toBeLessThanOrEqual(1);
    expect(overflow.title).toBeLessThanOrEqual(1);
    const placeholder = card.locator(".cover-placeholder[data-blob]");
    await expect(placeholder).toBeVisible();
    await expect(placeholder.locator(".cover-blob path")).toBeVisible();
    await expect(card.locator("img.cover-art")).toHaveCount(0);
});

test("profile avatar falls back to initials when the avatar host is down", async ({ signedInPage }) => {
    await openRoute(signedInPage, "/u/e2e-user");

    const fallback = signedInPage.locator("main .pfp-fallback").first();
    await expect(fallback).toBeVisible();
    await expect(fallback).toHaveText("E");
    await expect(fallback).toHaveAttribute("aria-label", "e2e-user avatar");
    await expect(signedInPage.locator("main img.pfp")).toHaveCount(0);
});
