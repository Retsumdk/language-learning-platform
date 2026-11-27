import { expect, test, type Page } from "@playwright/test";

const QUIZ = "/quizzes/lesson_es_a1_01_quiz";

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("student@example.com");
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

/** The four seeded answer types, answered correctly. */
async function answerEverythingCorrectly(page: Page) {
  await page.getByRole("radio", { name: "Buenos días" }).check();
  await page.getByRole("radio", { name: "True", exact: true }).check();
  await page.getByRole("textbox").fill("me");
  await page.getByRole("radio", { name: "hola", exact: true }).check();
}

test.describe("a learner taking a quiz", () => {
  test("opens a quiz on a cold URL with all four question types and no answer key", async ({ page }) => {
    await page.goto(QUIZ);

    await expect(page.getByRole("heading", { level: 1, name: "Check your understanding" })).toBeVisible();
    await expect(page.getByText("4 questions · 4 points · pass mark 70%")).toBeVisible();
    await expect(page.getByText("1. Which greeting is used in the morning?")).toBeVisible();
    await expect(page.getByText("Choose one")).toBeVisible();
    await expect(page.getByText("True or false")).toBeVisible();
    await expect(page.getByText("Fill in the blank")).toBeVisible();
    await expect(page.getByText("Match the pair")).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(7);

    const body = (await page.content()).toString();
    expect(body).not.toContain("isCorrect");
    expect(body).not.toContain("matchKey");
  });

  test("is told how many questions are left when none are answered yet", async ({ page }) => {
    await page.goto(QUIZ);
    await expect(page.getByText("0 of 4 answered")).toBeVisible();

    await page.getByRole("button", { name: "Submit answers" }).click();

    await expect(page.getByRole("status")).toContainText("Answer all 4 questions before submitting — 4 left.");
    await expect(page.getByRole("status")).toHaveAttribute("aria-live", "polite");
    await expect(page.getByRole("heading", { level: 1, name: "Check your understanding" })).toBeVisible();
    await expect(page.getByText("0 of 4 answered")).toBeVisible();
  });

  test("is asked to finish every question before the quiz can be marked", async ({ page }) => {
    await page.goto(QUIZ);
    await page.getByRole("radio", { name: "Buenos días" }).check();

    await page.getByRole("button", { name: "Submit answers" }).click();

    await expect(page.getByRole("status")).toContainText("Answer all 4 questions before submitting — 3 left.");
    await expect(page.getByRole("heading", { level: 1, name: "Check your understanding" })).toBeVisible();
  });
  test("is asked to sign in when marking needs an account, and keeps the answers on the page", async ({ page }) => {
    await page.goto(QUIZ);
    await answerEverythingCorrectly(page);

    await page.getByRole("button", { name: "Submit answers" }).click();

    await expect(page.getByRole("alert")).toContainText("marking needs an account");
    await expect(page.locator("#main").getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login?next=%2Fquizzes%2Flesson_es_a1_01_quiz"
    );
    await expect(page.getByRole("radio", { name: "Buenos días" })).toBeChecked();
  });

  test("is marked on the server, passes at 100% and sees the attempt in the history", async ({ page }) => {
    await signIn(page);
    await page.goto(QUIZ);
    await answerEverythingCorrectly(page);

    await page.getByRole("button", { name: "Submit answers" }).click();

    await expect(page.getByRole("heading", { level: 2, name: "You passed" })).toBeVisible();
    await expect(page.getByText("100% · 4 of 4 correct · pass mark 70%")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Your attempts" })).toBeVisible();
    await expect(page.getByText("4 of 4").first()).toBeVisible();
  });

  test("fails an all-wrong attempt and shows the right answer for each question", async ({ page }) => {
    await signIn(page);
    await page.goto(QUIZ);
    await page.getByRole("radio", { name: "Buenas noches" }).check();
    await page.getByRole("radio", { name: "False", exact: true }).check();
    await page.getByRole("textbox").fill("te");
    await page.getByRole("radio", { name: "adiós", exact: true }).check();

    await page.getByRole("button", { name: "Submit answers" }).click();

    await expect(page.getByRole("heading", { level: 2, name: "Not passed yet" })).toBeVisible();
    await expect(page.getByText("0% · 0 of 4 correct · pass mark 70%")).toBeVisible();
    await expect(page.getByText("Correct answer: Buenos días")).toBeVisible();
    await expect(page.getByText("Correct answer: me")).toBeVisible();
    await expect(page.getByText("Correct answer: hello")).toBeVisible();
    await expect(page.getByText("your answer: adiós")).toBeVisible();
    const matchingRow = page.getByRole("listitem").filter({ hasText: "Match the English to the Spanish" });
    await expect(matchingRow).toContainText("your answer: adiós");
    await expect(matchingRow).not.toContainText("_q4_");
  });

  test("reaches the quiz from the lesson page and comes back", async ({ page }) => {
    await page.goto("/lessons/lesson_es_a1_01");

    await page.getByRole("link", { name: "Start the quiz" }).click();
    await expect(page).toHaveURL(/\/quizzes\/lesson_es_a1_01_quiz$/);
    await expect(page.getByRole("heading", { level: 1, name: "Check your understanding" })).toBeVisible();

    await page.getByRole("link", { name: "Back to Greetings and introductions" }).click();
    await expect(page).toHaveURL(/\/lessons\/lesson_es_a1_01$/);
  });

  test("explains a mistyped quiz link instead of showing a blank page", async ({ page }) => {
    await page.goto("/quizzes/no-such-quiz");

    await expect(page.getByText("That quiz is not available")).toBeVisible();
    await expect(page.getByRole("link", { name: "Browse the courses" })).toBeVisible();
  });
});
