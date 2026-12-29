import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { firstProductPath, login } from "./helpers";

async function seriousViolations(page: Page) {
  // Espera a que terminen las animaciones de entrada (un diálogo a medio aparecer tiene los
  // colores atenuados y daría falsos problemas de contraste).
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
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

test.describe("accesibilidad (axe, sin violaciones serias)", () => {
  test("inicio", async ({ page }) => {
    await page.goto("/");
    // El h1 es solo para lectores de pantalla; lo visible es el carrusel de promociones.
    await expect(page.getByRole("heading", { level: 1 })).toBeAttached();
    await expect(page.getByRole("region", { name: "Promociones" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("explorar", async ({ page }) => {
    await page.goto("/explorar");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("ficha del producto", async ({ page, request }) => {
    await page.goto(await firstProductPath(request));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("carrito y pago", async ({ page, request }) => {
    await login(page, "ana@demo.example.com");
    await page.goto(await firstProductPath(request));
    await page.getByRole("button", { name: "Comprar ahora" }).click();
    await expect(page.getByRole("heading", { name: "Tu carrito" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await seriousViolations(page)).toEqual([]);

    await page.getByRole("button", { name: /Continuar con la compra/ }).click();
    await expect(page.getByRole("heading", { name: "Finalizar compra" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("mis pedidos", async ({ page }) => {
    await login(page, "ana@demo.example.com");
    await page.goto("/cuenta/pedidos");
    await expect(page.getByRole("heading", { name: "Mis pedidos" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("rastrear pedido", async ({ page }) => {
    await page.goto("/rastrear");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("panel: pedidos", async ({ page }) => {
    await login(page, "admin@example.com", "Admin12345!");
    await page.goto("/admin/pedidos");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("menú de categorías abierto", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Categorías" }).click();
    await expect(page.getByRole("navigation", { name: "Todas las categorías" })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("ofertas", async ({ page }) => {
    await page.goto("/ofertas");
    await expect(page.getByRole("heading", { level: 1, name: "Ofertas" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("panel: banners", async ({ page }) => {
    await login(page, "admin@example.com", "Admin12345!");
    await page.goto("/admin/banners");
    await expect(page.getByRole("heading", { level: 1, name: "Banners" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await seriousViolations(page)).toEqual([]);
    await page.getByRole("button", { name: "Nuevo banner" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("ayuda", async ({ page }) => {
    await page.goto("/ayuda/como-comprar");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });
});
