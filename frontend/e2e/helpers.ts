import { expect, type APIRequestContext, type Browser, type Page } from "@playwright/test";

/** Backend del E2E (ver playwright.config.ts). */
export const API_URL = "http://127.0.0.1:8001";
export const DEMO_PASSWORD = "Demo1234!";

export function uniqueEmail(prefix: string): string {
  const salt = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return `${prefix}.${salt}@e2e.example.com`;
}

/**
 * Ruta de un producto a la venta con varias unidades, para que comprarlo en una prueba no lo
 * agote para las siguientes.
 */
export async function firstProductPath(request: APIRequestContext): Promise<string> {
  const res = await request.get(`${API_URL}/api/v1/products`, {
    params: { in_stock: true, page_size: 40, sort: "recent" },
  });
  const items = ((await res.json()) as { items: { id: number; slug: string; stock: number }[] })
    .items;
  const item = items.find((p) => p.stock >= 3) ?? items[0];
  if (!item) throw new Error("No hay productos a la venta en la semilla");
  return `/p/${item.id}/${item.slug}`;
}

/** Abre una sesión nueva (contexto aislado) e ingresa con esa cuenta. */
export async function loggedInPage(
  browser: Browser,
  email: string,
  password = DEMO_PASSWORD,
  viewport?: { width: number; height: number },
): Promise<Page> {
  const context = await browser.newContext(viewport ? { viewport } : {});
  const page = await context.newPage();
  await login(page, email, password);
  return page;
}

export async function login(page: Page, email: string, password = DEMO_PASSWORD): Promise<void> {
  await page.goto("/ingresar");
  const form = page.locator("main form");
  await form.getByLabel("Correo").fill(email);
  await form.getByLabel("Contraseña", { exact: true }).fill(password);
  await form.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).not.toHaveURL(/\/ingresar/);
}

/** Enlace de verificación tomado del buzón de pruebas del backend (solo con ENV=test). */
export async function verificationPath(request: APIRequestContext, email: string): Promise<string> {
  let text = "";
  await expect
    .poll(async () => {
      const res = await request.get(`${API_URL}/api/v1/testing/outbox`, { params: { to: email } });
      const emails = (await res.json()) as { text: string }[];
      text = emails.at(-1)?.text ?? "";
      return text;
    })
    .toContain("/verificar?token=");
  const match = /\/verificar\?token=[\w-]+/.exec(text);
  if (!match) throw new Error("No llegó el correo de verificación");
  return match[0];
}

/** Una foto JPEG generada en el navegador, para subir sin archivos de prueba en el repo. */
export async function makePhoto(page: Page, color: string, label: string) {
  const base64 = await page.evaluate(
    async ([fill, text]) => {
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 900;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("sin canvas");
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 110px sans-serif";
      ctx.fillText(text, 90, 480);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/jpeg", 0.85),
      );
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary);
    },
    [color, label] as const,
  );
  return { name: `${label}.jpg`, mimeType: "image/jpeg", buffer: Buffer.from(base64, "base64") };
}

/** La página no se desborda a lo ancho (útil en 375 px). */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, "la página no debe desbordarse a lo ancho").toBeLessThanOrEqual(1);
}
