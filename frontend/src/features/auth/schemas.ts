import { z } from "zod";

const email = z
  .string()
  .trim()
  .min(1, "Ingresa tu correo.")
  .max(254, "Debe tener máximo 254 caracteres.")
  .pipe(z.email("Ingresa un correo válido."));

export const passwordRules = [
  { id: "length", label: "Al menos 8 caracteres", test: (v: string) => v.length >= 8 },
  { id: "letter", label: "Una letra", test: (v: string) => /[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(v) },
  { id: "number", label: "Un número", test: (v: string) => /\d/.test(v) },
] as const;

export const newPassword = z
  .string()
  .max(128, "Debe tener máximo 128 caracteres.")
  .refine((v) => passwordRules.every((r) => r.test(v)), {
    message: "Usa al menos 8 caracteres, con letras y números.",
  });

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Ingresa tu contraseña.").max(128),
});

export const registerSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Escribe tu nombre (al menos 2 caracteres).")
    .max(80, "Debe tener máximo 80 caracteres."),
  email,
  password: newPassword,
});

export const forgotSchema = z.object({ email });

export const resetSchema = z
  .object({
    new_password: newPassword,
    confirm: z.string(),
  })
  .refine((d) => d.new_password === d.confirm, {
    message: "Las contraseñas no coinciden.",
    path: ["confirm"],
  });

export const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, "Ingresa tu contraseña actual."),
    new_password: newPassword,
    confirm: z.string(),
  })
  .refine((d) => d.new_password === d.confirm, {
    message: "Las contraseñas no coinciden.",
    path: ["confirm"],
  });

export const profileSchema = z.object({
  full_name: z.string().trim().min(2, "Al menos 2 caracteres.").max(80, "Máximo 80 caracteres."),
  display_name: z.string().trim().min(2, "Al menos 2 caracteres.").max(30, "Máximo 30 caracteres."),
  phone: z
    .string()
    .trim()
    .max(20, "Máximo 20 caracteres.")
    .refine((v) => !v || v.replace(/\D/g, "").length >= 10, {
      message: "Ingresa un número de celular válido, por ejemplo 300 123 4567.",
    }),
  show_whatsapp: z.boolean(),
  bio: z.string().max(300, "Máximo 300 caracteres."),
});

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
export type ForgotValues = z.infer<typeof forgotSchema>;
export type ResetValues = z.infer<typeof resetSchema>;
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
export type ProfileValues = z.infer<typeof profileSchema>;
