import { expect, test } from "@playwright/test";

import { loggedInPage, makePhoto, uniqueEmail, verificationPath } from "./helpers";

test("recorrido completo: registro, publicar, buscar, ofertar, vender y calificar", async ({
  browser,
  request,
}) => {
  const sellerEmail = uniqueEmail("vende");
  const tag = `E2E${Date.now().toString().slice(-7)}`;
  const title = `Lavadora Haceb 18 kg ${tag}`;

  // 1) Registro
  const sellerContext = await browser.newContext();
  const seller = await sellerContext.newPage();
  await seller.goto("/registro");
  const register = seller.locator("main form");
  await register.getByLabel("Nombre completo").fill("Paula Vendedora");
  await register.getByLabel("Correo").fill(sellerEmail);
  await register.getByLabel("Contraseña", { exact: true }).fill("Segura123");
  await register.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(seller).not.toHaveURL(/\/registro/);

  // 2) Verificación con el enlace del correo
  await seller.goto(await verificationPath(request, sellerEmail));
  await expect(seller.getByRole("heading", { name: "¡Correo confirmado!" })).toBeVisible();

  // 3) Publicar con fotos
  await seller.goto("/vender");
  const next = seller.locator("main form button[type=submit]");
  await expect(seller.getByText("¿Qué vas a vender?")).toBeVisible();
  await seller.getByRole("radio", { name: "Lavado y secado" }).click();
  await seller.getByRole("button", { name: "Lavadoras", exact: true }).click();
  await seller.getByLabel("Título de la publicación").fill(title);
  await next.click();

  await expect(seller.getByText("Estado del aparato")).toBeVisible();
  await seller.getByText("Buen estado", { exact: true }).click();
  await seller.getByText("Funciona perfectamente", { exact: true }).click();
  await seller.locator("main input[inputmode=decimal]").first().fill("18");
  await seller.getByRole("button", { name: "Carga superior" }).click();
  await seller.getByRole("textbox", { name: /^Marca/ }).fill("Haceb");
  await seller
    .getByRole("textbox", { name: /^Descripción/ })
    .fill("La usé tres años, lava y centrifuga perfecto. La vendo porque me mudé.");
  await next.click();

  await expect(seller.getByText("Fotos que ayudan a vender")).toBeVisible();
  const photos = [
    await makePhoto(seller, "#2f6f8f", "Frente"),
    await makePhoto(seller, "#8f5b2f", "Lado"),
  ];
  await seller.locator("main input[type=file]").setInputFiles(photos);
  await expect(seller.getByRole("button", { name: "Borrar la foto 2" })).toBeVisible({
    timeout: 30_000,
  });
  await next.click();

  await expect(seller.getByText("¿Cuánto pides?")).toBeVisible();
  await seller.getByLabel("¿Cuánto pides?").fill("650000");
  await seller.getByRole("switch", { name: "El precio es negociable" }).click();
  await seller.getByRole("combobox", { name: "Ciudad" }).click();
  await seller.locator("[cmdk-input]").pressSequentially("medel", { delay: 30 });
  await seller
    .getByRole("option", { name: /Medellín/ })
    .first()
    .click();
  await seller.getByRole("button", { name: "Recoger en el sitio" }).click();
  await next.click();

  await expect(seller.getByText("Revisa y publica")).toBeVisible();
  await next.click();
  await expect(seller.getByText("¡Tu publicación está activa!")).toBeVisible();

  // 4) Otra persona la encuentra con la búsqueda
  const buyer = await loggedInPage(browser, "carlos@demo.example.com");
  await buyer.goto(`/explorar?q=${tag}`);
  await buyer
    .getByRole("link", { name: new RegExp(tag) })
    .first()
    .click();
  await expect(buyer.getByRole("heading", { level: 1, name: title })).toBeVisible();

  // 5) La contacta y hace una oferta
  await buyer.getByRole("button", { name: "Escribir al vendedor" }).click();
  await buyer.getByLabel("Tu mensaje").fill("Hola, ¿sigue disponible? La puedo recoger el sábado.");
  await buyer.getByRole("button", { name: "Enviar mensaje" }).click();
  await expect(buyer).toHaveURL(/\/mensajes\/\d+/);
  await buyer.getByRole("button", { name: /Hacer oferta/ }).click();
  await buyer.getByLabel("Tu oferta").fill("600000");
  await buyer.getByRole("button", { name: "Enviar oferta" }).click();
  await expect(buyer.getByText("Enviamos tu oferta")).toBeVisible();

  // 6) Quien vende acepta la oferta: queda reservada
  await seller.goto("/mensajes");
  await seller.locator("a[href^='/mensajes/']").first().click();
  await seller.getByRole("button", { name: "Aceptar" }).click();
  await expect(seller.getByText(/Aceptaste la oferta/)).toBeVisible();
  await expect(seller.getByText("Reservada").first()).toBeVisible();

  // 7) La marca como vendida desde la conversación
  await seller.getByRole("button", { name: "Más acciones" }).click();
  await seller.getByRole("menuitem", { name: /Marcar como vendida a/ }).click();
  await seller.getByRole("button", { name: "Confirmar venta" }).click();
  await expect(seller.getByText("¡Venta registrada!")).toBeVisible();
  await seller.getByRole("button", { name: "Listo" }).click();

  // 8) Reseñas mutuas
  await buyer.goto("/cuenta/compras");
  await buyer.getByRole("button", { name: "Calificar" }).first().click();
  await buyer.getByRole("radio", { name: /5 estrellas/ }).click();
  await buyer.locator("[role=dialog] textarea").fill("Todo tal cual la publicación.");
  await buyer.getByRole("button", { name: "Enviar reseña" }).click();
  await expect(buyer.getByText("Tu calificación").first()).toBeVisible();

  await seller.goto("/cuenta/ventas");
  await seller.getByRole("button", { name: "Calificar" }).first().click();
  await seller.getByRole("radio", { name: /4 estrellas/ }).click();
  await seller.getByRole("button", { name: "Enviar reseña" }).click();
  await expect(seller.getByText("Tu calificación").first()).toBeVisible();

  // La publicación vendida ya no aparece en la búsqueda
  await buyer.goto(`/explorar?q=${tag}`);
  await expect(buyer.getByRole("link", { name: new RegExp(tag) })).toHaveCount(0);
});
