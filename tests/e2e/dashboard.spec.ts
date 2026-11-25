import { expect, test, type Page } from "@playwright/test";

const LESSON = "/lessons/lesson_es_a1_06";
const COURSE = "/courses/course_es_a1";

async function signIn(page: Page, next = "/dashboard") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill("student@example.com");
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

test.describe("a learner keeping track of progress", () => {
  test("is asked to sign in from a cold dashboard URL and lands back on it", async ({ page }) => {
    await page.goto("/dashboard");

    await expect(page.getByText("Sign in to see your progress")).toBeVisible();
    await page.locator("#main").getByRole("link", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);
    await page.getByLabel("Email").fill("student@example.com");
    await page.getByLabel("Password").fill("Password123!");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { level: 1, name: "Your progress" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Your courses" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Recent quiz attempts" })).toBeVisible();
  });

  test("marks a lesson complete and the course percentage follows", async ({ page }) => {
    await signIn(page, LESSON);

    await expect(page.getByRole("heading", { level: 2, name: "Your progress" })).toBeVisible();
    await page.getByRole("button", { name: "Mark lesson complete" }).click();

    await expect(page.getByText(/^Completed on /)).toBeVisible();
    await expect(page.getByText(/Spanish for beginners is [\d.]+% complete\./)).toBeVisible();

    await page.goto(COURSE);
    await expect(page.getByText(/\d+ of 6 completed/)).toBeVisible();
    const completedRows = page.locator("li").filter({ hasText: "Completed" });
    await expect(completedRows.first()).toBeVisible();
  });

  test("sees the finished lesson and the course percentage on the dashboard, and keeps them after signing out and in", async ({
    page
  }) => {
    await signIn(page);

    const spanishRow = page.locator("li").filter({ hasText: "Spanish for beginners" }).first();
    await expect(spanishRow).toContainText(/[1-9]\d* of 6 lessons completed|1 of 6 lessons completed/);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.locator("#main").getByRole("link", { name: "Sign in" })).toBeVisible();

    await signIn(page);
    const again = page.locator("li").filter({ hasText: "Spanish for beginners" }).first();
    await expect(again).toContainText("1 of 6 lessons completed");
  });

  test("offers the next lesson to continue from the dashboard", async ({ page }) => {
    await signIn(page);

    await expect(page.getByText("Pick up where you left off")).toBeVisible();
    await page.getByRole("link", { name: /Continue the lesson|Start the next lesson/ }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Your progress" })).toBeVisible();
  });

  test("reviews the words of a lesson the learner has finished", async ({ page }) => {
    await signIn(page);
    await page.goto("/lessons/lesson_es_a1_05");
    const markComplete = page.getByRole("button", { name: "Mark lesson complete" });
    if (await markComplete.isVisible()) await markComplete.click();
    await expect(page.getByText(/Completed( on .*)?$/).first()).toBeVisible();

    await page.goto("/review");
    await expect(page.getByRole("heading", { level: 1, name: "Review your words" })).toBeVisible();
    await expect(page.getByText(/Words from the \d+ lessons? you have finished\./)).toBeVisible();

    const first = await page.locator("#review-card").innerText();
    await page.getByRole("button", { name: "Show the meaning" }).click();
    await expect(page.getByText("Example:").first()).toBeVisible();

    await page.getByRole("button", { name: "Next word" }).click();
    await expect(page.locator("#review-card")).not.toHaveText(first);
  });
});
