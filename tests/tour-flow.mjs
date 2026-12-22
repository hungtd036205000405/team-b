import assert from "node:assert/strict";
import { createServer } from "../server.js";
import { restaurants } from "../data/restaurants.js";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");

const state = { restaurants: structuredClone(restaurants), groups: [] };
const server = createServer(state, { persist: false, enforceAuth: true });
await new Promise(resolve => server.listen(0, resolve));
const base = "http://127.0.0.1:" + server.address().port;
const targets = [
  "#landing-tab-register", "#landing-cta-explore", ".class-pick", ".countdown-chip",
  "#open-filters", "#price", "#list .card .card-verdict", "#list [data-detail]",
  "#detail .menu-item", "#detail-review-count", "#list [data-status]",
  "#nav-group-desktop, #nav-group-mobile", "#create-group-form button[type=submit]",
  "#join-code-form button", "#copy-invite", "#share-preferences", "#deadline-input",
  "[data-vote]:not([data-unvote])", ".vote-kpi-grid", "#confirm-group", "#acc-guide-btn"
];
let browser;
try {
  browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) });
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, isMobile: viewport.width < 600, hasTouch: viewport.width < 600 });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await page.locator("#guide-modal:popover-open").waitFor();
    assert.equal(await page.locator("#guide-prev-btn").isDisabled(), true);
    for (let i = 0; i < targets.length; i++) {
      await page.waitForFunction(({ i, count }) => document.querySelector("#tour-progress").textContent === `Bước ${i + 1}/${count}`, { i, count: targets.length });
      const geometry = await page.evaluate(selector => {
        const target = [...document.querySelectorAll(selector)].find(el => el.getClientRects().length && el.getBoundingClientRect().width);
        const frame = document.querySelector(".tour-frame");
        const panel = document.querySelector(".tour-panel");
        if (!target || frame.hidden) return null;
        const t = target.getBoundingClientRect(), f = frame.getBoundingClientRect(), p = panel.getBoundingClientRect();
        return { t: { left:t.left, right:t.right, top:t.top, bottom:t.bottom }, f: { left:f.left, right:f.right, top:f.top, bottom:f.bottom }, p:{ left:p.left,right:p.right,top:p.top,bottom:p.bottom }, red: getComputedStyle(frame).borderTopColor, vw: innerWidth, vh: innerHeight };
      }, targets[i]);
      assert.ok(geometry, `Missing frame at step ${i + 1} on ${viewport.width}`);
      const { t, f, p, red, vw, vh } = geometry;
      assert.equal(red, "rgb(220, 38, 38)");
      assert.ok(f.left <= Math.max(t.left, 4) + 1 && f.right >= Math.min(t.right, vw - 4) - 1, `Horizontal frame mismatch at ${i + 1}`);
      assert.ok(f.top <= Math.max(t.top, 4) + 1 && f.bottom >= Math.min(t.bottom, vh - 4) - 1, `Vertical frame mismatch at ${i + 1}`);
      assert.ok(p.left >= 0 && p.right <= vw + 1 && p.top >= 0 && p.bottom <= vh + 1, `Panel off screen at ${i + 1}`);
      const overlap = Math.max(0, Math.min(t.right, p.right) - Math.max(t.left, p.left)) * Math.max(0, Math.min(t.bottom, p.bottom) - Math.max(t.top, p.top));
      assert.equal(overlap, 0, `Panel covers highlighted control at step ${i + 1} on ${viewport.width}`);
      if (i === 5) {
        await page.locator("#guide-prev-btn").click();
        await page.waitForFunction(() => document.querySelector("#tour-progress").textContent.startsWith("Bước 5/"));
        await page.locator("#guide-next-btn").click();
        await page.waitForFunction(() => document.querySelector("#tour-progress").textContent.startsWith("Bước 6/"));
      }
      if (i === targets.length - 1) await page.locator("#guide-done-btn").click();
      else await page.locator("#guide-next-btn").click();
    }
    assert.equal(state.groups.length, 0, "The tour must never create a group");
    await page.locator("#view-landing").waitFor();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("#view-landing").waitFor();
    assert.equal(await page.locator("#guide-modal:popover-open").count(), 0, "Guide should not repeat automatically");
    await page.locator("#landing-cta-explore").click();
    await page.locator("#search-input").fill("khong-co-quan-nay");
    const account = viewport.width < 600 ? "#nav-account-mobile" : "#nav-account-desktop";
    await page.locator(account).click();
    await page.locator("#acc-guide-btn").click();
    await page.locator("#guide-modal:popover-open").waitFor();
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#search-input").inputValue(), "khong-co-quan-nay");
    await page.locator("#acc-guide-btn").waitFor();
    assert.equal(await page.locator("#guide-modal:popover-open").count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`Guide: all ${targets.length} steps, red highlights, navigation, completion, persistence and replay passed at ${viewport.width}px`);
  }
} finally {
  await browser?.close();
  server.close();
}
