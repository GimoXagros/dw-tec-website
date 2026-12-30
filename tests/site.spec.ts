import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const routes = [
  "/",
  "/company/",
  "/company/history/",
  "/company/capabilities/",
  "/business/",
  "/business/electrical/",
  "/business/mechanical/",
  "/business/scaffolding/",
  "/business/fire-protection/",
  "/business/manufacturing/",
  "/portfolio/",
  "/contact/",
  "/privacy/",
  "/en/",
  "/en/company/",
  "/en/company/history/",
  "/en/company/capabilities/",
  "/en/business/",
  "/en/business/electrical/",
  "/en/business/mechanical/",
  "/en/business/scaffolding/",
  "/en/business/fire-protection/",
  "/en/business/manufacturing/",
  "/en/portfolio/",
  "/en/contact/",
  "/en/privacy/",
  "/404.html",
];
test("CSP blocks injected inline scripts and external connections", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const violations: string[] = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      violations.push(event.effectiveDirective);
    });
    const script = document.createElement("script");
    script.textContent = "document.documentElement.dataset.cspProbe = 'executed'";
    document.body.append(script);
    const connectionBlocked = await fetch("https://example.invalid/csp-probe")
      .then(() => false)
      .catch(() => true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    script.remove();
    return { executed: document.documentElement.dataset.cspProbe, connectionBlocked, violations };
  });
  expect(result.executed).toBeUndefined();
  expect(result.connectionBlocked).toBe(true);
  expect(result.violations).toContain("script-src-elem");
  expect(result.violations).toContain("connect-src");
});
for (const width of [360, 390, 768, 1024, 1440, 1920]) {
  test(`all pages, links and accessibility at ${width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 1000 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    for (const route of routes) {
      const response = await page.goto(route);
      expect(response?.status()).toBe(200);
      const language = route.startsWith("/en/") ? "en" : "ko";
      await expect(page.locator("html")).toHaveAttribute("lang", language);
      await expect(page.locator("h1")).toHaveCount(1);
      await page.evaluate(() => document.fonts.ready);
      await page.locator(".organization-logo-track").evaluateAll((tracks) => {
        for (const track of tracks) (track as HTMLElement).style.animationPlayState = "paused";
      });
      for (const image of await page.locator("img").all()) {
        await image.scrollIntoViewIfNeeded();
        await expect(image).toHaveJSProperty("complete", true);
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      const images = await page.locator("img").evaluateAll((images) =>
        images.map((img) => ({
          alt: img.getAttribute("alt"),
          width: img.getAttribute("width"),
          height: img.getAttribute("height"),
          loaded: img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0,
          hiddenClone: img.closest('[aria-hidden="true"]') !== null,
        })),
      );
      for (const img of images) {
        if (!img.hiddenClone) expect(img.alt).toBeTruthy();
        expect(img.width).toBeTruthy();
        expect(img.height).toBeTruthy();
        expect(img.loaded).toBe(true);
      }
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        `https://dw-tec.co.kr${route}`,
      );
      if (route !== "/404.html") {
        const koRoute = route.startsWith("/en/") ? route.replace(/^\/en/, "") : route;
        const enRoute = route.startsWith("/en/") ? route : route === "/" ? "/en/" : `/en${route}`;
        await expect(page.locator('link[rel="alternate"][hreflang="ko"]')).toHaveAttribute(
          "href",
          `https://dw-tec.co.kr${koRoute}`,
        );
        await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
          "href",
          `https://dw-tec.co.kr${enRoute}`,
        );
        await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute(
          "href",
          `https://dw-tec.co.kr${koRoute}`,
        );
      }
      await expect(page.locator('footer a[href="tel:054-783-9170"]')).toBeVisible();
      await expect(page.locator('footer a[href="mailto:dwtec@dw-tec.co.kr"]')).toBeVisible();
      await expect(page.locator("footer")).toContainText(
        `${language === "ko" ? "팩스" : "FAX"} 054-783-9171`,
      );
      for (const element of await page.locator("[data-reveal]").all()) {
        await element.scrollIntoViewIfNeeded();
        await expect(element).toHaveCSS("opacity", "1");
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForFunction(() =>
        document.getAnimations().every((animation) => animation.playState !== "running"),
      );
      const a11y = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(a11y.violations, `${route} accessibility`).toEqual([]);
    }
    expect(errors.filter((error) => !error.includes("404"))).toEqual([]);
  });
}

