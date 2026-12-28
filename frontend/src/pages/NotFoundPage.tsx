import { Compass } from "lucide-react";
import { Link } from "react-router";

import { EmptyState } from "@/components/common/States";
import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <div className="container-page py-16">
      <title>Página no encontrada · Ecológica</title>
      <EmptyState
        icon={Compass}
        title="No encontramos esta página"
        description="Puede que el enlace esté mal escrito o que la publicación ya no exista."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link to="/explorar">Explorar publicaciones</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/">Ir al inicio</Link>
            </Button>
          </div>
        }
      />
    </div>
  );
}
