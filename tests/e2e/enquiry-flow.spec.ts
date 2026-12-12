import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const password = "testing-quote-flow-2026";
const csv = "sku,name,aliases,unit,price,stock\nBLB-9,LED Bulb 9W,bulbs,piece,85.50,20\nFAN-12,Ceiling Fan,fans,piece,2400,3";

async function emailLink(email: string, subject: string) {
  const mailpit = process.env.E2E_MAILPIT_URL;
  let messageId: string | undefined;
  await expect.poll(async () => {
    const response = await fetch(`${mailpit}/api/v1/messages?limit=50`);
    const { messages } = await response.json() as { messages: { ID: string; Subject: string; To: { Address: string }[] }[] };
    messageId = messages.find((item) => item.Subject === subject && item.To.some((recipient) => recipient.Address === email))?.ID;
    return Boolean(messageId);
  }, { timeout: 15_000 }).toBe(true);
  const response = await fetch(`${mailpit}/api/v1/message/${messageId}`);
  const { HTML } = await response.json() as { HTML: string };
  const link = /href="([^"]+)"/.exec(HTML)?.[1].replaceAll("&amp;", "&");
  expect(link).toBeTruthy();
  return link!;
}

async function workspace(page: Page, name: string) {
  const email = `operator-${randomUUID()}@example.com`;
  await page.goto("/login?mode=signup");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("status")).toContainText("Check your inbox");
  await page.goto(await emailLink(email, "Confirm your QuoteFlow email"));
  await expect(page.getByRole("heading", { name: "Create your workspace" })).toBeVisible();
  await page.getByLabel("Business name").fill(name);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("heading", { name: "Enquiries", exact: true })).toBeVisible();
  return email;
}

async function upload(page: Page, value = csv, count = 2) {
  await page.getByRole("link", { name: "Catalogue", exact: true }).click();
  await page.getByLabel("Upload catalogue CSV").setInputFiles({ name: "catalogue.csv", mimeType: "text/csv", buffer: Buffer.from(value) });
  await expect(page.getByRole("status").filter({ hasText: `Imported ${count} catalogue` })).toBeVisible();
}

async function capture(page: Page, message: string) {
  await page.getByRole("link", { name: "Enquiries", exact: true }).click();
  await page.getByRole("button", { name: "＋ New enquiry", exact: true }).click();
  await page.getByLabel("Retailer or company").fill("River Hardware");
  await page.getByLabel("Retailer message").fill(message);
  await page.getByRole("button", { name: "Capture enquiry" }).click();
  await expect(page.getByRole("heading", { name: "River Hardware" })).toBeVisible();
  return new URL(page.url()).searchParams.get("enquiry")!;
}

test("captures, reviews, prices, approves, shares, follows up, and persists a quote", async ({ page }) => {
  await workspace(page, "Northline Supply");
  await upload(page);
  await capture(page, "Need 12 bulbs and 4 fans");
  const detail = page.getByRole("region", { name: "Enquiry detail" });
  await expect(detail.getByText("Needs review", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Catalogue product 1", { exact: true })).toHaveValue("BLB-9 · LED Bulb 9W");
  await page.getByRole("button", { name: "Prepare quote" }).click();
  await expect(detail.getByRole("heading", { name: "Priced items" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve quote" })).toHaveCount(0);
  await expect(page.getByText(/confirm a quantity within available stock/i)).toBeVisible();
  await page.getByLabel("Quantity 2", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Prepare quote" }).click();
  await expect(detail.getByText("Quote ready", { exact: true })).toBeVisible();
  await expect(detail.getByText("₹5,826.00", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Approve quote" }).click();
  await expect(page.getByRole("link", { name: /Open WhatsApp/ })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);
  await expect(page.getByRole("button", { name: "Print or save PDF" })).toBeVisible();
  await page.getByRole("button", { name: "Record as shared" }).click();
  await expect(detail.getByText("Shared", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Follow-ups", exact: true }).click();
  await expect(page.getByRole("link", { name: "River Hardware" })).toBeVisible();
  await page.getByRole("button", { name: "Mark complete" }).click();
  await expect(page.getByText("No open follow-ups")).toBeVisible();
  await page.getByRole("link", { name: "Enquiries", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Enquiries", exact: true })).toBeVisible();
  await page.reload();
  await expect(detail.getByText("Follow-up completed", { exact: true })).toBeVisible();
  await expect(detail.getByText("₹5,826.00", { exact: true }).first()).toBeVisible();
});

test("rechecks changed pricing and keeps records private across workspaces", async ({ page, browser }) => {
  await workspace(page, "Indigo Wholesale");
  await upload(page);
  const id = await capture(page, "2 bulbs");
  await page.getByRole("button", { name: "Prepare quote" }).click();
  await expect(page.getByText("₹171.00").first()).toBeVisible();
  await upload(page, "sku,name,aliases,unit,price,stock\nBLB-9,LED Bulb 9W,bulbs,piece,90,20", 1);
  await page.goto(`/?enquiry=${id}`);
  await page.getByRole("button", { name: "Approve quote" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "catalogue changed" })).toBeVisible();
  await page.getByRole("button", { name: "Prepare quote" }).click();
  await expect(page.getByText("₹180.00").first()).toBeVisible();

  const other = await browser.newPage();
  try {
    const email = await workspace(other, "Another Wholesale");
    const direct = createClient(process.env.E2E_SUPABASE_URL!, process.env.E2E_SUPABASE_KEY!);
    expect((await direct.auth.signInWithPassword({ email, password })).error).toBeNull();
    const { data: visible } = await direct.from("enquiries").select("id").eq("id", id);
    expect(visible).toEqual([]);
    expect((await direct.from("quotes").update({ subtotal: 1 }).eq("enquiry_id", id)).error).toBeTruthy();
    const api = await other.request.post(`/api/enquiries/${id}`, { data: { action: "approve", revision: 2 } });
    expect(api.status()).toBe(404);
    await other.goto(`/?enquiry=${id}`);
    await expect(other.getByRole("heading", { name: "River Hardware" })).toHaveCount(0);
  } finally { await other.close(); }

  const denied = await page.request.post("/api/speech/transcribe", { headers: { Origin: "https://unrelated.example" } });
  expect(denied.status()).toBe(403);
});

test("recovers an account through an email link and the new password", async ({ page, browser }) => {
  const email = await workspace(page, "Harbor Wholesale");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText("password reset link");

  const fresh = await browser.newPage();
  try {
    await fresh.goto(await emailLink(email, "Reset your QuoteFlow password"));
    await expect(fresh.getByRole("heading", { name: "Set a new password" })).toBeVisible();
    await fresh.getByLabel("Password").fill("replacement-secure-password");
    await fresh.getByRole("button", { name: "Save password" }).click();
    await expect(fresh.getByRole("heading", { name: "Enquiries" })).toBeVisible();
    await fresh.getByRole("button", { name: "Sign out" }).click();
    await fresh.getByLabel("Work email").fill(email);
    await fresh.getByLabel("Password").fill("replacement-secure-password");
    await fresh.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(fresh.getByRole("heading", { name: "Enquiries" })).toBeVisible();
  } finally { await fresh.close(); }
});