test.describe("touch layouts", () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 568 } });

  test("mobile menu keeps its layout on focus and after rotation", async ({ page }) => {
    await page.goto("/");
    await page.locator(".menu-button").tap();
    const links = page.locator("#sub-business a");
    const positions = () =>
      links.evaluateAll((items: HTMLAnchorElement[]) =>
        items.map((a) => [a.offsetLeft, a.offsetTop]),
      );
    const initial = await positions();
    await links.nth(1).focus();
    expect(await positions()).toEqual(initial);
    await page.setViewportSize({ width: 844, height: 390 });
    await links.last().tap();
    await expect(page).toHaveURL("/business/manufacturing/");
  });

  test("home actions fit on small portrait and landscape screens", async ({ page }) => {
    for (const route of ["/", "/en/"]) {
      await page.goto(route);
      await page.evaluate(() => document.fonts.ready);
      for (const [width, height] of [
        [320, 568],
        [844, 390],
      ]) {
        await page.setViewportSize({ width, height });
        await expect(page.locator(".hero-actions")).toBeInViewport({ ratio: 1 });
      }
    }
  });
});

test("company facts and service panels work without client scripts", async ({ browser }) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 375, height: 812 },
  });
  const page = await context.newPage();
  for (const base of ["/", "/en/"]) {
    await page.goto(base + "company/");
    await expect(page.locator(".profile-metrics dd")).toHaveText(["2022", "5", "3", "210㎡"]);
    await expect(page.locator(".company-principles article")).toHaveCount(4);
    await page.goto(base + "business/");
    const services = page.locator(".service-box");
    await expect(services).toHaveCount(5);
    for (const [i, slug] of [
      "electrical",
      "mechanical",
      "scaffolding",
      "fire-protection",
      "manufacturing",
    ].entries()) {
      const box = services.nth(i);
      const trigger = box.locator("summary");
      await trigger.press("Enter");
      await expect(box.locator(".drawing")).toBeVisible();
      await expect(box.locator(".service-links a").first()).toHaveAttribute(
        "href",
        base + "business/" + slug + "/",
      );
      await expect(box.locator(".service-links a").last()).toHaveAttribute(
        "href",
        base + (i === 3 ? "contact/" : "portfolio/#records-" + slug),
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        375,
      );
      await trigger.press("Space");
      await expect(box.locator(".service-content")).toBeHidden();
    }
  }
  await context.close();
});

