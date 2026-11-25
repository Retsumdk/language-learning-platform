import { expect, test } from "@playwright/test";

test.describe("a learner reading a lesson", () => {
  test("opens a lesson on a cold URL with its vocabulary, grammar and position", async ({ page }) => {
    await page.goto("/lessons/lesson_es_a1_01");

    await expect(page.getByRole("heading", { level: 1, name: "Greetings and introductions" })).toBeVisible();
    await expect(page.getByText("Lesson 1 of 6")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Reading" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Vocabulary" })).toBeVisible();
    await expect(page.getByText("5 words")).toBeVisible();
    await expect(page.getByText("hola", { exact: true })).toBeVisible();
    await expect(page.getByText("hello", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 3, name: "The verb llamarse" })).toBeVisible();
    await expect(page.getByText("me llamo — I am called")).toBeVisible();
    await expect(page.getByText("This is the first lesson in the course.")).toBeVisible();
    await expect(page.getByRole("link", { name: /Next: Numbers and prices/ })).toBeVisible();
  });

  test("walks from the course page into a lesson and on to the next one", async ({ page }) => {
    await page.goto("/courses/course_es_a1");

    await page.getByRole("link", { name: "Greetings and introductions" }).click();
    await expect(page).toHaveURL(/\/lessons\/lesson_es_a1_01$/);
    await expect(page.getByRole("heading", { level: 1, name: "Greetings and introductions" })).toBeVisible();

    await page.getByRole("link", { name: /Next: Numbers and prices/ }).click();
    await expect(page).toHaveURL(/\/lessons\/lesson_es_a1_02$/);
    await expect(page.getByRole("heading", { level: 1, name: "Numbers and prices" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Previous: Greetings and introductions/ })).toBeVisible();

    await page.getByRole("link", { name: "Back to Spanish for beginners" }).click();
    await expect(page).toHaveURL(/\/courses\/course_es_a1$/);
    await expect(page.getByRole("heading", { level: 1, name: "Spanish for beginners" })).toBeVisible();
  });

  test("the last lesson says so instead of offering a broken next link", async ({ page }) => {
    await page.goto("/lessons/lesson_es_a1_06");

    await expect(page.getByRole("heading", { level: 1, name: "Directions and getting around" })).toBeVisible();
    await expect(page.getByText("This is the last lesson in the course.")).toBeVisible();
    await expect(page.getByRole("link", { name: /^Next:/ })).toHaveCount(0);
  });

  test("an unpublished lesson explains itself and offers a way back", async ({ page }) => {
    await page.goto("/lessons/course_fr_a1_lesson1");

    await expect(page.getByText("That lesson is not available")).toBeVisible();
    await page.getByRole("link", { name: "Browse the courses" }).click();
    await expect(page).toHaveURL(/\/courses$/);
    await expect(page.getByRole("heading", { level: 1, name: "Courses" })).toBeVisible();
  });

  test("a mistyped lesson URL gets the same honest empty state", async ({ page }) => {
    await page.goto("/lessons/lesson_does_not_exist");

    await expect(page.getByText("That lesson is not available")).toBeVisible();
    await expect(page.getByRole("link", { name: "Browse the courses" })).toBeVisible();
  });
});
