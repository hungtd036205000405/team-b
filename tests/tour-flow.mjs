import assert from "node:assert/strict";
import { createServer } from "../server.js";
import { restaurants } from "../data/restaurants.js";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");

const state = { restaurants: structuredClone(restaurants), groups: [] };
const server = createServer(state, { persist: false, enforceAuth: true });
await new Promise(resolve => server.listen(0, resolve));
const base = "http://127.0.0.1:" + server.address().port;
const sections = {
  explore: [".class-pick", "#list .card .card-verdict", "#detail .menu-item"],
  group: ["#create-group-form button[type=submit]", "[data-vote]:not([data-unvote])", "#confirm-group"]
};
const guide = '#guide-modal:popover-open[aria-busy="false"]';

async function verifyHelpButton(page, section) {
  const own = page.locator("#help-" + section + "-btn");
  await own.waitFor();
  assert.equal(await page.locator("#help-" + (section === "group" ? "explore" : "group") + "-btn").isVisible(), false);
  const geometry = await own.evaluate(button => {
    const bounds = button.getBoundingClientRect();
    const body = document.body.getBoundingClientRect();
    const nav = document.querySelector(".bottom-nav");
    const bottom = nav.getClientRects().length ? nav.getBoundingClientRect().top : Math.min(innerHeight, body.bottom);
    return { rightGap: Math.min(innerWidth, body.right) - bounds.right, bottomGap: bottom - bounds.bottom };
  });
  assert.ok(geometry.rightGap >= 0 && geometry.rightGap < 70, "Question mark is at the tab's right edge");
  assert.ok(geometry.bottomGap >= 0 && geometry.bottomGap < 80, "Question mark is above the bottom edge or navigation");
}