test("mobile menu keyboard, close and navigation", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  const toggle = page.locator(".menu-button");
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(
    page
      .getByRole("navigation", { name: "주 메뉴" })
      .getByRole("link", { name: "회사소개", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await page
    .getByRole("navigation", { name: "주 메뉴" })
    .getByRole("link", { name: "사업영역", exact: true })
    .click();
  await expect(page).toHaveURL(/\/business\/$/);
  await expect(page.getByRole("button", { name: "메뉴 열기" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await page.goto("/business/electrical/");
  await page.locator(".menu-button").click();
  await page.locator(".mobile-language a[href='/en/business/electrical/']").click();
  await expect(page).toHaveURL(/\/en\/business\/electrical\/$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("navigation traps focus, locks scroll and supports desktop dropdowns", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.locator(".menu-button");
  await toggle.click();
  await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  await toggle.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator(".mobile-contact a").last()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
  await expect(page.locator("main")).not.toHaveAttribute("inert", "");
  await page.setViewportSize({ width: 1440, height: 1000 });
  const companyLink = page.locator(".nav-item-top a[href='/company/']");
  await companyLink.focus();
  await expect(page.locator("#sub-company")).toBeVisible();
  await page.locator("#sub-company a[href='/company/history/']").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/company\/history\/$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/company\/history\/$/);
});

test("scroll state, reveal final state and repeat initialization", async ({ page }) => {
  await page.goto("/");
  await page.waitForTimeout(4700);
  await expect(page.locator("[data-reveal]").last()).toHaveClass(/reveal-pending/);
  await expect(page.locator("[data-reveal]").last()).toHaveCSS("opacity", "0");
  await expect(page.locator(".site-header")).not.toHaveClass(/is-scrolled/);
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect(page.locator(".site-header")).toHaveClass(/is-scrolled/);
  for (const element of await page.locator("[data-reveal]").all()) {
    await element.scrollIntoViewIfNeeded();
    await expect(element).toHaveCSS("opacity", "1");
    await expect(element).toHaveClass(/is-visible/);
  }
  await page.evaluate(() => {
    document.dispatchEvent(new Event("astro:page-load"));
    document.dispatchEvent(new Event("astro:page-load"));
  });
  await expect(page.locator(".header-sentinel")).toHaveCount(1);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.locator(".menu-button").click();
  await expect(page.locator(".menu-button")).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
});

test("reduced motion preserves content without transforms", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const el of await page.locator("[data-reveal]").all()) {
    await expect(el).toHaveCSS("opacity", "1");
    await expect(el).toHaveCSS("transform", "none");
  }
  await expect(page.locator(".corporate-hero-image")).toHaveCSS("animation-name", "none");
  await expect(page.locator(".organization-logo-track")).toHaveCSS("animation-name", "none");
  await expect(page.locator(".logo-control")).toBeHidden();
  await expect(page.locator(".organization-logo-list.is-clone")).toHaveCSS("display", "none");
  await expect(page.locator(".hero-caption")).toHaveCount(0);
  await expect(page.locator(".corporate-hero-image")).toHaveAttribute("alt", /산업 플랜트/);
});

test("all routes readable without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 360, height: 800 },
  });
  const page = await context.newPage();
  for (const route of routes) {
    await page.goto(route);
    await expect(page.locator("h1")).toBeVisible();
    const businessHref = route.startsWith("/en/") ? "/en/business/" : "/business/";
    await expect(page.locator(`.nav-item-top a[href='${businessHref}']`)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    for (const el of await page.locator("[data-reveal]").all())
      await expect(el).toHaveCSS("opacity", "1");
  }
  await page.locator(".nav-item-top a[href='/business/']").click();
  await expect(page).toHaveURL(/\/business\/$/);
  await context.close();
});

test("privacy and 404 are motion-free; observer failure keeps content available", async ({
  page,
}) => {
  for (const route of ["/privacy/", "/404.html"]) {
    await page.goto(route);
    await expect(page.locator("main [data-reveal]")).toHaveCount(0);
    await expect(page.locator("main h1")).toHaveCSS("animation-name", "none");
  }
  await page.addInitScript(() => {
    Object.defineProperty(window, "IntersectionObserver", { value: undefined, configurable: true });
  });
  await page.goto("/");
  for (const el of await page.locator("[data-reveal]").all())
    await expect(el).toHaveCSS("opacity", "1");
  await page.addInitScript(() => {
    class SilentObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    Object.defineProperty(window, "IntersectionObserver", {
      value: SilentObserver,
      configurable: true,
    });
  });
  await page.goto("/");
  await page.waitForTimeout(5000);
  for (const el of await page.locator("[data-reveal]").all())
    await expect(el).toHaveCSS("opacity", "1");
});

test("unknown page and sitemap", async ({ page, request }) => {
  expect((await page.goto("/does-not-exist/"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("404");
  const sitemap = await request.get("/sitemap-0.xml");
  expect(sitemap.ok()).toBe(true);
  expect(await sitemap.text()).toContain("https://dw-tec.co.kr/business/fire-protection/");
  expect(await sitemap.text()).toContain("https://dw-tec.co.kr/en/business/fire-protection/");
  expect(await sitemap.text()).toContain("https://dw-tec.co.kr/business/manufacturing/");
  expect(await sitemap.text()).toContain("https://dw-tec.co.kr/en/business/manufacturing/");
  expect(await (await request.get("/robots.txt")).text()).toContain(
    "https://dw-tec.co.kr/sitemap-index.xml",
  );
});

test("language switch preserves the route and partner section is complete", async ({ page }) => {
  await page.goto("/business/electrical/");
  const languageToggle = page.locator(".language-switch .submenu-toggle");
  await languageToggle.focus();
  await page.keyboard.press("Enter");
  await expect(languageToggle).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(languageToggle).toBeFocused();
  await expect(languageToggle).toHaveAttribute("aria-expanded", "false");
  await languageToggle.click();
  await page.locator("#lang-switch-menu a[href='/en/business/electrical/']").click();
  await expect(page).toHaveURL(/\/en\/business\/electrical\/$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.locator(".language-switch .submenu-toggle").click();
  await page.locator("body").click({ position: { x: 20, y: 200 } });
  await expect(page.locator(".language-switch .submenu-toggle")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await page.goto("/en/company/history/");
  await page.locator(".language-switch .submenu-toggle").click();
  await page.locator("#lang-switch-menu a[href='/company/history/']").click();
  await expect(page).toHaveURL(/\/company\/history\/$/);
  await page.goto("/en/contact/");
  await expect(page.locator("#lang-switch-menu a[href='/contact/']")).toHaveCount(1);
  await page.goto("/en/");
  const partners = page.locator(".partners-section");
  const organizationList = partners.locator(".organization-logo-list:not(.is-clone)");
  const organizationLinks = organizationList.locator(".organization-logo-link");
  await expect(organizationLinks).toHaveCount(14);
  await expect
    .poll(() =>
      partners
        .locator("img")
        .evaluateAll(
          (images) =>
            images.filter(
              (image) =>
                !(image instanceof HTMLImageElement) || !image.complete || !image.naturalWidth,
            ).length,
        ),
    )
    .toBe(0);
  await expect(partners.locator(".organization-logo-track")).toHaveCSS(
    "animation-name",
    "organization-logo-flow",
  );
  const logoTrack = partners.locator(".organization-logo-track");
  const xPosition = () =>
    logoTrack.evaluate((element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).m41);
  const startX = await xPosition();
  await page.waitForTimeout(250);
  expect(await xPosition()).toBeLessThan(startX);
  await partners.locator(".organization-logo-marquee").hover();
  await expect(partners.locator(".organization-logo-track")).toHaveCSS(
    "animation-play-state",
    "paused",
  );
  await expect(partners.locator(".organization-logo-list.is-clone")).toHaveAttribute(
    "aria-hidden",
    "true",
  );
  await expect(partners.locator(".organization-logo-list.is-clone a").first()).toHaveAttribute(
    "tabindex",
    "-1",
  );
  const internationalElectric = organizationList.locator(
    '.organization-logo-link[data-organization="international-electric"]',
  );
  await expect(internationalElectric).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(internationalElectric.locator("img")).toHaveAttribute(
    "src",
    "/images/partners/international-electric-black.png",
  );
  await expect(internationalElectric.locator("img")).toHaveCSS("filter", "none");
  for (const [name, website] of [
    ["Korea Hydro & Nuclear Power", "https://www.khnp.co.kr/main/index.do"],
    ["KEPCO KPS", "https://www.kps.co.kr/web/index.do"],
    ["Soosan ENS", "https://www.soosanens.co.kr/"],
    ["Soosan Industries", "https://www.soosanind.co.kr/main/index.html"],
    ["Geumhwa PSC", "https://www.geumhwa.co.kr/main"],
    ["Gyeongsangbuk-do Office of Education", "https://www.gbe.kr/main/main.do"],
    ["Hyundai Engineering & Construction", "https://www.hdec.kr/"],
    ["Optimal Energy Service", "http://www.oes.kr/"],
    ["E2S", "https://e2s.co.kr/"],
    ["International Electric", "https://www.ieckr.com/"],
    ["BK Vision", "http://www.bkvision.co.kr/"],
    ["Moojin Machinery", "https://newmoojin.co.kr/"],
    ["Realgain", "http://www.realgain.co.kr/kor/main/"],
    ["Woojin NTEC", "https://woojinntec.com/"],
  ]) {
    const link = organizationList.locator(`a[href="${website}"]`);
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute("href", website);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link.locator("img")).toHaveAttribute("alt", name);
  }
  await expect(page.locator('link[rel="alternate"][hreflang="ko"]')).toHaveAttribute(
    "href",
    "https://dw-tec.co.kr/",
  );
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
    "href",
    "https://dw-tec.co.kr/en/",
  );
});

test("manufacturing scope, factory facts and home field list are complete", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".performance-lines > a")).toHaveCount(5);
  await expect(
    page.locator('.performance-lines a[href="/portfolio/#records-fire-protection"]'),
  ).toContainText("전문소방시설공사");
  await expect(
    page.locator('.performance-lines a[href="/portfolio/#records-manufacturing"]'),
  ).toContainText("제조 및 납품");
  await expect(page.locator(".intro-photo img")).toHaveAttribute(
    "src",
    "/images/company-exterior.webp",
  );
  await page.goto("/business/manufacturing/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("제조 및 납품");
  await expect(page.locator("main")).toContainText("공장등록일 2023.12.21");
  await expect(page.locator("main")).toContainText("공장 부지 1,985㎡");
  await expect(page.locator("main")).toContainText("제조시설 210㎡");
  await expect(page.locator("main")).toContainText(
    "공장 기반의 제작·조달·검사·납품 흐름을 일관되게 관리합니다.",
  );
  await expect(page.locator(".evidence-capability-section")).toHaveCount(0);
  await expect(page.locator("main")).toContainText("공장 기반 제조·납품 수행체계");
  await expect(page.locator("main")).toContainText("도면·사양 기반 기계·배관");
  await expect(page.locator("main")).toContainText("전기·시험 품목의 요구 성능");
  await expect(page.locator("main")).toContainText("기계·정비 자재의 제작품·동등품·기성품 공급");
  await expect(page.locator("main")).toContainText("가공·조립·검사·현장 인도");
  await expect(page.locator("main")).not.toContainText("계약번호");
  await expect(page.locator("main")).not.toContainText("계약금액");
  await page.goto("/en/business/manufacturing/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Manufacturing & Supply");
  await page.goto("/portfolio/");
  await expect(page.locator(".portfolio-item")).toHaveCount(5);
  await expect(page.locator(".portfolio-item").last()).toContainText("제조 및 납품");
  await expect(page.locator(".portfolio-item").last()).toContainText("공장 기반 제작·조달·납품");
  await page.goto("/en/portfolio/");
  await expect(page.locator(".portfolio-item")).toHaveCount(5);
  await expect(page.locator(".portfolio-item").last()).toContainText("Manufacturing & Supply");
});

test("five business areas and four construction registrations remain distinct", async ({
  page,
}) => {
  await page.goto("/");
  const stat = page.locator(".corporate-stats > div").filter({ hasText: "사업영역" });
  await expect(stat.locator("dd")).toHaveText("5개 분야");
  await expect(page.locator(".registration-list li")).toHaveCount(4);
  await expect(page.locator(".registration-list")).not.toContainText("제조");
  await expect(page.locator(".performance-lines > a")).toHaveCount(5);
  await page.goto("/company/capabilities/");
  await expect(page.locator(".registration-list > li")).toHaveCount(4);
  await expect(page.locator(".registration-list")).not.toContainText("제조");
  await expect(page.locator(".license-card")).toHaveCount(5);
  await expect(page.locator("main")).toContainText("제조·납품은 공사업 면허가 아닌");
  await page.goto("/en/");
  await expect(page.locator(".corporate-stats")).toContainText("Business areas5Fields");
});

test("portfolio tabs show verified records, value basis and keyboard navigation", async ({
  page,
}) => {
  for (const route of ["/portfolio/", "/en/portfolio/"]) {
    await page.goto(route);
    const tabs = page.getByRole("tab");
    await expect(tabs).toHaveCount(5);
    for (const [index, count] of [88, 22, 23, 0, 15].entries()) {
      await tabs.nth(index).click();
      await expect(tabs.nth(index)).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("tabpanel")).toHaveCount(1);
      await expect(page.getByRole("tabpanel").locator("tbody tr")).toHaveCount(count);
      const accessibility = await new AxeBuilder({ page }).include(".project-records").analyze();
      expect(accessibility.violations).toEqual([]);
    }
    await tabs.last().press("Home");
    await expect(tabs.first()).toBeFocused();
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    await tabs.first().press("ArrowLeft");
    await expect(tabs.last()).toBeFocused();
    await expect(page).toHaveURL(/#records-manufacturing$/);
    await page.reload();
    await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByRole("tabpanel").locator('tr[data-basis="contract"]').first(),
    ).toContainText("2026.10.16");
    await expect(
      page
        .getByRole("tabpanel")
        .locator('tr[data-basis="contract"]')
        .first()
        .locator(".project-amount"),
    ).toHaveText("32");
    await tabs.nth(3).click();
    await expect(page.getByRole("tabpanel").locator("table")).toHaveCount(0);
    await expect(page.getByRole("tabpanel").locator(".project-empty")).toBeVisible();
  }
});

test("home opens the chosen field and search keeps deliveries separate from contracts", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const base of ["/", "/en/"]) {
    await page.goto(base);
    await page.locator(".performance-lines > a").last().click();
    await expect(page).toHaveURL(base + "portfolio/#records-manufacturing");
    const panel = page.getByRole("tabpanel");
    await expect(panel).toHaveAttribute("id", "records-manufacturing");
    const search = page.getByRole("searchbox");
    await search.fill(" 2026.01.23 kPs ");
    await expect(panel.locator("tbody tr:visible")).toHaveCount(2);
    await expect(panel.locator("table:visible")).toHaveCount(1);
    await expect(panel.locator("h3:visible")).toHaveCount(1);
    await search.fill("not-in-any-project");
    await expect(panel.locator("table:visible")).toHaveCount(0);
    await expect(panel.getByRole("status")).toContainText(base === "/" ? "없습니다" : "No results");
    await panel.getByRole("button").click();
    await expect(search).toBeFocused();
    await expect(panel.locator("tbody tr:visible")).toHaveCount(15);
    await expect(panel.locator("table:visible")).toHaveCount(2);
    for (const width of [375, 320, 981]) {
      await page.setViewportSize({ width, height: 812 });
      const overflow = await panel
        .locator(".project-table-wrap")
        .evaluateAll((tables) => tables.map((el) => el.scrollWidth - el.clientWidth));
      expect(overflow, `${base} delivery and contract tables at ${width}px`).toEqual([0, 0]);
    }
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole("tab").first().click();
    await search.fill(base === "/" ? "감시설비용 2026" : "MONITORING-system 2026");
    await expect(panel.locator("tbody tr:visible")).toHaveCount(1);
    await expect(panel.locator("tbody tr:visible .project-amount")).toHaveText("21");
    await page.getByRole("tab").nth(3).click();
    await expect(search).toHaveCount(0);
  }
});

