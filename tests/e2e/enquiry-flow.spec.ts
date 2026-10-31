import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.removeItem("quoteflow-demo-enquiries"));
  await page.reload();
});

test("desktop enquiry becomes a reviewed quote and follow-up", async ({ page, isMobile }) => {
  test.skip(isMobile, "Desktop workflow runs in desktop project");
  await page.screenshot({ path: "test-results/quoteflow-enquiries-desktop.png", fullPage: true });
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await page.getByRole("textbox", { name: "RETAILER", exact: true }).fill("Browser Test Retailer");
  await page.getByPlaceholder(/Paste the retailer/).fill("Need 2 LED bulbs and 1 ceiling fan. Share the price.");
  await page.getByRole("button", { name: /Process enquiry/ }).click();
  await expect(page.getByText("Browser Test Retailer").first()).toBeVisible();
  await expect(page.getByText("Quote subtotal")).toBeVisible();
  await expect(page.getByText("₹3,020")).toBeVisible();
  await page.getByRole("button", { name: /Approve quote/ }).click();
  await expect(page.getByText(/no customer message is sent/i)).toBeVisible();
  await page.getByRole("button", { name: "Follow-ups" }).click();
  await expect(page.getByText("Follow up with Browser Test Retailer")).toBeVisible();
  await page.screenshot({ path: "test-results/quoteflow-desktop.png", fullPage: true });
});

test("stock shortage stays in review and cannot be approved", async ({ page, isMobile }) => {
  test.skip(isMobile, "Review boundary runs in desktop project");
  await page.getByPlaceholder(/Paste the retailer/).fill("Need 30 ceiling fans");
  await page.getByRole("button", { name: /Process enquiry/ }).click();
  await expect(page.getByText("Only 24 available")).toBeVisible();
  await expect(page.getByRole("button", { name: /Approve quote/ })).toBeDisabled();
});

test("mobile operator can prepare, approve, and queue a follow-up", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Mobile workflow runs in mobile project");
  await page.getByRole("textbox", { name: "RETAILER", exact: true }).fill("Mobile Test Retailer");
  await page.getByPlaceholder(/Paste the retailer/).fill("Need 2 LED bulbs and 1 ceiling fan");
  await page.getByRole("button", { name: /Process enquiry/ }).click();
  await expect(page.getByText("₹3,020")).toBeVisible();
  await page.getByRole("button", { name: /Approve quote/ }).click();
  await expect(page.getByText(/Approved in demo mode/)).toBeVisible();
  await page.getByRole("button", { name: "Follow-ups" }).click();
  await expect(page.getByText("Follow up with Mobile Test Retailer")).toBeVisible();
});

test("mobile viewport has no horizontal overflow", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Responsive check runs in mobile project");
  await expect(page.getByRole("heading", { name: "Enquiries", exact: true })).toBeVisible();
  const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.width);
  await page.screenshot({ path: "test-results/quoteflow-mobile.png", fullPage: true });
});
