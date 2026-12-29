import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { API_URL, login } from "./helpers";

async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 5).map((n) => n.target.join(" ")),
    }));
}

async function firstListingPath(page: Page): Promise<string> {
  const res = await page.request.get(`${API_URL}/api/v1/listings`, {
    params: { page_size: 1, sort: "recent" },
  });
  const item = ((await res.json()) as { items: { id: number; slug: string }[] }).items[0];
  return `/p/${item.id}/${item.slug}`;
}

test.describe("accesibilidad (axe, sin violaciones serias)", () => {
  test("inicio", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("explorar", async ({ page }) => {
    await page.goto("/explorar");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("detalle", async ({ page }) => {
    await page.goto(await firstListingPath(page));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("vender", async ({ page }) => {
    await login(page, "ana@demo.example.com");
    await page.goto("/vender");
    await expect(page.getByText("¿Qué vas a vender?")).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("ayuda", async ({ page }) => {
    await page.goto("/ayuda/como-funciona");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });
});