test("mobile service links, logo playback and record years work in both languages", async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 320, height: 720 },
  });
  const page = await context.newPage();
  for (const base of ["/", "/en/"]) {
    await page.goto(base);
    const control = page.locator(".logo-control");
    const track = page.locator(".organization-logo-track");
    await control.tap();
    await expect(track).toHaveCSS("animation-play-state", "paused");
    await expect(control).toHaveAccessibleName(base === "/" ? "로고 재생" : "Play logos");
    await control.tap();
    await expect(track).toHaveCSS("animation-play-state", "running");
    const links = page.locator(".business-actions a:last-child");
    await expect(links).toHaveCount(5);
    await expect(links.nth(3)).toHaveAttribute("href", base + "contact/");
    await expect(links.last()).toContainText("15");
    await links.last().tap();
    await expect(page).toHaveURL(base + "portfolio/#records-manufacturing");
    const panel = page.getByRole("tabpanel");
    const year = panel.getByRole("combobox");
    await year.selectOption("2023");
    await expect(panel.locator("tbody tr:visible")).toHaveCount(6);
    await expect(panel.locator("h3:visible")).toHaveCount(1);
    await expect(panel.getByRole("status")).toContainText("6");
    await year.selectOption("2026");
    await expect(panel.locator("tbody tr:visible")).toHaveCount(4);
    await panel.getByRole("searchbox").fill("KPS");
    await expect(panel.locator("tbody tr:visible")).toHaveCount(2);
    await panel.getByRole("button").tap();
    await expect(year).toHaveValue("");
    await expect(panel.locator("tbody tr:visible")).toHaveCount(15);
    await page.getByRole("tab").first().tap();
    await year.selectOption("2025");
    const years = await panel.locator("tr:visible .project-year").allTextContents();
    expect([...new Set(years.map((value) => value.trim()))]).toEqual(["2025"]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  }
  await context.close();
});

