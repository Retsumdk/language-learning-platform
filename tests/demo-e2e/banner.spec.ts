import { expect, test, type Page } from "@playwright/test";

/**
 * D-102 — the demo notice is `position:fixed` at the bottom of the viewport. QA measured the quiz's
 * "Submit answers" at y 565–601 under the bar at y 578–617 on a 1280×633 laptop: `elementFromPoint`
 * returned the bar, and a click on the button's centre did nothing at all — no submit, no message.
 * These checks are the passing condition written into DEFECTS-OPEN.md, run against the built demo
 * (the same bundle GitHub Pages serves), not the Node app.
 */

const BASE = "/language-learning-demo/";
const QUIZ = `${BASE}quizzes/lesson_es_a1_01_quiz`;

async function signIn(page: Page) {
  await page.goto(`${BASE}login`);
  await page.getByLabel("Email").fill("student@example.com");
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

async function answerEverythingCorrectly(page: Page) {
  await page.getByRole("radio", { name: "Buenos días" }).check();
  await page.getByRole("radio", { name: "True", exact: true }).check();
  await page.getByRole("textbox").fill("me");
  await page.getByRole("radio", { name: "hola", exact: true }).check();
}

test.describe("the demo notice bar", () => {
  test("reserves its own height, so the document ends above it", async ({ page }) => {
    await page.goto(BASE);
    const bar = page.locator("[data-sayso-demo=banner]");
    await expect(bar).toBeVisible();

    const banner = await bar.boundingBox();
    expect(banner, "the notice bar is laid out").not.toBeNull();

    const padding = await page.evaluate(() => parseFloat(getComputedStyle(document.body).paddingBottom) || 0);
    expect(padding).toBeGreaterThanOrEqual(Math.floor(banner!.height));

    const lastControl = await page.evaluate(() => {
      const control = Array.from(document.querySelectorAll("a,button")).pop();
      return control ? control.getBoundingClientRect().bottom + window.scrollY : 0;
    });
    const documentEnd = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(lastControl).toBeLessThanOrEqual(documentEnd);
  });

  test("never swallows the quiz submit, and that click submits", async ({ page }) => {
    await signIn(page);
    await page.goto(QUIZ);
    await expect(page.getByRole("heading", { level: 1, name: "Check your understanding" })).toBeVisible();
    await answerEverythingCorrectly(page);

    const submit = page.getByRole("button", { name: "Submit answers" });
    // The worst case QA measured: the button parked at the bottom edge of a 633 px viewport, which
    // is where the bar sits. scrollIntoViewIfNeeded() parks the button wherever it likes and hid
    // this transcript from an earlier version of this check.
    await page.evaluate(() => {
      const button = Array.from(document.querySelectorAll("button")).find(
        (candidate) => candidate.textContent?.trim() === "Submit answers"
      );
      if (!button) throw new Error("Submit answers is not on the page");
      const rect = button.getBoundingClientRect();
      window.scrollTo(0, window.scrollY + rect.bottom - window.innerHeight);
    });
    await expect(submit).toBeInViewport();

    const button = (await submit.boundingBox())!;
    const centre = { x: button.x + button.width / 2, y: button.y + button.height / 2 };
    const hit = await page.evaluate(({ x, y }) => {
      const found = document.elementFromPoint(x, y) as HTMLElement | null;
      return {
        tag: found?.tagName ?? null,
        demo: found?.getAttribute("data-sayso-demo") ?? null,
        isSubmit: found?.closest("button")?.textContent?.trim() === "Submit answers"
      };
    }, centre);
    expect(hit.isSubmit, `the centre of Submit answers hit ${hit.tag}${hit.demo ? `[${hit.demo}]` : ""}`).toBe(true);

    // A real centre click: the gesture QA could not complete.
    await page.mouse.click(centre.x, centre.y);
    await expect(page.getByText(/You passed/i)).toBeVisible({ timeout: 15_000 });
  });

  test("can still be dismissed, and takes its reserved space with it", async ({ page }) => {
    await page.goto(BASE);
    const bar = page.locator("[data-sayso-demo=banner]");
    await expect(bar).toBeVisible();
    await page.getByRole("button", { name: "Hide demo notice" }).click();
    await expect(bar).toHaveCount(0);
    const padding = await page.evaluate(() => parseFloat(getComputedStyle(document.body).paddingBottom) || 0);
    expect(padding).toBe(0);
  });

  test("the 'answer everything first' notice goes when the count changes (D-103)", async ({ page }) => {
    await signIn(page);
    await page.goto(QUIZ);
    await expect(page.getByRole("heading", { level: 1, name: "Check your understanding" })).toBeVisible();

    await page.getByRole("radio", { name: "Buenos días" }).check();
    await page.getByRole("radio", { name: "True", exact: true }).check();
    await page.getByRole("textbox").fill("me");
    await page.getByRole("button", { name: "Submit answers" }).click();
    await expect(page.getByText(/Answer all 4 questions before submitting — 1 left\./)).toBeVisible();

    await page.getByRole("radio", { name: "hola", exact: true }).check();
    await expect(page.getByText("4 of 4 answered")).toBeVisible();
    await expect(page.getByText(/1 left\./)).toHaveCount(0);
  });
});