async function runTour(page, section, viewport) {
  const targets = sections[section];
  await page.locator(guide).waitFor();
  assert.equal(await page.locator("#guide-prev-btn").isDisabled(), true);
  for (let i = 0; i < targets.length; i++) {
    await page.waitForFunction(({ i, count }) => document.querySelector("#tour-progress").textContent === `Bước ${i + 1}/${count}` && document.querySelector("#guide-modal").getAttribute("aria-busy") === "false", { i, count: targets.length });
    await verifyHelpButton(page, section);
    const geometry = await page.evaluate(selector => {
      const target = [...document.querySelectorAll(selector)].find(el => el.getClientRects().length && el.getBoundingClientRect().width);
      const frame = document.querySelector(".tour-frame");
      const panel = document.querySelector(".tour-panel");
      if (!target || frame.hidden) return null;
      const t = target.getBoundingClientRect(), f = frame.getBoundingClientRect(), p = panel.getBoundingClientRect();
      return { t: { left:t.left, right:t.right, top:t.top, bottom:t.bottom }, f: { left:f.left, right:f.right, top:f.top, bottom:f.bottom }, p:{ left:p.left,right:p.right,top:p.top,bottom:p.bottom }, red: getComputedStyle(frame).borderTopColor, vw: innerWidth, vh: innerHeight };
    }, targets[i]);
    assert.ok(geometry, `Missing frame at ${section} step ${i + 1} on ${viewport.width}`);
    const { t, f, p, red, vw, vh } = geometry;
    assert.equal(red, "rgb(220, 38, 38)");
    assert.ok((await page.locator("#tour-location").textContent()).startsWith(section === "explore" ? "Tìm quán ›" : "Nhóm ăn ›"), "Location belongs to the selected tab");
    if (Math.max(p.top - f.bottom, f.top - p.bottom) >= 12) {
      assert.equal(await page.locator(".tour-pointer").isVisible(), true, "An arrow points to the control");
    }
    assert.ok(f.left <= Math.max(t.left, 4) + 1 && f.right >= Math.min(t.right, vw - 4) - 1, `Horizontal frame mismatch at ${i + 1}`);
    assert.ok(f.top <= Math.max(t.top, 4) + 1 && f.bottom >= Math.min(t.bottom, vh - 4) - 1, `Vertical frame mismatch at ${i + 1}`);
    assert.ok(p.left >= 0 && p.right <= vw + 1 && p.top >= 0 && p.bottom <= vh + 1, `Panel off screen at ${i + 1}`);
    const overlap = Math.max(0, Math.min(t.right, p.right) - Math.max(t.left, p.left)) * Math.max(0, Math.min(t.bottom, p.bottom) - Math.max(t.top, p.top));
    assert.equal(overlap, 0, `Panel covers highlighted control at step ${i + 1} on ${viewport.width}`);
    if (i === 2) {
      await page.locator("#guide-prev-btn").click();
      await page.waitForFunction(() => document.querySelector("#tour-progress").textContent === "Bước 2/3" && document.querySelector("#guide-modal").getAttribute("aria-busy") === "false");
      await page.locator("#guide-next-btn").click();
      await page.waitForFunction(() => document.querySelector("#tour-progress").textContent === "Bước 3/3" && document.querySelector("#guide-modal").getAttribute("aria-busy") === "false");
    }
    if (i === targets.length - 1) await page.locator("#guide-done-btn").click();
    else {
      await page.locator("#guide-next-btn").click();
      if (i === 0) {
        if (section === "group") await page.locator("#tour-travel-label").filter({ hasText: "Tạo phòng minh họa" }).waitFor({ state: "visible" });
        await page.waitForFunction(() => document.querySelector(".tour-halo").getAnimations().some(animation => animation.playState === "running"));
        assert.equal(await page.locator("#guide-modal:popover-open").count(), 1, "Overlay remains visible between steps");
        assert.ok(await page.evaluate(() => window.tourScrollCalls.includes("smooth")), "Guide scrolls smoothly to the next control");
      }
      if (i === 1 && section === "explore") {
        await page.locator("#tour-travel-label").filter({ hasText: "Mở chi tiết quán" }).waitFor({ state: "visible" });
      }
    }
  }
  await page.locator("#guide-modal:popover-open").waitFor({ state: "hidden" });
  await verifyHelpButton(page, section);
}
let browser;
try {
  browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) });
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, isMobile: viewport.width < 600, hasTouch: viewport.width < 600 });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => {
      window.tourScrollCalls = [];
      const original = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = function(options) {
        window.tourScrollCalls.push(options?.behavior);
        return original.call(this, options);
      };
    });
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await page.locator("#view-landing").waitFor();
    assert.equal(await page.locator("html").evaluate(el => el.hasAttribute("data-christmas")), true, "Christmas accents enabled by default");
    assert.equal(await page.locator(".christmas-snow").isVisible(), true);
    const flake = page.locator(".snow-flake").first();
    const firstY = await flake.evaluate(el => el.getBoundingClientRect().top);
    await page.waitForFunction(y => Math.abs(document.querySelector(".snow-flake").getBoundingClientRect().top - y) > 3, firstY);
    assert.equal(await page.locator(".christmas-snow").evaluate(el => getComputedStyle(el).pointerEvents), "none");
    assert.equal(await page.locator("#guide-modal:popover-open").count(), 0, "No tour on the login landing page");
    assert.equal(await page.locator(".tab-help-btn:visible").count(), 0);
    await page.locator("#landing-cta-explore").click();
    await runTour(page, "explore", viewport);
    assert.equal(await page.evaluate(() => localStorage.getItem("team-b-tour-explore-seen")), "1");
    assert.equal(await page.evaluate(() => localStorage.getItem("team-b-tour-group-seen")), null);
    await page.locator("#help-explore-btn").click();
    await page.locator(guide).waitFor();
    await page.keyboard.press("Escape");
    await page.locator("#guide-modal:popover-open").waitFor({ state: "hidden" });

    const username = "tour_" + viewport.width;
    const registration = await context.request.post(base + "/api/auth/register", {
      data: { username, email: username + "@example.com", password: "tour-test-password" }
    });
    assert.equal(registration.status(), 201);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("#view-explore").waitFor();
    assert.equal(await page.locator("#guide-modal:popover-open").count(), 0, "Explore guide does not repeat");
    const suffix = viewport.width < 600 ? "mobile" : "desktop";
    await page.locator("#nav-group-" + suffix).click();
    await runTour(page, "group", viewport);
    assert.equal(state.groups.length, 0, "The tour must never create a group");
    assert.equal(await page.evaluate(() => localStorage.getItem("team-b-tour-group-seen")), "1");
    await page.locator("#help-group-btn").click();
    await page.locator(guide).waitFor();
    assert.match(await page.locator("#tour-location").textContent(), /^Nhóm ăn/);
    await page.locator("#close-guide").click();
    await page.locator("#nav-explore-" + suffix).click();
    await verifyHelpButton(page, "explore");
    assert.equal(await page.locator("#guide-modal:popover-open").count(), 0);
    await page.locator("#search-input").fill("khong-co-quan-nay");
    const account = viewport.width < 600 ? "#nav-account-mobile" : "#auth-btn";
    await page.locator(account).click();
    assert.equal(await page.locator(".tab-help-btn:visible").count(), 0);
    for (const section of ["explore", "group"]) {
      await page.locator("#acc-guide-" + section).click();
      await page.locator(guide).waitFor();
      assert.match(await page.locator("#tour-location").textContent(), section === "explore" ? /^Tìm quán/ : /^Nhóm ăn/);
      await page.keyboard.press("Escape");
      await page.locator("#acc-guide-" + section).waitFor();
      assert.equal(await page.locator("#guide-modal:popover-open").count(), 0);
    }
    assert.equal(await page.locator("#search-input").inputValue(), "khong-co-quan-nay");
    await page.locator("#setting-christmas").click();
    assert.equal(await page.locator("#setting-christmas").getAttribute("aria-checked"), "false");
    assert.equal(await page.locator(".christmas-snow").isVisible(), false);
    assert.equal(await page.locator("html").evaluate(el => el.hasAttribute("data-christmas")), false);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("#view-explore").waitFor();
    assert.equal(await page.locator("html").evaluate(el => el.hasAttribute("data-christmas")), false, "Christmas preference survives reload");
    await page.locator(account).click();
    await page.locator("#setting-theme").selectOption("dark");
    await page.locator("#setting-christmas").click();
    assert.equal(await page.locator("html").getAttribute("data-theme"), "dark", "Christmas decoration preserves dark mode");
    assert.equal(await page.locator("#setting-christmas").getAttribute("aria-checked"), "true");
    assert.equal(await page.locator(".christmas-snow").isVisible(), true);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`Separate explore/group guides: each 3 steps, first-entry, individual replay, floating help, transitions and settings passed at ${viewport.width}px`);
  }
  const reducedContext = await browser.newContext({ reducedMotion: "reduce" });
  const reducedPage = await reducedContext.newPage();
  await reducedPage.goto(base, { waitUntil: "domcontentloaded" });
  await reducedPage.locator("#landing-cta-explore").waitFor();
  assert.equal(await reducedPage.locator(".snow-flake").first().evaluate(el => getComputedStyle(el).animationName), "none", "Snow respects reduced motion");
  await reducedPage.locator("#landing-cta-explore").click();
  await reducedPage.locator(guide).waitFor();
  await reducedPage.locator("#guide-next-btn").click();
  await reducedPage.waitForFunction(() => document.querySelector("#tour-progress").textContent === "Bước 2/3");
  assert.equal(await reducedPage.locator(".tour-frame").evaluate(frame => frame.getAnimations().length), 0);
  assert.equal(await reducedPage.locator(".tour-panel").evaluate(panel => panel.getAnimations().length), 0);
  assert.equal(await reducedPage.locator(".tour-halo").evaluate(halo => halo.getAnimations().length), 0);
  await reducedPage.keyboard.press("Escape");
  await reducedPage.locator("#guide-modal:popover-open").waitFor({ state: "hidden" });
  await reducedContext.close();
  console.log("Guide: reduced motion preference passed");
} finally {
  await browser?.close();
  server.close();
}
