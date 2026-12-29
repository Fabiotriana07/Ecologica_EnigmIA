import { expect, test, type Page } from "@playwright/test";

import { API_URL, expectNoHorizontalOverflow, login, loggedInPage } from "./helpers";

const PHONE = { width: 375, height: 812 };

async function tabUntil(page: Page, matches: () => Promise<boolean>, max = 40): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (await matches()) return;
    await page.keyboard.press("Tab");
  }
  throw new Error("No se llegó al elemento con Tab");
}

test.describe("móvil (375 px)", () => {
  test.use({ viewport: PHONE });

  test("detalle de una publicación", async ({ page }) => {
    const res = await page.request.get(`${API_URL}/api/v1/listings`, {
      params: { page_size: 1, sort: "recent" },
    });
    const item = ((await res.json()) as { items: { id: number; slug: string }[] }).items[0];
    await page.goto(`/p/${item.id}/${item.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalOverflow(page);
    // La acción principal queda a mano en la barra inferior (sin sesión lleva a ingresar).
    await expect(page.getByRole("link", { name: "Contactar", exact: true })).toBeVisible();
  });

  test("chat", async ({ browser }) => {
    const page = await loggedInPage(browser, "ana@demo.example.com", undefined, PHONE);
    await page.goto("/mensajes");
    await page.locator("a[href^='/mensajes/']").first().click();
    await expect(page.getByPlaceholder("Escribe un mensaje…")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expect(page.getByRole("link", { name: "Volver a la bandeja" })).toBeVisible();
  });
});

test("el paso 1 del asistente se completa solo con teclado", async ({ page }) => {
  await login(page, "ana@demo.example.com");
  await page.goto("/vender");
  const group = page.getByRole("radio", { name: "Refrigeración" });
  await group.focus();
  await page.keyboard.press("Enter");
  await expect(group).toHaveAttribute("aria-checked", "true");

  await tabUntil(page, async () =>
    page.evaluate(() => document.activeElement?.textContent?.trim() === "Neveras"),
  );
  await page.keyboard.press("Enter");

  const title = page.getByLabel("Título de la publicación");
  await tabUntil(page, async () => title.evaluate((el) => el === document.activeElement));
  await page.keyboard.type("Nevera Mabe 250 L con teclado");
  await page.keyboard.press("Enter");

  await expect(page.getByText("Estado del aparato")).toBeVisible();
});
