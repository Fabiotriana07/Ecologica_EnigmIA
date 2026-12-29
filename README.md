# Ecológica

Marketplace para comprar y vender electrodomésticos y aparatos electrónicos de segunda mano en
Colombia: televisores, lavadoras, neveras, computadores, celulares y sus repuestos.

- **Frontend:** React 19 + TypeScript + Vite, Tailwind CSS v4, shadcn/ui, TanStack Query,
  React Router 7, React Hook Form + Zod.
- **Backend:** FastAPI + SQLAlchemy 2 + SQLite (WAL + FTS5), Alembic, Pillow, Argon2.
- La especificación completa y el registro de decisiones están en
  [ESPECIFICACION.md](ESPECIFICACION.md).

## Qué incluye

- Registro con verificación de correo, sesiones con rotación de tokens y cierre de sesión en todos
  los dispositivos.
- Publicar en un asistente de 5 pasos: categoría, ficha técnica según el tipo de aparato, de 1 a 10
  fotos (se reducen en el navegador y se les quita el EXIF), precio, ciudad y entrega.
- Explorar y buscar con texto completo (sin tildes, con sinónimos como «tv» → «televisor»),
  filtros por ciudad, precio, estado y ficha técnica, y orden por relevancia, precio o recientes.
- Favoritos, perfiles públicos con reputación e impacto ecológico (aparatos y kilos reutilizados).
- Mensajes entre comprador y vendedor, ofertas que vencen en 48 horas, reservas, ventas y reseñas
  mutuas; notificaciones en la campana.
- Moderación: reportes de publicaciones, perfiles, mensajes y reseñas; panel `/admin` con métricas,
  cola de reportes, publicaciones, usuarios, editor de categorías y registro de auditoría.
- Páginas de ayuda, términos y privacidad (provisionales, ver más abajo), diseño responsive y
  accesible (axe sin violaciones serias en las páginas principales).

## Requisitos

- Python 3.12+ y [uv](https://docs.astral.sh/uv/). Si `uv` no queda en el PATH, instálalo con
  `python -m pip install --user uv` y usa `python -m uv` en lugar de `uv`.
- Node.js 22 o superior y npm.

> **Ojo con OneDrive.** Este proyecto está dentro de una carpeta sincronizada. La sincronización
> puede bloquear la base SQLite (`app.db`, `app.db-wal`, `app.db-shm`) y volver muy lentas
> `node_modules` y `.venv`. Lo recomendado es mover el repositorio a una carpeta no sincronizada
> (por ejemplo `C:\dev\ecologica`) o, como mínimo, apuntar `DATABASE_URL` y `MEDIA_DIR` a una.

## Puesta en marcha (PowerShell)

### Backend

```powershell
cd backend
uv sync
Copy-Item .env.example .env        # pon un SECRET_KEY largo y aleatorio y un ADMIN_PASSWORD
uv run alembic upgrade head
uv run python -m scripts.seed      # datos demo; --reset borra y recrea la base
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000
```

La documentación interactiva de la API queda en <http://127.0.0.1:8000/docs>. En Windows conviene
correr Uvicorn sin `--reload` (el recargador a veces se queda sirviendo código viejo).

### Frontend

```powershell
cd frontend
npm install
npm run dev                        # http://127.0.0.1:5173 (proxy de /api y /media al backend)
npm run gen:api                    # con el backend corriendo: regenera src/types/api.d.ts
```

## Cuentas demo (solo desarrollo)

| Cuenta | Contraseña | Para qué |
|---|---|---|
| `admin@example.com` | el `ADMIN_PASSWORD` de tu `.env` | Panel de administración en `/admin` |
| `ana@demo.example.com` | `Demo1234!` | Vendedora con ofertas pendientes y mensajes sin leer |
| `carlos@demo.example.com` | `Demo1234!` | Comprador con conversaciones y ofertas |
| `lucia@demo.example.com` | `Demo1234!` | Tiene un mensaje sospechoso reportado en su bandeja |
| `jorge@`, `valentina@`, `andres@demo.example.com` | `Demo1234!` | Otras personas demo |

La semilla crea 51 publicaciones con fotos generadas, 11 conversaciones, ofertas pendientes y
rechazadas, 6 ventas con reseñas y 3 reportes abiertos para probar la moderación. Los correos (por
ejemplo, el de verificación) se imprimen en la consola del backend mientras `EMAIL_BACKEND=console`.

## Calidad

```powershell
cd backend
uv run ruff check .
uv run ruff format --check .
uv run mypy app
uv run pytest

cd ..\frontend
npm run lint
npm run format:check
npm run typecheck
npm test
npm run e2e                        # Playwright: ver abajo
```

### Pruebas E2E

`npm run e2e` levanta su propio backend en el puerto 8001 con una base aparte
(`backend/data/e2e.db`, recreada con la semilla en cada corrida) y Vite en el 5174, así que no toca
tu base de desarrollo y puede correr con los servidores de desarrollo abiertos. Cubre el recorrido
completo (registro → verificación → publicar con fotos → buscar → contactar y ofertar → aceptar →
marcar vendida → reseñas mutuas), auditoría de accesibilidad con axe, vistas móviles (375 px) del
detalle y del chat, y el primer paso del asistente usando solo el teclado.

La primera vez instala el navegador con `npx playwright install chromium`. Si `uv` no está en el
PATH: `$env:UV_CMD = "python -m uv"; npm run e2e`.

El CI (`.github/workflows/ci.yml`) corre backend y frontend en cada push y pull request; el E2E se
ejecuta a mano (`workflow_dispatch`) o cada noche.

## Copias de seguridad

```powershell
cd backend
uv run python -m scripts.backup                         # a backend/backups/AAAAMMDD-HHMMSS
uv run python -m scripts.backup --dest D:\copias --keep 14
```

Copia la base con la API de backup de SQLite (funciona con el servidor encendido), verifica su
integridad, empaqueta la carpeta de fotos en un `.zip` y conserva solo las últimas copias. Se puede
programar a diario con el Programador de tareas de Windows.

## Antes de producción

- **Textos legales:** los términos y la política de privacidad son provisionales (buscar
  `TODO legal` en el código). Los debe revisar un abogado, completar los datos del responsable del
  tratamiento (Ley 1581 de 2012) y reemplazar el correo de contacto en `src/lib/constants.ts`.
- `ENV=production`, un `SECRET_KEY` propio, `EMAIL_BACKEND=smtp` con un proveedor de correo real y
  `FRONTEND_ORIGIN` con el dominio final. La app se niega a arrancar en producción con la clave de
  ejemplo.
- Servir con Uvicorn (un solo worker, por SQLite) detrás de Caddy o Nginx con HTTPS, que también
  sirva `frontend/dist` y `/media`. Detalles en la sección 15.6 de la especificación.
- Validar los pesos de referencia de cada categoría (se editan en `/admin/categorias`): alimentan el
  contador de impacto.

## Estructura

```
backend/
  app/
    api/v1/     routers delgados (auth, listings, conversations, admin…)
    services/   reglas de negocio
    models/     SQLAlchemy        schemas/  Pydantic
    seed/       datos demo        jobs/     tareas programadas
  alembic/      migraciones (la búsqueda FTS5 está en SQL manual)
  scripts/      seed.py, backup.py
  tests/        pytest sobre una copia de la BD migrada por prueba
frontend/
  src/
    pages/      una carpeta por sección        features/  lógica por dominio (api, componentes)
    components/ ui (shadcn) y comunes          lib/       cliente de API, formatos, utilidades
  e2e/          pruebas de Playwright
```
