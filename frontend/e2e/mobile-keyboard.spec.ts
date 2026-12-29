import { expect, test } from "@playwright/test";

import { expectNoHorizontalOverflow, firstProductPath, loggedInPage } from "./helpers";

const PHONE = { width: 375, height: 812 };

test.describe("móvil (375 px)", () => {
  test.use({ viewport: PHONE });

  test("inicio y menú lateral", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Promociones" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalOverflow(page);
    await expect(page.getByRole("navigation", { name: "Navegación principal" })).toBeVisible();
    await page.getByRole("button", { name: "Abrir menú" }).click();
    const menu = page.getByRole("dialog");
    await menu.getByText("Refrigeración").click();
    await menu.getByRole("link", { name: "Neveras" }).click();
    await expect(page).toHaveURL(/\/categoria\/neveras$/);
    await expect(page.getByRole("heading", { level: 1, name: "Neveras" })).toBeVisible();
  });

  test("ficha del producto con la compra a mano", async ({ page, request }) => {
    await page.goto(await firstProductPath(request));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalOverflow(page);
    // La barra inferior de compra queda visible sin desplazarse.
    await expect(page.getByRole("button", { name: "Agregar", exact: true })).toBeInViewport();
  });

  test("carrito y pago", async ({ browser, request }) => {
    const page = await loggedInPage(browser, "ana@demo.example.com", undefined, PHONE);
    await page.goto(await firstProductPath(request));
    await page.getByRole("button", { name: "Comprar ahora" }).click();
    await expect(page.getByRole("heading", { name: "Tu carrito" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.getByRole("button", { name: /Continuar con la compra/ }).click();
    await expect(page.getByRole("heading", { name: "Finalizar compra" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalOverflow(page);
  });

  test("detalle de un pedido", async ({ browser }) => {
    const page = await loggedInPage(browser, "ana@demo.example.com", undefined, PHONE);
    await page.goto("/cuenta/pedidos");
    await page.locator("main a[href^='/cuenta/pedidos/']").first().click();
    await expect(page.getByRole("heading", { name: "Productos" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("chat con la tienda", async ({ browser }) => {
    const page = await loggedInPage(browser, "valentina@demo.example.com", undefined, PHONE);
    await page.goto("/mensajes");
    await page.locator("a[href^='/mensajes/']").first().click();
    await expect(page.getByPlaceholder("Escribe un mensaje…")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expect(page.getByRole("link", { name: "Volver a la bandeja" })).toBeVisible();
  });
});

test("de la ficha al carrito solo con teclado", async ({ page, request }) => {
  await page.goto(await firstProductPath(request));
  const buy = page.getByRole("button", { name: "Comprar ahora" });
  await expect(buy).toBeVisible();
  for (let i = 0; i < 80; i++) {
    if (await buy.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(buy).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/carrito$/);
  await expect(page.getByRole("button", { name: /Continuar con la compra/ })).toBeEnabled();
});