test("portfolio records remain available without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/portfolio/");
  await expect(page.locator(".project-panel:visible")).toHaveCount(5);
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await expect(page.locator(".project-table tbody tr")).toHaveCount(148);
  await context.close();
});

test("portfolio includes post-incorporation years and concise amount units", async ({ page }) => {
  for (const [route, unit] of [
    ["/portfolio/", "금액 단위: 백만원"],
    ["/en/portfolio/", "Amounts: KRW million"],
  ]) {
    await page.goto(route);
    await expect(page.locator(".project-source-note")).toContainText(
      route === "/portfolio/" ? "2022.06.20" : "June 20, 2022",
    );
    await expect(page.locator(".project-units")).toHaveText(Array(4).fill(unit));
    await expect(page.locator("main")).not.toContainText("백만원 미만 올림");
    await expect(page.locator("main")).not.toContainText("원자료 기재금액");
    await expect(page.locator("main")).not.toContainText("서로 다른 금액 기준");
    await expect(page.locator("main")).not.toContainText("rounded up");
    for (const [id, counts] of [
      ["electrical", [6, 33, 22, 18]],
      ["mechanical", [0, 5, 9, 7]],
      ["scaffolding", [0, 9, 6, 4]],
    ] as const) {
      for (const [index, count] of counts.entries()) {
        await expect(
          page
            .locator(`#records-${id} tr[data-basis="annual"] .project-year`)
            .filter({ hasText: String(2022 + index) }),
        ).toHaveCount(count);
      }
    }
    await expect(page.locator("#records-manufacturing .project-year")).toHaveCount(0);
    await expect(page.locator('#records-electrical tr[data-basis="annual"]').last()).toContainText(
      "2022.07 – 2022.12",
    );
    await expect(
      page.locator('#records-electrical tr[data-basis="annual"]').last().locator(".project-amount"),
    ).toHaveText("26");
  }
});

