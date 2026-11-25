import { expect, test, type Page } from "@playwright/test";

const STUDENT = { email: "student@example.com", password: "Password123!" };
const ADMIN = { email: "admin@example.com", password: "Password123!" };

const LESSON = "/lessons/lesson_es_a1_01";
const COURSE = "/courses/course_es_a1";
const QUIZ = "/quizzes/lesson_es_a1_01_quiz";

async function signIn(page: Page, who = STUDENT, next = "/dashboard") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

type OverflowReport = { width: number; scrollWidth: number; offenders: string[] };

async function sidewaysScroll(page: Page): Promise<OverflowReport> {
  return page.evaluate(() => {
    const width = window.innerWidth;
    const scrollWidth = document.documentElement.scrollWidth;
    const offenders: string[] = [];
    if (scrollWidth > width + 1) {
      for (const el of Array.from(document.body.querySelectorAll<HTMLElement>("*"))) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        if (rect.right <= width + 1 && rect.left >= -1) continue;
        const cls = typeof el.className === "string" ? el.className.split(/\s+/).slice(0, 3).join(".") : "";
        offenders.push(`${el.tagName.toLowerCase()}${cls ? "." + cls : ""} -> ${Math.round(rect.left)}..${Math.round(rect.right)}`);
        if (offenders.length >= 6) break;
      }
    }
    return { width, scrollWidth, offenders };
  });
}

async function expectFitsPhone(page: Page, where: string) {
  await expect(page.locator("#main")).toBeVisible();
  const report = await sidewaysScroll(page);
  expect(
    report.scrollWidth,
    `${where} scrolls sideways at ${report.width}px (document is ${report.scrollWidth}px). Offenders: ${report.offenders.join(" | ")}`
  ).toBeLessThanOrEqual(report.width + 1);
}

type Control = { kind: string; detail: string };

function accessibleName(el: Element): string {
  const aria = el.getAttribute("aria-label");
  if (aria && aria.trim()) return aria.trim();
  const labelledBy = el.getAttribute("aria-labelledby");
  if (labelledBy) {
    const text = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? "")
      .join(" ")
      .trim();
    if (text) return text;
  }
  const title = el.getAttribute("title");
  if (title && title.trim()) return title.trim();
  return (el.textContent ?? "").replace(/\s+/g, " ").trim();
}

