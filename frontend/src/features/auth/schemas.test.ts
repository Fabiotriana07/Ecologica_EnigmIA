import { describe, expect, it } from "vitest";

import { loginSchema, registerSchema, resetSchema } from "@/features/auth/schemas";

function firstError(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.success ? null : result.error?.issues[0]?.message;
}

describe("esquemas de autenticación", () => {
  it("registro válido: recorta espacios del nombre y del correo", () => {
    const parsed = registerSchema.parse({
      full_name: "  Ana María  ",
      email: "  ana@example.com ",
      password: "Segura123",
    });
    expect(parsed.full_name).toBe("Ana María");
    expect(parsed.email).toBe("ana@example.com");
  });

  it("la contraseña necesita 8 caracteres con letras y números", () => {
    for (const password of ["corta1", "soloLetras", "12345678"]) {
      const result = registerSchema.safeParse({
        full_name: "Ana",
        email: "ana@example.com",
        password,
      });
      expect(firstError(result)).toBe("Usa al menos 8 caracteres, con letras y números.");
    }
  });

  it("mensajes en español para correo vacío o inválido", () => {
    expect(firstError(loginSchema.safeParse({ email: "", password: "x" }))).toBe(
      "Ingresa tu correo.",
    );
    expect(firstError(loginSchema.safeParse({ email: "no-es-correo", password: "x" }))).toBe(
      "Ingresa un correo válido.",
    );
  });

  it("restablecer exige que las contraseñas coincidan", () => {
    const result = resetSchema.safeParse({ new_password: "Segura123", confirm: "Segura124" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      message: "Las contraseñas no coinciden.",
      path: ["confirm"],
    });
  });
});
