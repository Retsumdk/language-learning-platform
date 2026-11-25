import { expect, test, type Page } from "@playwright/test";

const ADMIN = { email: "admin@example.com", password: "Password123!" };
const STUDENT = { email: "student@example.com", password: "Password123!" };

// Own client address on purpose: the login limiter is 20 per 15 minutes per IP and this spec signs
// in several times. Sharing the rest of the suite's bucket left later specs failing with 429.
test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.7" } });

async function signIn(page: Page, who: { email: string; password: string }, next = "/admin") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

test.describe("the content tools are closed to everyone but an admin", () => {
  test("sends an anonymous visitor to sign in and brings them back", async ({ page }) => {
    await page.goto("/admin");

    await expect(page.getByText("Sign in to use the content tools")).toBeVisible();
    await page.locator("#main").getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
  });

  test("tells a learner the area is not theirs and offers the way back", async ({ page }) => {
    await signIn(page, STUDENT);

    await expect(page.getByText("This area is for administrators")).toBeVisible();
    await page.getByRole("link", { name: "Back to the courses" }).click();
    await expect(page).toHaveURL(/\/courses$/);
  });
});

test.describe("an admin managing the catalogue", () => {
  test("opens the console with the courses and the people", async ({ page }) => {
    await signIn(page, ADMIN);

    await expect(page.getByRole("heading", { level: 1, name: "Content and people" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Courses" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Spanish for beginners" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "People" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "admin@example.com" })).toBeVisible();
    await expect(page.getByLabel("Role for admin@example.com")).toHaveValue("admin");
  });

  test("creates a course, publishes it, and a visitor sees it on the next read", async ({ page, request }) => {
    await signIn(page, ADMIN);
    const title = "French for travellers";

    await page.getByLabel("Title", { exact: true }).fill(title);
    await page.getByLabel("Language").selectOption({ label: "French" });
    await page.getByLabel("Level").selectOption("A1");
    await page.getByLabel("Description").fill("Order a coffee and find the train station.");
    await page.getByRole("button", { name: "Create course" }).click();

    const row = page.locator("li", { has: page.getByRole("link", { name: title }) });
    await expect(row).toBeVisible();
    await expect(row.getByText("Draft", { exact: true })).toBeVisible();

    const before = await request.get("/api/courses");
    expect(JSON.stringify(await before.json())).not.toContain(title);

    await row.getByRole("button", { name: "Publish" }).click();
    await expect(row.getByText("Published", { exact: true })).toBeVisible();

    const after = await request.get("/api/courses");
    expect(JSON.stringify(await after.json())).toContain(title);
  });

  test("adds a word to a lesson and removes it again", async ({ page }) => {
    await signIn(page, ADMIN, "/admin/lessons/lesson_es_a1_01");

    await expect(page.getByRole("heading", { level: 1, name: "Greetings and introductions" })).toBeVisible();
    await page.getByLabel("Word").fill("hasta luego");
    await page.getByLabel("Translation").fill("see you later");
    await page.getByRole("button", { name: "Add word" }).click();

    await expect(page.getByText("hasta luego", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Remove hasta luego" }).click();
    await expect(page.getByText("hasta luego", { exact: true })).toHaveCount(0);
  });

  test("a mistyped course in the editor explains itself", async ({ page }) => {
    await signIn(page, ADMIN, "/admin/courses/nope");

    await expect(page.getByText("That course does not exist")).toBeVisible();
    await expect(page.getByRole("link", { name: /All courses/ })).toBeVisible();
  });
});
