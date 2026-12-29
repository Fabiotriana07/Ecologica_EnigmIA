const MAX_SIDE = 2560;
export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_FILE_MB = 8;

/**
 * Reduce en el navegador las fotos de más de 2560 px (JPEG 0,9) para que la subida desde el
 * celular sea rápida. Si algo falla, devuelve el archivo original (el backend valida igual).
 */
export async function downscaleImage(file: File): Promise<{ blob: Blob; name: string }> {
  if (typeof createImageBitmap !== "function") return { blob: file, name: file.name };
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const { width, height } = bitmap;
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
    if (scale === 1 && file.size < 3 * 1024 * 1024) {
      bitmap.close();
      return { blob: file, name: file.name };
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return { blob: file, name: file.name };
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9),
    );
    if (!blob) return { blob: file, name: file.name };
    return { blob, name: file.name.replace(/\.\w+$/, "") + ".jpg" };
  } catch {
    return { blob: file, name: file.name };
  }
}

export function validateFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
    return "Usa fotos JPG, PNG o WebP.";
  }
  if (file.size > 25 * 1024 * 1024) return "La foto es demasiado pesada.";
  return null;
}
