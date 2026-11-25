import { expect, test, type Page } from "@playwright/test";

const STUDENT = { email: "student@example.com", password: "Password123!" };

async function signIn(page: Page, credentials = STUDENT) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(credentials.email);
  await page.getByLabel("Password").fill(credentials.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Signed in as")).toBeVisible();
}

async function chooseWizard(page: Page, language: RegExp, level: RegExp, goal: RegExp) {
  await expect(page.getByRole("heading", { level: 1, name: "Which language are you learning?" })).toBeVisible();
  await page.getByRole("radio", { name: language }).check();
  await page.getByRole("button", { name: "Next" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "How much do you know already?" })).toBeVisible();
  await page.getByRole("radio", { name: level }).check();
  await page.getByRole("button", { name: "Next" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Why are you learning it?" })).toBeVisible();
  await page.getByRole("radio", { name: goal }).check();
  await page.getByRole("button", { name: "Save and see my courses" }).click();
}

test.describe("a learner", () => {
  test("is sent to sign in from the wizard, then completes it and lands on matching courses", async ({ page }) => {
    await page.goto("/onboarding");
    await expect(page).toHaveURL(/\/login\?next=%2Fonboarding$/);

    await page.getByLabel("Email").fill(STUDENT.email);
    await page.getByLabel("Password").fill(STUDENT.password);
    await page.getByRole("button", { name: "Sign in" }).click();

    await chooseWizard(page, /Spanish/, /^A2/, /^Travel/);

    await expect(page).toHaveURL(/\/courses\?language=es&level=A2$/);
    await expect(page.getByText("Your language, level and goal are saved")).toBeVisible();
    await expect(page.getByLabel("Language")).toHaveValue("es");
    await expect(page.getByLabel("Level")).toHaveValue("A2");
  });

  test("keeps the saved choice on the server, not just in the URL", async ({ page }) => {
    await signIn(page);
    await page.goto("/onboarding");
    await chooseWizard(page, /German/, /^B1/, /^Work/);
    await expect(page).toHaveURL(/\/courses\?language=de&level=B1$/);

    await page.goto("/courses");
    await expect(page).toHaveURL(/\/courses\?language=de&level=B1$/);
    await expect(page.getByLabel("Language")).toHaveValue("de");
    await expect(page.getByLabel("Level")).toHaveValue("B1");
  });

  test("sees the wizard pre-filled when they come back to change it", async ({ page }) => {
    await signIn(page);
    await page.goto("/onboarding");
    await chooseWizard(page, /French/, /^A1/, /^Culture/);

    await page.goto("/onboarding");
    await expect(page.getByText(/You are already set to French · A1 · Culture/)).toBeVisible();
    await expect(page.getByRole("radio", { name: /French/ })).toBeChecked();
  });

  test("signs out and is treated as a visitor again", async ({ page }) => {
    await signIn(page);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("link", { name: "Create account" })).toBeVisible();

    await page.goto("/onboarding");
    await expect(page).toHaveURL(/\/login\?next=%2Fonboarding$/);
  });

  test("sees the API's own words when the password is wrong", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(STUDENT.email);
    await page.getByLabel("Password").fill("wrong-password-1");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByRole("alert")).toContainText("Email or password is incorrect");
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("a visitor creating an account", () => {
  test("registers, is taken to the wizard, and can choose a language", async ({ page }) => {
    const unique = `e2e-${Date.now()}@example.com`;

    await page.goto("/register");
    await page.getByLabel("First name").fill("Ada");
    await page.getByLabel("Last name").fill("Lovelace");
    await page.getByLabel("Email").fill(unique);
    await page.getByLabel("Password").fill("Password123!");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Which language are you learning?" })).toBeVisible();
    await expect(page.getByText("Signed in as Ada")).toBeVisible();
  });

  test("is told which field is wrong instead of a generic failure", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("First name").fill("Ada");
    await page.getByLabel("Last name").fill("Lovelace");
    await page.getByLabel("Email").fill("not-an-email");
    await page.getByLabel("Password").fill("short");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page.getByText("Enter a valid email address")).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });
});