async function auditControls(page: Page): Promise<Control[]> {
  return page.evaluate(() => {
    const problems: Control[] = [];
    const describe = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""} "${(el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40)}"`;

    for (const el of Array.from(document.querySelectorAll("a[href]"))) {
      const aria = el.getAttribute("aria-label");
      const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
      const img = el.querySelector("img[alt]");
      if (!aria?.trim() && !text && !(img && (img.getAttribute("alt") ?? "").trim())) {
        problems.push({ kind: "link without a name", detail: describe(el) });
      }
    }

    for (const el of Array.from(document.querySelectorAll("button"))) {
      const aria = el.getAttribute("aria-label");
      const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
      if (!aria?.trim() && !text) problems.push({ kind: "button without a name", detail: describe(el) });
    }

    for (const el of Array.from(document.querySelectorAll<HTMLElement>("input, select, textarea"))) {
      if (el.getAttribute("type") === "hidden") continue;
      const id = el.id;
      const label = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
      const wrapped = el.closest("label");
      const aria = el.getAttribute("aria-label");
      const labelledBy = el.getAttribute("aria-labelledby");
      if (!label && !wrapped && !aria?.trim() && !labelledBy) {
        problems.push({ kind: "form control without a label", detail: describe(el) });
      }
    }

    for (const el of Array.from(document.querySelectorAll("img"))) {
      if (!el.hasAttribute("alt")) problems.push({ kind: "image without alt", detail: el.getAttribute("src") ?? "" });
    }

    const headings = Array.from(document.querySelectorAll("h1, h2, h3, h4, h5, h6"));
    const h1 = headings.filter((h) => h.tagName === "H1");
    if (h1.length !== 1) problems.push({ kind: "heading structure", detail: `${h1.length} h1 elements` });
    let previous = 0;
    for (const heading of headings) {
      const level = Number(heading.tagName[1]);
      if (previous && level > previous + 1) {
        problems.push({ kind: "heading structure", detail: `jumped h${previous} -> h${level}: "${(heading.textContent ?? "").trim().slice(0, 40)}"` });
      }
      previous = level;
    }

    return problems;
  });
}

type ContrastIssue = { text: string; ratio: number; needed: number; color: string; background: string };

async function auditContrast(page: Page): Promise<ContrastIssue[]> {
  return page.evaluate(() => {
    const toRgb = (value: string): { rgb: number[]; alpha: number } | null => {
      const oklch = value.match(/oklch\(([^)]+)\)/);
      if (oklch) {
        const parts = oklch[1].split(/[\s/]+/).filter(Boolean);
        const lightness = parts[0]?.endsWith("%") ? Number.parseFloat(parts[0]) / 100 : Number.parseFloat(parts[0] ?? "0");
        const chroma = Number.parseFloat(parts[1] ?? "0");
        const hue = ((Number.parseFloat(parts[2] ?? "0") || 0) * Math.PI) / 180;
        const alphaPart = parts[3];
        const alpha = alphaPart === undefined ? 1 : alphaPart.endsWith("%") ? Number.parseFloat(alphaPart) / 100 : Number.parseFloat(alphaPart);
        const a = chroma * Math.cos(hue);
        const b = chroma * Math.sin(hue);
        const lPrime = lightness + 0.3963377774 * a + 0.2158037573 * b;
        const mPrime = lightness - 0.1055613458 * a - 0.0638541728 * b;
        const sPrime = lightness - 0.0894841775 * a - 1.291485548 * b;
        const l = lPrime ** 3;
        const m = mPrime ** 3;
        const s = sPrime ** 3;
        const linear = [
          4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
          -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
          -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
        ];
        const encode = (channel: number) => {
          const clamped = Math.max(0, Math.min(1, channel));
          const gamma = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
          return Math.round(Math.max(0, Math.min(1, gamma)) * 255);
        };
        return { rgb: linear.map(encode), alpha };
      }
      const rgbMatch = value.match(/rgba?\(([^)]+)\)/);
      if (!rgbMatch) return null;
      const parts = rgbMatch[1].split(/[,/\s]+/).filter(Boolean).map(Number);
      if (parts.length < 3 || parts.some((part) => Number.isNaN(part))) return null;
      return { rgb: [parts[0], parts[1], parts[2]], alpha: parts.length > 3 ? parts[3] : 1 };
    };

    const relative = (rgb: number[]) => {
      const [r, g, b] = rgb.map((channel) => {
        const value = channel / 255;
        return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };

    const issues: { text: string; ratio: number; needed: number; color: string; background: string }[] = [];

    for (const el of Array.from(document.querySelectorAll<HTMLElement>("#main *, header *, footer *"))) {
      const own = Array.from(el.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => (node.textContent ?? "").trim())
        .join(" ")
        .trim();
      if (!own) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      if (el.closest("[aria-hidden='true']") || el.classList.contains("sr-only")) continue;
      const style = window.getComputedStyle(el);
      if (style.visibility === "hidden" || style.opacity === "0") continue;

      const foreground = toRgb(style.color);
      if (!foreground) continue;

      let background: string | null = null;
      let backgroundRgb: number[] | null = null;
      let node: HTMLElement | null = el;
      while (node) {
        const painted = toRgb(window.getComputedStyle(node).backgroundColor);
        if (painted && painted.alpha > 0.9) {
          background = window.getComputedStyle(node).backgroundColor;
          backgroundRgb = painted.rgb;
          break;
        }
        node = node.parentElement;
      }
      if (!background || !backgroundRgb) {
        background = "rgb(255, 255, 255)";
        backgroundRgb = [255, 255, 255];
      }

      const lighter = Math.max(relative(foreground.rgb), relative(backgroundRgb));
      const darker = Math.min(relative(foreground.rgb), relative(backgroundRgb));
      const ratio = (lighter + 0.05) / (darker + 0.05);
      const size = Number.parseFloat(style.fontSize);
      const weight = Number(style.fontWeight) || 400;
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      const needed = large ? 3 : 4.5;
      if (ratio + 0.005 < needed) {
        issues.push({
          text: own.slice(0, 48),
          ratio: Math.round(ratio * 100) / 100,
          needed,
          color: style.color,
          background
        });
      }
    }
    return issues;
  });
}

test.describe("SaySo on a 360 px phone", () => {
  test("walks the whole primary flow without anything spilling off the screen", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectFitsPhone(page, "landing page");

    await page.goto("/courses");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectFitsPhone(page, "course catalogue");

    await signIn(page, STUDENT, "/courses");
    await expectFitsPhone(page, "signed-in catalogue");

    const firstCourse = page.locator("#main ul li a").first();
    await expect(firstCourse).toBeVisible();
    await firstCourse.click();
    await expect(page).toHaveURL(/\/courses\/course_[a-z]{2}_a1$/);
    await expectFitsPhone(page, "course detail");

    await page.goto(LESSON);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectFitsPhone(page, "lesson page");

    await page.goto(QUIZ);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectFitsPhone(page, "quiz page");

    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1, name: "Your progress" })).toBeVisible();
    await expectFitsPhone(page, "dashboard with its progress table");

    await page.goto("/review");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectFitsPhone(page, "review deck");

    await page.goto("/onboarding");
    await expectFitsPhone(page, "language onboarding");

    await page.goto("/no-such-page");
    await expectFitsPhone(page, "404 page");
    await expect(page.getByRole("link", { name: /back/i }).first()).toBeVisible();
  });

  test("keeps the admin screens and their tables usable at 360 px", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page, ADMIN, "/admin");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectFitsPhone(page, "admin home");

    await page.goto("/admin/courses/course_es_a1");
    await expectFitsPhone(page, "admin course editor");

    await page.goto("/admin/lessons/lesson_es_a1_01");
    await expectFitsPhone(page, "admin lesson editor");

    const tables = page.locator("table");
    for (let index = 0; index < (await tables.count()); index += 1) {
      const scroller = tables.nth(index).locator("xpath=..");
      const overflow = await scroller.evaluate((el) => getComputedStyle(el).overflowX);
      expect(["auto", "scroll"], `admin table ${index} must be inside a horizontal scroller`).toContain(overflow);
    }
  });

  test("names every control and keeps one h1 with no skipped heading levels on the phone", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const pages = ["/", "/courses", "/login", "/register", "/status", "/no-such-page"];

    await signIn(page, STUDENT, "/dashboard");
    pages.push("/dashboard", "/review", "/onboarding", COURSE, LESSON, QUIZ);

    const problems: Control[] = [];
    for (const path of pages) {
      await page.goto(path);
      await expect(page.locator("#main")).toBeVisible();
      problems.push(...(await auditControls(page)).map((problem) => ({ ...problem, detail: `${path}: ${problem.detail}` })));
    }

    expect(problems, `accessibility problems: ${JSON.stringify(problems, null, 2)}`).toEqual([]);
  });

  test("names the admin controls and headings too", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page, ADMIN, "/admin");

    const problems: Control[] = [];
    for (const path of ["/admin", "/admin/courses/course_es_a1", "/admin/lessons/lesson_es_a1_01"]) {
      await page.goto(path);
      await expect(page.locator("#main")).toBeVisible();
      problems.push(...(await auditControls(page)).map((problem) => ({ ...problem, detail: `${path}: ${problem.detail}` })));
    }

    expect(problems, `accessibility problems: ${JSON.stringify(problems, null, 2)}`).toEqual([]);
  });

  test("keeps body text readable against its background across the main screens", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page, STUDENT, "/dashboard");

    const issues: ContrastIssue[] = [];
    for (const path of ["/", "/courses", COURSE, LESSON, QUIZ, "/dashboard", "/review", "/onboarding", "/no-such-page"]) {
      await page.goto(path);
      await expect(page.locator("#main")).toBeVisible();
      issues.push(...(await auditContrast(page)).map((issue) => ({ ...issue, text: `${path}: ${issue.text}` })));
    }

    expect(issues, `contrast below WCAG AA: ${JSON.stringify(issues, null, 2)}`).toEqual([]);
  });

  test("puts a visible focus ring on the skip link and the nav, and keeps tap targets 24 px tall", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/");

    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    const skipBox = await skip.boundingBox();
    expect(skipBox?.height ?? 0, "the skip link becomes visible when it takes focus").toBeGreaterThan(16);

    await page.getByRole("link", { name: "Courses" }).first().focus();
    const ring = await page.getByRole("link", { name: "Courses" }).first().evaluate((el) => {
      const style = getComputedStyle(el);
      return `${style.outlineStyle} ${style.outlineWidth} ${style.boxShadow}`;
    });
    expect(ring, `focused nav link has no visible ring: ${ring}`).not.toBe("none 0px none");

    const small: { target: string; height: number; width: number }[] = [];
    const targets = page.locator("header a, header button, #main button, main form input, main form select, main form textarea");
    for (let index = 0; index < (await targets.count()); index += 1) {
      const element = targets.nth(index);
      if (!(await element.isVisible())) continue;
      const box = await element.boundingBox();
      if (!box) continue;
      if (box.height < 24 || box.width < 24) {
        const label = (await element.getAttribute("aria-label")) ?? (await element.textContent()) ?? (await element.getAttribute("type")) ?? "";
        small.push({ target: label.replace(/\s+/g, " ").trim().slice(0, 40), height: Math.round(box.height), width: Math.round(box.width) });
      }
    }
    expect(small, `tap targets under 24x24: ${JSON.stringify(small)}`).toEqual([]);
  });
});