test("2026 completed works are distinct from prior annual reported records", async ({ page }) => {
  for (const route of ["/portfolio/", "/en/portfolio/"]) {
    await page.goto(route);
    for (const [field, amounts] of [
      ["electrical", [6, 126, 21, 64, 6, 10, 17, 22, 19]],
      ["mechanical", [132]],
      ["scaffolding", [5, 7, 455, 12]],
    ] as const) {
      await page.locator(`#tab-${field}`).click();
      const panel = page.getByRole("tabpanel");
      const completedRows = panel.locator('tr[data-basis="completion"]');
      await expect(completedRows).toHaveCount(amounts.length);
      await expect(completedRows.locator(".project-amount")).toHaveText(amounts.map(String));
      await expect(completedRows.locator(".project-year span")).toHaveText(
        amounts.map(() => "2026"),
      );
      await expect(completedRows.locator(".project-year small")).toHaveCount(0);
      await expect(completedRows.locator(".project-year")).toHaveText(amounts.map(() => "2026"));
      await expect(panel.locator(".project-basis").first()).toContainText("2026");
    }
    await page.locator("#tab-fire-protection").click();
    await expect(page.getByRole("tabpanel").locator(".project-year small")).toHaveCount(0);
    await expect(page.getByRole("tabpanel").locator(".project-empty")).toBeVisible();
    await expect(page.locator(".project-caution")).toHaveCount(0);
  }
});

