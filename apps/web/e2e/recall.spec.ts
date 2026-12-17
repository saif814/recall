import { expect, test, type Page } from "@playwright/test";

const PAGE_URL = "http://127.0.0.1:4020/mongo-optimization";
const TITLE = "Optimizing MongoDB Query Performance";
const PASSWORD = "e2e-password-123";
const uniqueEmail = (label: string) => `${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;

async function register(page: Page, email: string) {
  await page.goto("/");
  await page.getByRole("link", { name: "Create account" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/app$/);
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "Log out" }).first().click();
  await expect(page).toHaveURL(/\/$/);
}

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/app$/);
}

async function savePage(page: Page, url: string) {
  await page.getByRole("button", { name: /Save/ }).first().click();
  await page.getByRole("dialog").getByLabel("Link").fill(url);
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").getByText(`Saved “${TITLE}”`)).toBeVisible();
}

test("register → login → save → search → open → edit tags → delete", async ({ page }) => {
  const email = uniqueEmail("flow");
  await register(page, email);
  await logout(page);
  await login(page, email);

  // Empty state before anything is saved.
  await expect(page.getByText("Your library is empty")).toBeVisible();

  await savePage(page, PAGE_URL);
  await expect(page.getByTestId("resource-card").filter({ hasText: TITLE })).toBeVisible();

  // Search with words from the page body (not the exact title).
  await page.getByLabel("Search your memories").fill("mongodb queries run faster");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/app\/search\?q=/);
  const result = page.getByTestId("resource-card").first();
  await expect(result).toContainText(TITLE);
  await expect(result.getByTestId("match-info")).toBeVisible();

  // Open it.
  await result.getByRole("link", { name: TITLE }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: TITLE })).toBeVisible();

  // Edit tags.
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Tags").fill("databases");
  await page.keyboard.press("Enter");
  await page.getByLabel("Tags").fill("performance");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  await expect(page.getByTestId("tag-chip")).toHaveText(["databases", "performance"]);

  // The tag now works as a collection.
  await page.goto("/app/tags");
  await expect(page.getByTestId("tag-row")).toHaveCount(2);

  // Delete with confirmation.
  await page.goBack();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/app\/memories$/);
  await expect(page.getByText("Nothing saved yet")).toBeVisible();
});

test("a second user cannot see the first user's resources", async ({ page }) => {
  await register(page, uniqueEmail("alice"));
  await savePage(page, PAGE_URL);
  await page.getByTestId("resource-card").first().getByRole("link", { name: TITLE }).first().click();
  const detailUrl = page.url();
  expect(detailUrl).toMatch(/\/app\/r\/[a-f0-9]{24}$/);
  await logout(page);

  await register(page, uniqueEmail("bob"));
  await page.goto(detailUrl);
  await expect(page.getByText("Memory not found")).toBeVisible();

  await page.goto("/app/memories");
  await expect(page.getByText("Nothing saved yet")).toBeVisible();
  await page.goto("/app/search?q=mongodb");
  await expect(page.getByText(/No results for/)).toBeVisible();
});

test("protected pages redirect anonymous visitors to login", async ({ page }) => {
  await page.goto("/app/memories");
  await expect(page).toHaveURL(/\/login$/);
});

test("wrong password shows an error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password").fill("wrong-password-1");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert")).toContainText("Invalid email or password");
});
