import { expect, test } from "@playwright/test";

import {
  firstProductPath,
  loggedInPage,
  makePhoto,
  uniqueEmail,
  verificationPath,
} from "./helpers";

const ADMIN = ["admin@example.com", "Admin12345!"] as const;

test("compra completa: registro, carrito, pago, rastreo, despacho y reseña", async ({
  browser,
  request,
}) => {
  const email = uniqueEmail("compra");

  // 1) Registro y verificación del correo
  const customer = await (await browser.newContext()).newPage();
  await customer.goto("/registro");
  const register = customer.locator("main form");
  await register.getByLabel("Nombre completo").fill("Paula Compradora");
  await register.getByLabel("Correo").fill(email);
  await register.getByLabel("Contraseña", { exact: true }).fill("Segura123");
  await register.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(customer).not.toHaveURL(/\/registro/);
  await customer.goto(await verificationPath(request, email));
  await expect(customer.getByRole("heading", { name: "¡Correo confirmado!" })).toBeVisible();

  // 2) Elige un producto disponible y lo compra
  const productPath = await firstProductPath(request);
  await customer.goto(productPath);
  const heading = customer.getByRole("heading", { level: 1 });
  await expect(heading).toBeVisible();
  const title = (await heading.textContent())?.trim() ?? "";
  await customer.getByRole("button", { name: "Comprar ahora" }).click();
  await expect(customer).toHaveURL(/\/carrito$/);
  await expect(customer.getByRole("heading", { name: "Tu carrito" })).toBeVisible();
  await expect(customer.getByText(title).first()).toBeVisible();
  await customer.getByRole("button", { name: /Continuar con la compra/ }).click();

  // 3) Dirección de entrega (primera compra: formulario)
  await expect(customer.getByRole("heading", { name: "Finalizar compra" })).toBeVisible();
  await customer.getByLabel("Celular de contacto").fill("3001234567");
  await customer.getByRole("combobox", { name: "Ciudad" }).click();
  await customer.locator("[cmdk-input]").pressSequentially("medel", { delay: 30 });
  await customer
    .getByRole("option", { name: /Medellín/ })
    .first()
    .click();
  await customer.getByLabel("Dirección", { exact: true }).fill("Cra. 43A # 12-30");
  await customer.getByRole("button", { name: "Usar esta dirección" }).click();
  await expect(customer.getByText(/Envío \$\s?18\.000/)).toBeVisible();

  // 4) Paga en la pasarela simulada
  await customer.getByRole("button", { name: /^Pagar/ }).click();
  await expect(customer).toHaveURL(/\/pago-simulado/);
  await customer.getByRole("button", { name: "Aprobar pago" }).click();
  await expect(customer.getByRole("heading", { name: "¡Pago aprobado!" })).toBeVisible();
  await customer.getByRole("link", { name: "Ver mi pedido" }).click();
  await expect(customer).toHaveURL(/\/cuenta\/pedidos\/[A-Z0-9-]+$/);
  const code = customer.url().split("/").pop() ?? "";
  await expect(customer.getByText("Pagado").first()).toBeVisible();

  // 5) Rastreo sin sesión con código y correo
  const guest = await (await browser.newContext()).newPage();
  await guest.goto("/rastrear");
  await guest.getByLabel("Código del pedido").fill(code);
  await guest.locator("main").getByLabel("Correo", { exact: true }).fill(email);
  await guest.getByRole("button", { name: "Rastrear", exact: true }).click();
  await expect(guest.getByRole("heading", { name: `Pedido ${code}` })).toBeVisible();

  // 6) La tienda lo alista, lo despacha y lo entrega
  const admin = await loggedInPage(browser, ...ADMIN);
  await admin.goto(`/admin/pedidos/${code}`);
  await admin.getByRole("button", { name: "Alistar" }).click();
  await expect(admin.getByText("Pedido en preparación").first()).toBeVisible();
  await admin.getByRole("button", { name: "Enviar", exact: true }).click();
  const ship = admin.getByRole("dialog");
  await ship.getByLabel("Transportadora").fill("Servientrega");
  await ship.getByLabel("Número de guía").fill("SV123456");
  await ship.getByRole("button", { name: "Marcar como enviado" }).click();
  await expect(admin.getByText(/Pedido marcado como enviado/)).toBeVisible();
  await admin.getByRole("button", { name: "Marcar entregado" }).click();
  await expect(admin.getByText("Pedido entregado").first()).toBeVisible();

  // El rastreo público ya muestra la guía
  await guest.getByRole("button", { name: "Rastrear", exact: true }).click();
  await expect(guest.getByText(/guía SV123456/).first()).toBeVisible();

  // 7) El cliente califica lo que recibió
  await customer.reload();
  await customer.getByRole("button", { name: "Calificar" }).click();
  const dialog = customer.getByRole("dialog");
  await dialog.getByRole("radio", { name: /^5 estrellas/ }).click();
  await dialog.getByLabel("Comentario").fill("Llegó rápido y funciona perfecto.");
  await dialog.getByRole("button", { name: "Publicar opinión" }).click();
  await expect(customer.getByText("¡Gracias por tu opinión!")).toBeVisible();
  await expect(customer.getByText("Tu opinión:")).toBeVisible();

  // La opinión aparece en la ficha del producto
  await customer.goto(productPath);
  await expect(customer.getByText("Llegó rápido y funciona perfecto.")).toBeVisible();
});

