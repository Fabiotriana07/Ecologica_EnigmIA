# Ecológica

Tienda en línea de electrodomésticos y aparatos electrónicos (nuevos, reacondicionados y de
segunda) en Colombia: televisores, lavadoras, neveras, computadores, celulares y repuestos. La
empresa vende; los clientes compran, pagan en línea, siguen su pedido y califican lo que reciben.

- **Frontend:** React 19 + TypeScript + Vite, Tailwind CSS v4, shadcn/ui, TanStack Query,
  React Router 7, React Hook Form + Zod.
- **Backend:** FastAPI + SQLAlchemy 2 + SQLite (WAL + FTS5), Alembic, Pillow, Argon2, httpx.
- **Pagos:** pasarela [Wompi](https://docs.wompi.co) (tarjeta, PSE, Nequi…) con Web Checkout,
  firma de integridad y eventos firmados. En desarrollo hay una pasarela simulada.
- La especificación completa y el registro de decisiones están en
  [ESPECIFICACION.md](ESPECIFICACION.md) (la sección «V2» describe el modelo de tienda).

## Qué incluye

**Para el cliente**

- Catálogo con búsqueda de texto completo (sin tildes, con sinónimos como «tv» → «televisor»),
  filtros por precio, estado, disponibilidad, garantía y ficha técnica; orden por relevancia,
  precio, novedad, popularidad o calificación.
- Ficha de producto con galería, precio antes/ahora, inventario, garantía, pestañas de
  descripción, ficha técnica y garantía, opiniones, productos similares, comparador (hasta 4) y
  cálculo del envío por ciudad.
- Carrito (se guarda en el navegador), checkout con direcciones guardadas, tarifa de envío por
  ciudad y pago en Wompi. El inventario se aparta 60 minutos mientras el cliente paga.
- Cuenta con historial de pedidos, línea de tiempo de cada pedido, reintento de pago, cancelación
  antes de pagar, direcciones, favoritos (avisos de baja de precio y de vuelta a inventario),
  reseñas de compras entregadas y chat con la tienda.
- Rastreo de pedidos sin iniciar sesión (código + correo) y correos en cada paso: pago aprobado,
  enviado, entregado o cancelado.
- Diseño de gran tienda: barra de promociones, menú grande con todas las categorías (panel lateral
  en el celular), banner rotativo en el inicio, carruseles de ofertas, destacados, más vendidos y
  novedades, página de ofertas (`/ofertas`, ordenada por mayor descuento) y pie de página con
  políticas, ayuda, medios de pago, redes y suscripción al boletín.
- Botón flotante de WhatsApp si se configura `VITE_WHATSAPP_NUMBER` (y redes sociales con
  `VITE_FACEBOOK_URL`, `VITE_INSTAGRAM_URL`, `VITE_TIKTOK_URL`, `VITE_YOUTUBE_URL`; ver
  `frontend/.env.example`).

**Para la tienda (`/admin`)**

- Resumen de ventas: ingresos de hoy, 7 y 30 días, ticket promedio, pedidos por alistar y por
  despachar, ingresos por día, unidades vendidas por categoría e inventario bajo.
- Pedidos: filtros por estado, alistar, despachar con transportadora y guía, marcar entregado,
  cancelar (devuelve el inventario), notas internas y alertas de pagos que requieren revisión.
- Productos: borradores, publicación con lista de lo que falta, inventario, precio antes, garantía,
  destacados, fotos (se reducen en el navegador y se les quita el EXIF) y ficha técnica según la
  categoría.
- Mensajes de clientes, clientes (con sus pedidos y lo que han comprado), reseñas (ocultar o
  mostrar), tarifas de envío por ciudad, editor de categorías y registro de auditoría.
- Banners del inicio: imagen (recomendado 1920 × 640 px), texto y botón opcionales sobre la
  imagen, enlace, orden y fechas de inicio y fin. Boletín: lista de suscriptores, borrar y
  descargar en CSV para la herramienta de correo.

Diseño responsive y accesible (axe sin violaciones serias en las páginas principales). Las páginas
de ayuda (cómo comprar, envíos, pagos, garantía, devoluciones), términos y privacidad son
provisionales; ver «Antes de producción».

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
| `admin@example.com` | el `ADMIN_PASSWORD` de tu `.env` | Panel de la tienda en `/admin` |
| `carlos@demo.example.com` | `Demo1234!` | Un pedido entregado y calificado, uno en camino, uno sin pagar y un chat sin responder |
| `ana@demo.example.com` | `Demo1234!` | Un pedido entregado con reseña y otro en preparación |
| `valentina@demo.example.com` | `Demo1234!` | Pedido entregado sin calificar y una pregunta ya respondida |
| `lucia@`, `jorge@`, `andres@demo.example.com` | `Demo1234!` | Otros clientes con pedidos en distintos estados |

La semilla crea 51 productos con fotos generadas (algunos nuevos, destacados o con descuento, dos
agotados, uno archivado y un borrador), 12 ciudades con envío, 11 pedidos en todos los estados con
sus pagos, 6 reseñas, 3 conversaciones con la tienda y 3 banners de demostración. Los correos (verificación, pedido pagado,
enviado…) se imprimen en la consola del backend mientras `EMAIL_BACKEND=console`.

### Probar una compra

1. Entra con una cuenta demo (o crea una), agrega productos al carrito y pulsa **Continuar con la
   compra**.
2. Elige o crea la dirección (debe ser una ciudad con envío, por ejemplo Bogotá o Medellín) y pulsa
   **Pagar**.
3. Con `PAYMENT_PROVIDER=simulated` se abre una pasarela de prueba: **Aprobar pago** o **Rechazar
   pago**. Luego verás el resultado y el pedido en **Mis pedidos**.
4. Como `admin@example.com`, en `/admin/pedidos` alista, despacha (transportadora y guía) y marca
   entregado. El cliente recibe las notificaciones y, al entregarse, puede calificar.
5. En `/rastrear` cualquiera puede ver el estado con el código del pedido y el correo.

## Pagos con Wompi

1. Crea la cuenta de comercio en <https://comercios.wompi.co> y copia, en la sección de
   desarrolladores del panel, la llave pública, la privada, el secreto de integridad y el de
   eventos.
2. En `backend/.env`:

   ```ini
   PAYMENT_PROVIDER=wompi
   WOMPI_PUBLIC_KEY=pub_test_...
   WOMPI_PRIVATE_KEY=prv_test_...
   WOMPI_INTEGRITY_SECRET=test_integrity_...
   WOMPI_EVENTS_SECRET=test_events_...
   ```

   Con llaves `pub_test_` se usa el sandbox (`sandbox.wompi.co`); con `pub_prod_` se cobra de
   verdad (`production.wompi.co`). En `ENV=production` la app exige `PAYMENT_PROVIDER=wompi` y las
   cuatro llaves.
3. En el panel de Wompi, configura la **URL de eventos** como
   `https://TU-DOMINIO/api/v1/payments/wompi/events`. El backend verifica el checksum de cada
   evento y es idempotente (Wompi reintenta hasta 3 veces). Además, al volver de la pasarela el
   frontend consulta la transacción, así que el pedido se confirma aunque el evento tarde.
4. Datos de prueba del sandbox: tarjeta `4242 4242 4242 4242` (aprobada) o
   `4111 1111 1111 1111` (rechazada), con cualquier fecha futura y CVC; Nequi `3991111111`
   (aprobada).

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
tu base de desarrollo y puede correr con los servidores de desarrollo abiertos. Cubre la compra
completa (registro → verificación → carrito → dirección → pago simulado → rastreo sin sesión →
alistar, despachar y entregar desde el panel → reseña), la creación y publicación de un producto con
fotos, el chat cliente–tienda, el banner y la página de ofertas, la suscripción al boletín,
auditoría de accesibilidad con axe (incluidos el menú de categorías y el panel de banners), vistas
móviles (375 px) con el menú lateral y la compra usando solo el teclado.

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

- **Textos legales:** los términos, la política de privacidad, garantía, envíos y devoluciones son
  provisionales (buscar `TODO legal` en el código). Los debe revisar un abogado: datos del
  responsable del tratamiento (Ley 1581 de 2012), derecho de retracto y garantía legal (Ley 1480 de
  2011, Estatuto del Consumidor) y el correo de contacto en `src/lib/constants.ts`.
- **Pagos:** activar Wompi con llaves de producción y la URL de eventos (ver arriba). Hacer una
  compra real de bajo valor antes de abrir la tienda.
- **Contenido:** subir las fotos, textos y banners propios. No copiar fotos, textos, logos ni el
  diseño de otras tiendas: si son de una marca, usar el material oficial que entregue el fabricante
  o distribuidor con su autorización. Completar razón social y NIT en el pie de página (buscar
  `TODO legal`).
- `ENV=production`, un `SECRET_KEY` propio, `EMAIL_BACKEND=smtp` con un proveedor de correo real,
  `FRONTEND_ORIGIN` con el dominio final y `STORE_SUPPORT_EMAIL`. La app se niega a arrancar en
  producción con la clave de ejemplo.
- Servir con Uvicorn (un solo worker, por SQLite) detrás de Caddy o Nginx con HTTPS, que también
  sirva `frontend/dist` y `/media`. Detalles en la sección 15.6 de la especificación.
- Revisar las tarifas de envío en `/admin/envios` y los pesos de referencia de cada categoría en
  `/admin/categorias` (alimentan el contador de impacto).

## Estructura

```
backend/
  app/
    api/v1/     routers delgados (auth, products, shop, payments, admin…)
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
