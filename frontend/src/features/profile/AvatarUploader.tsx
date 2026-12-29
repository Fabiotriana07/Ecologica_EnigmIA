import { Camera, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Spinner } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import { downscaleImage, validateFile } from "@/features/listings/wizard/image-resize";
import { api, errorMessage, uploadWithProgress } from "@/lib/api";
import type { UserMe } from "@/types";

export function AvatarUploader({ hasAvatar }: { hasAvatar: boolean }) {
  const { setUser } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    const problem = validateFile(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    setBusy(true);
    try {
      const { blob, name } = await downscaleImage(file);
      const form = new FormData();
      form.append("file", blob, name);
      const user = await uploadWithProgress<UserMe>("/users/me/avatar", form, undefined, "PUT");
      setUser(user);
      toast.success("Foto de perfil actualizada");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      setUser(await api<UserMe>("/users/me/avatar", { method: "DELETE" }));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex gap-2">
      <Button
        type="button"
        variant="outline"
        onClick={() => input.current?.click()}
        disabled={busy}
      >
        {busy ? <Spinner label="Subiendo" /> : <Camera aria-hidden="true" />}
        {hasAvatar ? "Cambiar foto" : "Subir foto"}
      </Button>
      {hasAvatar ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={remove}
          disabled={busy}
          aria-label="Quitar foto"
        >
          <Trash2 />
        </Button>
      ) : null}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-label="Elegir foto de perfil"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}