test("la tienda crea un producto con fotos, lo publica y aparece en el catálogo", async ({
  browser,
}) => {
  const tag = `E2E${Date.now().toString().slice(-7)}`;
  const title = `Microondas Samsung 23 L ${tag}`;
  const admin = await loggedInPage(browser, ...ADMIN);

  await admin.goto("/admin/productos/nuevo");
  await admin.getByRole("combobox", { name: "Categoría" }).click();
  await admin.getByRole("option", { name: "Microondas", exact: true }).click();
  await admin.getByLabel("Nombre").fill(title);
  await admin.getByRole("button", { name: "Crear borrador" }).click();
  await expect(admin).toHaveURL(/\/admin\/productos\/\d+$/);
  await expect(admin.getByText("Para publicarlo falta:")).toBeVisible();

  await admin
    .getByRole("textbox", { name: "Descripción" })
    .fill("Microondas nuevo en caja, con garantía de fábrica y plato giratorio de 28 cm.");
  await admin.getByText("Nuevo", { exact: true }).click();
  await admin.getByLabel("Precio de venta").fill("389000");
  await admin.getByLabel("Inventario").fill("4");
  await admin.getByLabel("Garantía (meses)").fill("12");
  await admin
    .locator("main input[type=file]")
    .setInputFiles([await makePhoto(admin, "#2f6f8f", "Frente")]);
  await expect(admin.getByRole("button", { name: "Borrar la foto 1" })).toBeVisible({
    timeout: 30_000,
  });
  await admin.getByRole("button", { name: "Publicar" }).click();
  await expect(admin.getByText("¡Publicado! Ya está a la venta.")).toBeVisible();

  // Un visitante lo encuentra con la búsqueda
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/explorar?q=${tag}`);
  await guest
    .getByRole("link", { name: new RegExp(tag) })
    .first()
    .click();
  await expect(guest.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(
    guest.locator("li:visible", { hasText: "Garantía de 12 meses" }).first(),
  ).toBeVisible();
});

test("inicio: banner, ofertas y suscripción al boletín", async ({ page }) => {
  // Sin movimiento automático: el carrusel no cambia de diapositiva a mitad de la prueba.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const carousel = page.getByRole("region", { name: "Promociones" });
  await expect(carousel.getByRole("heading", { name: "Ofertas de temporada" })).toBeVisible();
  await carousel.getByRole("link", { name: /Ver ofertas/ }).click();
  await expect(page).toHaveURL(/on_sale=true/);
  await expect(page.getByRole("heading", { level: 1, name: "Ofertas" })).toBeVisible();
  await expect(page.getByText(/Ahorras/).first()).toBeVisible();

  const footer = page.locator("footer");
  await footer.getByLabel("Tu correo").fill("boletin.e2e@example.com");
  await footer.getByRole("button", { name: "Suscribirme" }).click();
  await expect(footer.getByRole("alert")).toContainText("Marca la casilla");
  await footer.getByRole("checkbox").click();
  await footer.getByRole("button", { name: "Suscribirme" }).click();
  await expect(footer.getByRole("status")).toContainText("Te enviaremos ofertas");
});

test("un cliente le pregunta a la tienda y el equipo responde", async ({ browser, request }) => {
  const customer = await loggedInPage(browser, "carlos@demo.example.com");
  await customer.goto(await firstProductPath(request));
  await customer.getByRole("button", { name: "Pregúntale a la tienda" }).click();
  const question = `¿Tienen garantía extendida? ${Date.now()}`;
  await customer.getByLabel("Tu mensaje").fill(question);
  await customer.getByRole("button", { name: "Enviar mensaje" }).click();
  await expect(customer).toHaveURL(/\/mensajes\/\d+$/);
  // Aparece en la bandeja y en la conversación; basta con la conversación (la última).
  await expect(customer.getByText(question).last()).toBeVisible();
  const conversationId = customer.url().split("/").pop() ?? "";

  const admin = await loggedInPage(browser, ...ADMIN);
  await admin.goto(`/admin/mensajes/${conversationId}`);
  await expect(admin.getByText(question).last()).toBeVisible();
  const answer = "Sí, puedes ampliarla a 12 meses.";
  await admin.getByPlaceholder("Escribe un mensaje…").fill(answer);
  await admin.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(admin.getByText(answer).last()).toBeVisible();

  await customer.reload();
  await expect(customer.getByText(answer).last()).toBeVisible();
});