test("completed deliveries stay separate from contracts and held records", async ({ page }) => {
  for (const route of ["/portfolio/", "/en/portfolio/"]) {
    await page.goto(route + "#records-manufacturing");
    const panel = page.getByRole("tabpanel");
    await expect(panel.locator("table")).toHaveCount(2);
    await expect(panel.locator('tr[data-basis="delivery"]')).toHaveCount(3);
    await expect(panel.locator('tr[data-basis="delivery"] .project-period')).toHaveText(
      Array(3).fill("2026.01.23"),
    );
    await expect(panel.locator('tr[data-basis="delivery"] .project-amount')).toHaveText([
      "3",
      "5",
      "3",
    ]);
    await expect(panel.locator('tr[data-basis="delivery"]')).toContainText(
      route === "/portfolio/"
        ? ["한전KPS", "한전KPS", "수산인더스트리"]
        : ["KEPCO KPS", "KEPCO KPS", "Soosan Industries"],
    );
    await expect(panel.locator('tr[data-basis="contract"]')).toHaveCount(12);
    await expect(panel.locator("table").first().locator("thead")).toContainText(
      route === "/portfolio/" ? "납품일" : "Delivery date",
    );
    await expect(panel.locator("table").last().locator("thead")).toContainText(
      route === "/portfolio/" ? "계약일–납품기한" : "Contract–delivery deadline",
    );
    await expect(page.locator('tr[data-basis="completion"]')).not.toContainText(["신황"]);
  }
});

