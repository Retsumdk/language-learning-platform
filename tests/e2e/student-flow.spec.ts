import { expect, test, type Page } from "@playwright/test";

const STUDENT = { email: "student@example.com", password: "Password123!" };

async function signIn(page: Page, next = "/courses") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill(STUDENT.email);
  await page.getByLabel("Password").fill(STUDENT.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

/** Walks the three-step wizard from a cold /onboarding and stops on the courses page it lands on. */
async function completeWizard(page: Page, language: RegExp, level: RegExp, goal: RegExp) {
  await page.goto("/onboarding");
  await page.getByRole("radio", { name: language }).check();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("radio", { name: level }).check();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("radio", { name: goal }).check();
  await page.getByRole("button", { name: "Save and see my courses" }).click();
  await expect(page.getByText("Your language, level and goal are saved.")).toBeVisible();
}

test.describe("a learner with an account", () => {
  test("is sent to sign in from a cold wizard URL and comes back to it", async ({ page }) => {
    await page.goto("/onboarding");

    await expect(page).toHaveURL(/\/login\?next=%2Fonboarding$/);
    await page.getByLabel("Email").fill(STUDENT.email);
    await page.getByLabel("Password").fill(STUDENT.password);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByRole("heading", { name: "Which language are you learning?" })).toBeVisible();
    await expect(page.getByText("Signed in as")).toContainText("Dana");
  });

  test("picks a language, level and goal and lands on the matching courses", async ({ page }) => {
    await signIn(page, "/onboarding");
    await completeWizard(page, /Spanish/, /^A2\b/, /^Travel\b/);

    await expect(page).toHaveURL(/\/courses\?language=es&level=A2$/);
    await expect(page.getByRole("combobox", { name: "Language" })).toHaveValue("es");
    await expect(page.getByRole("combobox", { name: "Level" })).toHaveValue("A2");
  });

  test("keeps the choice on the server, so the plain courses URL lands on it", async ({ page }) => {
    await signIn(page, "/onboarding");
    await completeWizard(page, /German/, /^A1\b/, /^Work\b/);

    await page.goto("/courses");

    await expect(page).toHaveURL(/\/courses\?language=de&level=A1$/);
    await expect(page.getByRole("combobox", { name: "Language" })).toHaveValue("de");
    await expect(page.getByRole("heading", { name: "German for beginners" })).toBeVisible();
  });

  test("signs out from the header and is back to the signed-out navigation", async ({ page }) => {
    await signIn(page, "/courses");
    await page.getByRole("button", { name: "Sign out" }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("link", { name: "Create account" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  });
});

test.describe("when something is wrong", () => {
  test("a wrong password shows the server's sentence and keeps the form usable", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(STUDENT.email);
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByRole("alert")).toContainText("Email or password is incorrect");
    await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("an empty registration form names each missing field", async ({ page }) => {
    await page.goto("/register");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByText("Required").first()).toBeVisible();
    await expect(page.getByText("Enter a valid email address")).toBeVisible();
    await expect(page.getByText("Use at least 8 characters")).toBeVisible();
  });
});
