import { expect, test } from "@playwright/test";

test.describe("a visitor reading the catalogue", () => {
  test("opens a filtered course list on a cold URL and drills into a course", async ({ page }) => {
    await page.goto("/courses?language=es&level=A1");

    await expect(page.getByRole("heading", { level: 1, name: "Courses" })).toBeVisible();
    await expect(page.getByLabel("Language")).toHaveValue("es");
    await expect(page.getByLabel("Level")).toHaveValue("A1");

    const courseLink = page.getByRole("link", { name: "Spanish for beginners" });
    await expect(courseLink).toBeVisible();

    await courseLink.click();

    await expect(page).toHaveURL(/\/courses\/course_es_a1$/);
    await expect(page.getByRole("heading", { level: 1, name: "Spanish for beginners" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: /First contact/ })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: /Everyday situations/ })).toBeVisible();
    await expect(page.getByRole("heading", { level: 3, name: "Greetings and introductions" })).toBeVisible();

    await page.getByRole("link", { name: "Back to all courses" }).click();
    await expect(page).toHaveURL(/\/courses$/);
  });

  test("changing a filter writes it to the URL and survives a reload", async ({ page }) => {
    await page.goto("/courses");

    await page.getByLabel("Language").selectOption("fr");
    await expect(page).toHaveURL(/\/courses\?language=fr$/);
    await expect(page.getByRole("link", { name: "French for beginners" })).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Language")).toHaveValue("fr");
    await expect(page.getByRole("link", { name: "French for beginners" })).toBeVisible();
  });

  test("a level with nothing published says so and offers a way out", async ({ page }) => {
    await page.goto("/courses?language=es&level=B2");

    await expect(page.getByText("No course matches that combination")).toBeVisible();

    await page.getByRole("button", { name: "Show every course" }).click();
    await expect(page).toHaveURL(/\/courses$/);
    await expect(page.getByRole("link", { name: "German for beginners" })).toBeVisible();
  });

  test("a course whose lessons are not published explains the gap instead of showing an empty page", async ({ page }) => {
    await page.goto("/courses/course_fr_a1");

    await expect(page.getByRole("heading", { level: 1, name: "French for beginners" })).toBeVisible();
    await expect(page.getByText("This course has no published lessons yet")).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to all courses" })).toBeVisible();
  });

  test("a mistyped course and a mistyped page both offer a way back", async ({ page }) => {
    await page.goto("/courses/no-such-course");
    await expect(page.getByText("That course is not available")).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to all courses" })).toBeVisible();

    await page.goto("/no-such-page");
    await expect(page.getByText("We could not find that page")).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to the home page" })).toBeVisible();
  });

  test("the landing page lists the languages open for enrolment", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toContainText("Short structured lessons");
    for (const language of ["Spanish", "French", "English", "German"]) {
      await expect(page.getByRole("link", { name: `See ${language} courses` })).toBeVisible();
    }
  });
});