test("matched contracts remain separate from annual and completed records", async ({ page }) => {
  for (const route of ["/portfolio/", "/en/portfolio/"]) {
    await page.goto(route);
    await expect(page.locator('#records-electrical tr[data-basis="contract"]')).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText("앵커볼트 설치부 철근탐상");
    await expect(page.locator("main")).not.toContainText("Related technical-service contracts");
    await page.locator("#tab-manufacturing").click();
    for (const [date, amount] of [
      ["2025.08.13", "7"],
      ["2025.12.30", "15"],
    ]) {
      const row = page
        .getByRole("tabpanel")
        .locator('tr[data-basis="contract"]')
        .filter({ hasText: "KPS" })
        .filter({ hasText: date });
      await expect(row).toHaveCount(1);
      await expect(row.locator(".project-amount")).toHaveText(amount);
      await expect(row).toContainText("KPS");
    }
    await expect(page.locator('tr[data-basis="annual"]')).toHaveCount(119);
    await expect(page.locator('tr[data-basis="completion"]')).toHaveCount(14);
    await expect(page.locator('tr[data-basis="delivery"]')).toHaveCount(3);
    await expect(page.locator('tr[data-basis="contract"]')).toHaveCount(12);
  }
});

test("restoration and emergency lighting appear only under electrical with unchanged values", async ({
  page,
}) => {
  for (const route of ["/portfolio/", "/en/portfolio/"]) {
    const ko = route === "/portfolio/";
    await page.goto(route);
    for (const [title, period, amount, basis] of [
      [
        ko ? "화재방호재 복원 · 4건" : "Fire-protection material restoration · 4 work items",
        "2025.07 – 2025.08",
        "76",
        "annual",
      ],
      [
        ko ? "비상조명등 추가 설치" : "Additional emergency lighting installation",
        "2026.07",
        "19",
        "completion",
      ],
    ]) {
      const allRows = page.locator(".project-table tbody tr").filter({ hasText: title });
      await expect(allRows).toHaveCount(1);
      const electrical = page.locator("#records-electrical tbody tr").filter({ hasText: title });
      await expect(electrical).toHaveCount(1);
      await expect(electrical).toHaveAttribute("data-basis", basis);
      await expect(electrical.locator(".project-period")).toHaveText(period);
      await expect(electrical.locator(".project-amount")).toHaveText(amount);
    }
    await expect(page.locator("main")).not.toContainText("면허 취득 후의 소방공사 실적이 아닙니다");
    await expect(page.locator("main")).not.toContainText(
      "These related equipment works predate registration",
    );
    await page.locator("#tab-fire-protection").click();
    await expect(page.getByRole("tabpanel").locator(".project-empty")).toBeVisible();
    await expect(page.getByRole("tabpanel").locator("tbody tr")).toHaveCount(0);
    await page.locator("#tab-electrical").click();
    await expect(page.getByRole("tabpanel").locator("tbody tr")).toHaveCount(88);
  }
});

test("construction periods display months without inventing daily precision", async ({ page }) => {
  for (const route of ["/portfolio/", "/en/portfolio/"]) {
    await page.goto(route);
    const periods = await page
      .locator(".project-panel:not(#records-manufacturing) .project-period")
      .allTextContents();
    expect(periods.every((period) => !/\d{4}\.\d{2}\.\d{2}/.test(period))).toBe(true);
    const rows = page.locator('#records-electrical tr[data-basis="completion"]');
    await expect(rows.nth(0).locator(".project-period")).toHaveText("2026.08");
    await expect(rows.nth(2).locator(".project-period")).toHaveText("2026.04 – 2026.06");
    await expect(rows.nth(4).locator(".project-period")).toHaveText("2026.06");
  }
});

test("mobile navigation is ready even when deferred scripts cannot load", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /<script\b[^>]*type="module"[^>]*>[\s\S]*?<\/script>/g,
      "",
    );
    await route.fulfill({ response, body });
  });
  for (const route of ["/", "/en/"]) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    await expect(page.locator(".site-header")).toHaveClass(/nav-ready/);
    expect(await page.locator("main").evaluate((main) => main.getBoundingClientRect().top)).toBe(
      76,
    );
    const menu = page.locator(".menu-button");
    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("main")).toHaveJSProperty("inert", true);
    await expect(page.locator("footer")).toHaveJSProperty("inert", true);
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
    await expect(page.locator("main")).toHaveJSProperty("inert", false);
    await expect(page.locator("footer")).toHaveJSProperty("inert", false);
  }
});
