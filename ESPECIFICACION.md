# Ecológica — Tienda en línea de electrodomésticos y electrónicos

**Especificación funcional y técnica · v2.0 · 29/12/2026** (la v1.0 del 28/12/2026 describía un marketplace; ver sección V2)
**Stack:** React + TypeScript (Vite) · FastAPI (Python) · SQLite

> Este documento es la fuente de verdad del proyecto. Está escrito para quien lo va a construir (un agente de IA o una persona). Define qué se construye, cómo se organiza el código, las reglas de negocio, los contratos de la API, el diseño visual y el orden de trabajo.

## V2. Cambio de modelo: tienda en línea (manda sobre el resto del documento)

> **29/12/2026.** La empresa vende sus propios productos. Ya no es un marketplace: los clientes **solo compran**. Donde esta sección contradiga a las secciones 1 a 18 (escritas para el marketplace), manda esta sección. Lo que no se menciona aquí (stack, seguridad, sesiones, imágenes, búsqueda FTS, sistema de diseño, calidad) sigue igual.

### V2.1 Decisiones de la empresa

| Tema | Decisión |
|---|---|
| Quién vende | Solo la empresa. Los productos los carga el equipo desde el panel `/admin`. No hay módulo para que los clientes publiquen. |
| Ubicación | No se muestra dónde está ningún producto. La ciudad solo existe en las direcciones de entrega del cliente. |
| Pagos | Pasarela en línea **Wompi** (tarjeta, PSE, Nequi, etc.) con Web Checkout. Mientras la empresa no tenga llaves de comercio se usa el proveedor **simulado** (solo desarrollo y pruebas). |
| Envíos | A domicilio, con **tarifa por ciudad** configurada en el panel (precio y días estimados). Solo se vende a ciudades con tarifa activa. |
| Se conserva | Favoritos (lista de deseos), reseñas de compradores (solo de productos recibidos) y chat con la tienda. |
| Se elimina | Publicar como usuario, ofertas, reservas, ventas entre personas, reputación de vendedores, perfiles públicos, reportes de la comunidad y ubicación de productos. |
| Productos | Pueden ser nuevos o usados: la condición incluye «Nuevo» además de los grados de uso. Cada producto tiene inventario (`stock`). |
| Referencia de experiencia | La tienda de Challenger (challenger.com.co): árbol de categorías, ficha con pestañas *Descripción / Especificaciones / Garantía*, comparador y canales de contacto. Solo como referencia de estructura: no se copian textos, fotos ni marca (su sitio prohíbe reproducir contenido). |

### V2.2 Roles

- **Visitante:** explora el catálogo, busca, ve fichas y reseñas, arma el carrito (se guarda en el navegador).
- **Cliente** (`role=user`): además compra, guarda direcciones, paga, rastrea sus pedidos, guarda favoritos, califica lo que recibió y escribe a la tienda.
- **Equipo** (`role=admin`): administra productos, inventario, pedidos, envíos, clientes, mensajes, reseñas, categorías y tarifas; todo queda en la auditoría.

### V2.3 Modelo de datos (cambios)

Se mantienen `users`, `refresh_tokens`, `user_tokens`, `departments`, `cities`, `categories`, `notifications` y `audit_logs`. `users` pierde los campos de vendedor (`rating_avg`, `rating_count`, `sales_count`, `show_whatsapp`, `bio`, `city_id`). Se eliminan `listings`, `listing_images`, `listing_views`, `offers`, `sales`, `reports` y las tablas de chat y reseñas anteriores. Tablas nuevas:

- **products**: `id, category_id, sku (único, opcional), title, slug, brand, model, year, condition (new | like_new | good | fair | for_parts), functional_status (working | partially_working | not_working), fault_description, description, price, compare_at_price, stock, attributes (JSON según la ficha de la categoría), warranty_months, is_featured, status (draft | active | archived), published_at, views_count, favorites_count, sold_count, rating_avg, rating_count, created_at, updated_at`. Búsqueda en `products_fts` (FTS5 con triggers, igual que antes).
- **product_images**: `id, product_id, key, width, height, position`.
- **favorites**: `user_id, product_id, created_at`.
- **addresses**: `id, user_id, label, recipient_name, phone, city_id, address_line, address_extra, neighborhood, notes, is_default`.
- **shipping_rates**: `id, city_id (única), price, days_min, days_max, is_active`.
- **orders**: `id, code (único, p. ej. EC-7K3M9Q), user_id, status, subtotal, shipping_cost, total, item_count, address snapshot (recipient_name, phone, city_id, city_name, department_name, address_line, address_extra, neighborhood, notes), customer_note, payment_expires_at, paid_at, shipped_at, delivered_at, cancelled_at, cancel_reason, carrier, tracking_number, tracking_url, needs_review, created_at, updated_at`.
- **order_items**: `id, order_id, product_id, title, sku, image_key, unit_price, quantity, line_total` (copia de los datos al comprar).
- **payments**: `id, order_id, provider (wompi | simulated), reference (único), amount, status (pending | approved | declined | voided | error), provider_transaction_id, payment_method, raw (JSON), created_at, updated_at`.
- **order_events**: `id, order_id, type, message, visible_to_customer, actor_id, created_at` (línea de tiempo del pedido).
- **reviews**: `id, product_id, order_item_id (único), user_id, rating 1–5, comment, is_hidden, created_at`.
- **conversations**: `id, customer_id, product_id?, order_id?, subject, status (open | closed), last_message_at, last_message_preview, customer_last_read_at, staff_last_read_at, created_at`.
- **messages**: `id, conversation_id, sender_id?, from_staff, body, created_at`.

### V2.4 Reglas de negocio

**Carrito y precios.** El carrito vive en el navegador. El backend nunca confía en precios del cliente: `POST /checkout/quote` y `POST /orders` recalculan precios, inventario y envío. Máximo 10 unidades por producto y 20 líneas por pedido.

**Crear pedido.** Exige sesión. Valida que cada producto esté `active` y con `stock` suficiente y que la ciudad tenga tarifa activa. Descuenta el inventario de inmediato (reserva), guarda la dirección como copia y crea el pedido en `pending_payment` con un plazo de pago (`ORDER_PAYMENT_MINUTES`, 60 por defecto) y un intento de pago.

**Estados del pedido.**

```
pending_payment ─(pago aprobado)→ paid ─→ preparing ─→ shipped ─→ delivered
       │                           │          │
       └─(vence / cliente cancela)─┴──────────┴─(equipo cancela)→ cancelled
```

- Un pago rechazado deja el pedido en `pending_payment` y el cliente puede reintentar (nuevo intento con referencia `CODIGO-n`) mientras no venza.
- Al vencer sin pago (tarea programada) o al cancelar, el pedido pasa a `cancelled` y el inventario vuelve.
- Si llega un pago aprobado para un pedido ya cancelado: si hay inventario se reactiva como `paid`; si no, queda `cancelled` con `needs_review=true` y aviso al equipo para reembolsar.
- `shipped` puede llevar transportadora, número de guía y enlace de rastreo. Cada cambio crea un `order_event`, una notificación y (en `paid`, `shipped`, `delivered`, `cancelled`) un correo.
- Cancelar un pedido pagado es solo del equipo y exige motivo; el reembolso se hace en el panel de Wompi y se anota en el pedido.

**Pagos con Wompi.** Web Checkout por GET a `https://checkout.wompi.co/p/` con `public-key`, `currency=COP`, `amount-in-cents`, `reference`, `signature:integrity` y `redirect-url`. Firma: `SHA256(reference + amount_in_cents + currency + integrity_secret)` en hexadecimal, siempre en el backend. Al volver, Wompi agrega `?id=<transacción>`: el frontend pide al backend sincronizar y el backend consulta `GET /v1/transactions/{id}` con la llave privada (sandbox `https://sandbox.wompi.co/v1`, producción `https://production.wompi.co/v1`, según el prefijo de las llaves). La fuente de verdad es el evento `transaction.updated` en `POST /api/v1/payments/wompi/events`: se valida el checksum (`SHA256` de los valores de `signature.properties` en orden + `timestamp` + secreto de eventos, comparado con `X-Event-Checksum`), se aplica de forma idempotente y se responde 200. Se verifica que referencia, monto y moneda coincidan con el pago.

**Proveedor simulado.** Con `PAYMENT_PROVIDER=simulated` (por defecto en desarrollo; prohibido en producción) el checkout lleva a `/pago-simulado`, donde se elige aprobar o rechazar; el backend aplica el resultado con la misma lógica que Wompi.

**Envíos.** Costo según la ciudad de la dirección. Sin ciudad con tarifa activa no se puede comprar; el carrito lo avisa.

**Reseñas.** Una por producto comprado (por `order_item`), solo con el pedido `delivered`. Se recalcula el promedio del producto. El equipo puede ocultarlas.

**Chat con la tienda.** El cliente abre una conversación sobre un producto, un pedido o un tema general. El equipo responde desde `/admin/mensajes`. Notificación al cliente cuando responden y a los administradores cuando escribe un cliente.

**Favoritos.** Aviso al bajar el precio y cuando un producto agotado vuelve a tener inventario.

**Impacto ecológico.** Se mantiene el contador del inicio: unidades usadas (condición distinta de `new`) de pedidos entregados × peso de referencia de la categoría.

### V2.5 API (resumen)

- **Catálogo:** `GET /products` (q, category, price_min, price_max, condition, functional_status, brand, in_stock, attr_*, sort = relevance | recent | price_asc | price_desc | popular | rating), `GET /products/{id}`, `GET /products/{id}/similar`, `GET /products/{id}/reviews`, `GET /categories`, `GET /stats/impact`.
- **Envíos y compra:** `GET /shipping/cities`, `POST /checkout/quote`, `POST /orders`, `GET /orders`, `GET /orders/{code}`, `POST /orders/{code}/pay`, `POST /orders/{code}/payments/sync`, `POST /orders/{code}/cancel`, `POST /orders/track` (código + correo, sin sesión), `POST /orders/{code}/items/{item_id}/review`.
- **Pagos:** `POST /payments/wompi/events`, `POST /payments/simulated/{reference}`.
- **Cuenta:** `/me/addresses` (CRUD), `/me/favorites`, `/conversations` (+ mensajes), `/notifications`.
- **Panel:** `/admin/stats`, `/admin/products` (CRUD, fotos, publicar, archivar, inventario), `/admin/orders` (filtros, detalle, preparar, enviar, entregar, cancelar, notas), `/admin/customers`, `/admin/shipping-rates`, `/admin/conversations`, `/admin/reviews`, `/admin/categories`, `/admin/audit-logs`.

### V2.6 Frontend

- **Tienda:** inicio (destacados, categorías, novedades, cómo comprar, impacto), `/explorar`, `/categoria/:slug`, `/p/:id/:slug` (galería, precio y descuento, disponibilidad, cantidad, *Agregar al carrito* y *Comprar ahora*, envío por ciudad, garantía, pestañas de descripción y especificaciones, reseñas verificadas, preguntar a la tienda, similares), `/comparar` (hasta 4 productos), `/carrito`, `/checkout`, `/pedidos/:code/pago` (resultado), `/pago-simulado`, `/rastrear`.
- **Cuenta:** `/cuenta` (perfil), `/cuenta/pedidos` y `/cuenta/pedidos/:code` (línea de tiempo, guía, calificar, escribir a la tienda), `/cuenta/direcciones`, `/cuenta/seguridad`, `/favoritos`, `/mensajes`, `/notificaciones`.
- **Panel:** resumen de ventas, productos (lista y editor con ficha técnica y fotos), pedidos, clientes, mensajes, reseñas, tarifas de envío, categorías y auditoría.
- **Ayuda:** cómo comprar, envíos y entregas, medios de pago, garantías, cambios y devoluciones (derecho de retracto, Ley 1480 de 2011), términos y privacidad (Ley 1581 de 2012). Botón de WhatsApp si se configura `VITE_WHATSAPP_NUMBER`.

### V2.7 Configuración nueva (`backend/.env`)

`PAYMENT_PROVIDER` (simulated | wompi), `WOMPI_PUBLIC_KEY`, `WOMPI_PRIVATE_KEY`, `WOMPI_INTEGRITY_SECRET`, `WOMPI_EVENTS_SECRET`, `ORDER_PAYMENT_MINUTES=60`, `STORE_NAME`, `STORE_SUPPORT_EMAIL`. En producción se exige `PAYMENT_PROVIDER=wompi` con sus cuatro llaves.

### V2.8 Fases

#### Fase T1 — Modelo de tienda y catálogo
- [x] Migración: tablas nuevas, retiro del marketplace, campos de vendedor fuera de `users`.
- [x] Productos: servicio de administración (crear, editar, fotos, publicar, archivar, inventario), catálogo público y búsqueda sin ubicación.
- [x] Favoritos sobre productos; semilla de tienda (productos, tarifas, clientes).
- [x] Pruebas de catálogo, búsqueda, administración de productos y favoritos.

#### Fase T2 — Compra, pagos y posventa (backend)
- [x] Direcciones, tarifas de envío, cotización y creación de pedidos con reserva de inventario.
- [x] Pagos: Wompi (firma, consulta, eventos con checksum) y simulado; reintentos; vencimiento de pedidos.
- [x] Estados del pedido para el equipo, línea de tiempo, notificaciones y correos; rastreo público.
- [x] Reseñas verificadas y chat con la tienda; panel: pedidos, clientes, tarifas, mensajes, reseñas y métricas de ventas.
- [x] Pruebas de compra, pagos (incluida la firma y el checksum con los ejemplos de la documentación), estados, reseñas y chat.

#### Fase T3 — Tienda (frontend)
- [x] Encabezado sin «Vender», carrito, inicio, catálogo, ficha, comparador.
- [x] Checkout (dirección, envío, resumen, pago), resultado del pago y página de pago simulado.
- [x] Cuenta: pedidos con rastreo, direcciones, favoritos, mensajes, reseñas; rastreo sin sesión.
- [x] Páginas de ayuda y legales de tienda.

#### Fase T4 — Panel de la tienda (frontend)
- [x] Resumen de ventas, productos con editor, pedidos con acciones, clientes, mensajes, reseñas, tarifas, categorías y auditoría.

#### Fase T4b — Diseño de gran tienda
- [x] Barra de promociones, encabezado en dos filas con menú grande de categorías (panel lateral en el celular) y accesos a Ofertas y Rastrear pedido.
- [x] Banners del inicio administrables (`banners`: imagen 1920 × 640, texto y botón opcionales, enlace interno o https, orden, fechas) y carrusel accesible (pausa, puntos, flechas, sin movimiento automático con «reducir movimiento»).
- [x] Ofertas: filtro `on_sale`, orden `discount`, página `/ofertas`, carrusel en el inicio y «Ahorras $X» en las tarjetas.
- [x] Pie de página completo y boletín (`newsletter_subscribers`, con aceptación expresa; panel con búsqueda, borrado y CSV).

#### Fase T5 — Cierre
- [x] E2E (comprar de punta a punta con pago simulado, rastrear, calificar), accesibilidad, móvil, README, CI y semilla final.

---

## Contenido

0. Instrucciones para quien implementa
1. Visión y alcance
2. Stack tecnológico
3. Arquitectura y estructura de carpetas
4. Modelo de datos
5. Reglas de negocio
6. API REST
7. Autenticación y seguridad
8. Imágenes
9. Búsqueda y filtros
10. Frontend: rutas, pantallas y patrones
11. Sistema de diseño
12. Contenido, textos y páginas legales
13. Datos semilla
14. Calidad: pruebas, lint y CI
15. Configuración y ejecución local
16. Plan de trabajo por fases
17. Definición de terminado
18. Evolución futura
19. Registro de decisiones

---

## 0. Instrucciones para quien implementa

1. **Trabaja por fases y en orden** (sección 16). Una fase no está terminada hasta cumplir sus criterios de aceptación y la definición de terminado (sección 17).
2. **Al cerrar cada fase:** ejecuta lint, chequeo de tipos y pruebas de backend y frontend; recorre el flujo en el navegador (escritorio y móvil a 375 px de ancho); marca las casillas `[x]` de la fase en este archivo; haz commit (`feat(fase-N): …`).
3. **No cambies lo que este documento fija** (stack, modelo de datos, reglas, contratos de API, diseño) sin registrarlo en la sección 19 con el motivo.
4. **Si algo no está especificado**, elige la opción más simple que sea coherente con el resto del documento y regístrala en la sección 19.
5. **Usa la última versión estable** de cada librería y revisa su documentación actual antes de usar APIs que cambian seguido (Tailwind v4, shadcn/ui, React Router, TanStack Query, FastAPI, Pydantic v2, SQLAlchemy 2.x). No inventes APIs.
6. **Idioma:** código, tablas, columnas, endpoints y enums en inglés. Todo texto que ve el usuario va en español de Colombia, tuteando, claro y cercano. Los mensajes de error que devuelve la API también van en español, porque el frontend los muestra tal cual.
7. **El contrato de tipos manda:** los tipos TypeScript del frontend se generan desde el OpenAPI de FastAPI (`npm run gen:api`). No escribas a mano tipos que dupliquen la API.
8. **Sin atajos de seguridad "para después":** validación, permisos y límites se implementan junto con cada endpoint, con sus pruebas.

---

## 1. Visión y alcance

### 1.1 Qué es

Ecológica es un marketplace web para comprar y vender **electrodomésticos y aparatos electrónicos usados**: televisores, lavadoras, neveras, estufas, microondas, aires acondicionados, equipos de sonido, computadores, celulares, consolas… en cualquier estado, incluso para repuestos. El propósito es que darles una segunda vida sea fácil y seguro, y evitar que terminen como residuos electrónicos (RAEE).

### 1.2 Propuesta de valor

- **Para quien vende:** publicar desde el celular en menos de 3 minutos, con un formulario guiado que pide justo las características que importan para cada tipo de aparato.
- **Para quien compra:** encontrar rápido por categoría, precio, estado, ciudad y características (pulgadas, kilos de capacidad, litros…), saber con claridad si el aparato funciona y hablar con quien vende sin salir de la plataforma.
- **Confianza:** estado de funcionamiento explícito, descripción obligatoria de fallas, reseñas que solo se pueden dejar después de una venta real, reportes y moderación.
- **Impacto:** contador público de aparatos y kilos reutilizados.

### 1.3 Roles

| Rol | Puede |
|---|---|
| Visitante | Explorar, buscar, ver publicaciones y perfiles públicos. |
| Usuario registrado | Todo lo anterior, más publicar, guardar favoritos, enviar mensajes y ofertas, reseñar y reportar. Todo usuario es comprador y vendedor a la vez. |
| Administrador | Panel de administración: moderar publicaciones, usuarios, reseñas y reportes; gestionar categorías; ver métricas y auditoría. |

### 1.4 Alcance de la v1

**Incluido:**
- Registro, inicio de sesión, verificación de correo y recuperación de contraseña.
- Perfil privado y perfil público con reputación.
- Publicaciones con ficha técnica por categoría, fotos, estados y vencimiento.
- Exploración con búsqueda de texto completo, filtros, orden y paginación.
- Favoritos con aviso de baja de precio.
- Mensajería interna por publicación, con ofertas de precio.
- Reserva y cierre de venta; reseñas mutuas y reputación.
- Notificaciones dentro de la app.
- Reportes y panel de administración con auditoría.
- Contador de impacto ecológico.
- Diseño responsive, mobile-first y accesible (WCAG 2.2 AA).

**Fuera de alcance de la v1** (ver sección 18):
- Pagos en línea, pasarela o pago protegido.
- Envíos o logística integrada.
- App móvil nativa (la web es mobile-first).
- Chat en tiempo real por WebSocket (la v1 usa polling).
- Render del lado del servidor y SEO avanzado.
- Varios idiomas o varias monedas.

### 1.5 Supuestos (configurables)

- País Colombia; moneda **COP sin decimales** (los precios son enteros); zona horaria `America/Bogota`; ubicación por **departamento y ciudad/municipio**.
- "Ecológica" es el nombre de trabajo: `APP_NAME` en el backend y una constante en `frontend/src/lib/constants.ts`.
- En desarrollo los correos se imprimen en la consola del backend; hay un backend SMTP listo para producción.
- Solo se aceptan electrodomésticos, aparatos electrónicos y sus repuestos. Ropa, vehículos, inmuebles, servicios, etc. quedan fuera del rubro.

---

## 2. Stack tecnológico

### 2.1 Backend

| Herramienta | Uso | Notas |
|---|---|---|
| Python 3.12+ | Lenguaje | |
| uv | Dependencias y entorno | `pyproject.toml` + `uv.lock` |
| FastAPI (`fastapi[standard]`) + Uvicorn | API HTTP | OpenAPI en `/docs` |
| SQLAlchemy 2.x, ORM **síncrono**, estilo `Mapped[...]` | Acceso a datos | Ver nota abajo |
| Alembic | Migraciones | `render_as_batch=True` (obligatorio con SQLite) |
| Pydantic v2 + pydantic-settings | Validación y configuración | |
| SQLite 3 | Base de datos | WAL + FTS5 |
| pwdlib[argon2] | Hash de contraseñas | Argon2id |
| PyJWT | Tokens de acceso | HS256 |
| Pillow | Procesamiento de imágenes | |
| python-multipart | Subida de archivos | |
| slowapi | Límite de peticiones | |
| pytest + httpx | Pruebas | |
| ruff · mypy | Lint, formato y tipos | |

> **Por qué ORM síncrono:** SQLite admite un solo escritor a la vez y el driver síncrono es el más estable. Los endpoints que tocan la base se declaran con `def` (no `async def`) para que FastAPI los ejecute en su threadpool. No usar `aiosqlite`.

### 2.2 Frontend

| Herramienta | Uso |
|---|---|
| React 19 + TypeScript (modo `strict`) + Vite | Base de la SPA |
| React Router v7 en modo data (`createBrowserRouter`), **no** el modo framework | Rutas, carga diferida por ruta |
| TanStack Query v5 | Estado del servidor, caché, polling |
| React Hook Form + Zod | Formularios y validación |
| Tailwind CSS v4 + shadcn/ui (Radix) | Estilos y componentes accesibles |
| lucide-react | Íconos |
| Sonner | Toasts |
| motion (`motion/react`) | Animaciones sutiles |
| dnd-kit | Reordenar fotos |
| date-fns (locale `es`) | Fechas relativas |
| TanStack Table | Tablas del panel admin |
| Recharts (solo en admin, carga diferida) | Gráficos del dashboard |
| openapi-typescript | Tipos generados desde FastAPI |
| Vitest + Testing Library · Playwright | Pruebas unitarias y E2E |
| ESLint + Prettier | Lint y formato |
| @fontsource-variable (Bricolage Grotesque, Inter) | Fuentes alojadas en el propio proyecto |

**Estado en el frontend:** sin Redux. Datos del servidor → TanStack Query; sesión → `AuthProvider` (Context); filtros de búsqueda → parámetros de la URL; estado de UI → `useState`/`useReducer`. Zustand solo si aparece un caso real que lo justifique (regístralo en la sección 19).

---

## 3. Arquitectura y estructura de carpetas

```
Navegador (React SPA)
   │   /api/*  y  /media/*   → mismo origen (proxy de Vite en desarrollo, reverse proxy en producción)
   ▼
FastAPI
   routers (HTTP) → services (reglas de negocio) → models (SQLAlchemy) → SQLite (WAL + FTS5)
   ├─ storage: imágenes en disco (media/)
   └─ jobs: tareas periódicas en el lifespan (vencimientos, limpieza)
```

### 3.1 Repositorio

```
/
├─ ESPECIFICACION.md
├─ README.md               # cómo correr todo, credenciales demo
├─ .gitignore  .editorconfig
├─ .github/workflows/ci.yml
├─ backend/
└─ frontend/
```

### 3.2 Backend

```
backend/
├─ pyproject.toml
├─ .env.example
├─ alembic.ini
├─ alembic/
│  ├─ env.py                 # render_as_batch=True; include_object ignora listings_fts*
│  └─ versions/
├─ app/
│  ├─ main.py                # create_app(): middlewares, routers, handlers, lifespan (jobs), /media
│  ├─ core/
│  │  ├─ config.py           # Settings (pydantic-settings)
│  │  ├─ database.py         # engine, PRAGMAs, SessionLocal, Base, UTCDateTime
│  │  ├─ security.py         # hash, JWT, tokens aleatorios
│  │  ├─ errors.py           # AppError y subclases + exception handlers
│  │  ├─ rate_limit.py
│  │  └─ logging.py          # logs estructurados + request_id
│  ├─ models/                # un archivo por dominio: user.py, catalog.py, listing.py, chat.py, sale.py, moderation.py, notification.py
│  ├─ schemas/               # Pydantic: *Create, *Update, *Out, *Card, *Detail
│  ├─ services/              # auth, users, listings, attributes, search, images, favorites, chat, offers, sales, reviews, notifications, reports, admin, impact
│  ├─ api/
│  │  ├─ deps.py             # get_db, get_current_user, get_optional_user, require_admin
│  │  └─ v1/                 # auth, users, catalog, listings, favorites, conversations, offers, sales, notifications, reports, admin, stats
│  ├─ storage/               # base.py (interfaz Storage), local.py
│  ├─ email/                 # backends console y smtp + plantillas
│  ├─ jobs/                  # scheduler.py + tareas periódicas
│  └─ seed/                  # datos JSON (categorías, Colombia) y generadores
├─ scripts/
│  ├─ seed.py                # python -m scripts.seed [--reset] [--many 5000]
│  └─ backup.py              # copia en caliente con la API de backup de sqlite3
├─ tests/
│  ├─ conftest.py            # BD temporal por test, client, factories, helpers de auth
│  └─ test_*.py
├─ data/                     # app.db (ignorado por git)
└─ media/                    # imágenes subidas (ignorado por git)
```

**Reglas de capas:**
- **Routers:** solo HTTP. Parsean la entrada con schemas, llaman a un servicio y devuelven el schema de salida. Sin lógica de negocio ni consultas.
- **Services:** toda la lógica: propiedad y permisos, máquina de estados, límites, efectos secundarios (notificaciones, auditoría). Reciben la `Session` y el usuario actual, lanzan `AppError` y **hacen `commit` al final de cada caso de uso** (una transacción por operación).
- **Models:** tablas y relaciones, sin lógica.
- El código específico de SQLite (PRAGMAs, FTS5, `json_extract`) vive solo en `core/database.py` y `services/search.py`, para que una futura migración a PostgreSQL sea acotada.

### 3.3 Frontend

```
frontend/
├─ index.html
├─ vite.config.ts            # proxy /api y /media → http://localhost:8000; alias @ → src
├─ src/
│  ├─ main.tsx
│  ├─ app/
│  │  ├─ router.tsx          # createBrowserRouter con rutas lazy
│  │  ├─ providers.tsx       # QueryClient, AuthProvider, Toaster, TooltipProvider
│  │  └─ layouts/            # RootLayout, AuthLayout, AccountLayout, AdminLayout
│  ├─ pages/                 # una carpeta por ruta; solo composición de features
│  ├─ features/
│  │  ├─ auth/               # api.ts, AuthProvider.tsx, guards.tsx, schemas.ts, components/
│  │  ├─ listings/           # api.ts, components/ (ListingCard, Gallery…), wizard/, schemas.ts
│  │  ├─ search/             # useListingFilters.ts (URL ↔ filtros), FilterPanel, SortSelect
│  │  ├─ favorites/  chat/  offers/  notifications/  reviews/  reports/  profile/  admin/
│  ├─ components/
│  │  ├─ ui/                 # shadcn (generado)
│  │  └─ common/             # EmptyState, ErrorState, PriceTag, badges, ImageWithFallback…
│  ├─ lib/                   # api.ts, query-client.ts, format.ts, constants.ts (etiquetas de enums), utils.ts
│  ├─ hooks/                 # useDebounce, useMediaQuery, usePageVisibility…
│  ├─ types/api.d.ts         # GENERADO por openapi-typescript; no se edita a mano
│  └─ styles/globals.css     # Tailwind + tokens de diseño
└─ e2e/                      # Playwright
```

Cada feature expone hooks de TanStack Query (`useListing(id)`, `usePublishListing()`…) en su `api.ts`, con una fábrica de query keys (`listingKeys.detail(id)`). Las páginas no llaman `fetch` directamente.

---

## 4. Modelo de datos

### 4.1 Convenciones

- PK `id INTEGER` autoincremental. Las URLs públicas usan `/{id}/{slug}`.
- Fechas en UTC y con zona horaria. SQLite no guarda la zona: crea un `TypeDecorator` `UTCDateTime` que rechace fechas sin zona al guardar y adjunte `tzinfo=UTC` al leer. Los defaults se generan en Python con `datetime.now(UTC)`.
- `created_at` y `updated_at` en todas las tablas de negocio.
- Enums como `StrEnum` en Python, guardados como texto con `CHECK` (`sqlalchemy.Enum(..., native_enum=False, create_constraint=True)`).
- Dinero: entero en pesos (`INTEGER`).
- JSON: tipo `JSON` de SQLAlchemy (texto en SQLite).
- Claves foráneas con `ON DELETE` explícito.
- Contadores (`views_count`, `favorites_count`) se actualizan con `UPDATE … SET x = x + 1`, nunca con leer-sumar-guardar.

```python
# core/database.py (extracto)
engine = create_engine(settings.database_url, connect_args={"check_same_thread": False})

@event.listens_for(engine, "connect")
def _sqlite_pragmas(dbapi_conn, _record):
    cur = dbapi_conn.cursor()
    cur.execute("PRAGMA foreign_keys=ON")
    cur.execute("PRAGMA journal_mode=WAL")
    cur.execute("PRAGMA busy_timeout=5000")
    cur.execute("PRAGMA synchronous=NORMAL")
    cur.close()
```

### 4.2 Tablas

#### `users`

| Columna | Tipo | Reglas |
|---|---|---|
| id | int PK | |
| email | str, único | minúsculas, sin espacios |
| password_hash | str | Argon2id |
| full_name | str | 2–80, privado |
| display_name | str | 2–30, público (por defecto el primer nombre) |
| phone | str, null | formato E.164 (`+573001234567`), privado |
| show_whatsapp | bool | default false |
| avatar_key | str, null | |
| bio | str, null | ≤ 300 |
| city_id | FK cities, null | |
| role | enum `user`, `admin` | default `user` |
| status | enum `active`, `suspended`, `deleted` | default `active` |
| suspended_reason | str, null | |
| email_verified_at | datetime, null | |
| rating_avg | float | desnormalizado, default 0 |
| rating_count | int | desnormalizado |
| sales_count | int | desnormalizado |
| last_login_at | datetime, null | |
| created_at, updated_at | datetime | |

#### `refresh_tokens`
`id`, `user_id` (FK, cascade), `token_hash` (SHA-256, único), `family_id` (uuid), `expires_at`, `revoked_at` (null), `replaced_by_id` (null), `user_agent`, `ip`, `created_at`.

#### `user_tokens`
`id`, `user_id`, `purpose` (`verify_email`, `reset_password`), `token_hash` (único), `expires_at`, `used_at` (null), `created_at`.

#### `departments` y `cities`
`departments`: `id`, `name` (único). `cities`: `id`, `department_id` (FK), `name`; único `(department_id, name)`; índice en `name`.

#### `categories`

| Columna | Tipo | Reglas |
|---|---|---|
| id | int PK | |
| parent_id | FK categories, null | dos niveles: grupo → categoría hoja |
| slug | str, único | |
| name | str | |
| icon | str | nombre de ícono de lucide (`washing-machine`, `tv`…) |
| description | str, null | |
| attribute_schema | JSON | campos de la ficha técnica (sección 5.2) |
| avg_weight_kg | float, null | para el impacto ecológico |
| sort_order | int | |
| is_active | bool | |

Solo las categorías hoja reciben publicaciones.

#### `listings`

| Columna | Tipo | Reglas |
|---|---|---|
| id | int PK | |
| seller_id | FK users | |
| category_id | FK categories | hoja activa |
| title | str | 10–80 |
| slug | str | derivado del título |
| description | str | 30–3000 |
| brand | str, null | ≤ 40 |
| model | str, null | ≤ 60 |
| year | int, null | 1970 – año actual |
| condition | enum `like_new`, `good`, `fair`, `for_parts` | |
| functional_status | enum `working`, `partially_working`, `not_working` | |
| fault_description | str, null | obligatoria si no es `working` |
| price | int | COP |
| previous_price | int, null | se llena cuando baja el precio |
| price_dropped_at | datetime, null | |
| is_negotiable | bool | |
| attributes | JSON | validado contra el esquema de la categoría |
| city_id | FK cities | |
| neighborhood | str, null | ≤ 60; nunca dirección exacta |
| delivery_options | JSON (lista) | `pickup`, `seller_delivers`, `shipping_agreed` |
| warranty_days | int, null | 0–365 |
| status | enum `draft`, `active`, `paused`, `reserved`, `sold`, `expired`, `hidden`, `deleted` | |
| status_before_hidden | enum, null | para restaurar tras moderación |
| hidden_reason | str, null | |
| reserved_for_id | FK users, null | |
| views_count, favorites_count | int | |
| published_at, expires_at, sold_at, deleted_at | datetime, null | |
| created_at, updated_at | datetime | |

Índices: `(status, published_at)`, `(status, category_id, published_at)`, `(status, price)`, `(status, city_id)`, `(seller_id, status)`, `(expires_at) WHERE status = 'active'`.

#### `listing_images`
`id`, `listing_id` (FK, cascade), `key`, `width`, `height`, `position` (0 = portada), `created_at`. Índice `(listing_id, position)`.

#### `listing_views`
`listing_id`, `viewer_key` (id de usuario o hash de IP + User-Agent), `view_date` (fecha). PK compuesta. Se inserta con `INSERT OR IGNORE`; si insertó una fila, se incrementa `views_count`. Las vistas del dueño no cuentan.

#### `listings_fts`
Tabla virtual FTS5 para la búsqueda (sección 9).

#### `favorites`
`user_id`, `listing_id`, `created_at`. PK `(user_id, listing_id)`, FKs con cascade.

#### `conversations`
`id`, `listing_id`, `buyer_id`, `seller_id`, `last_message_at`, `last_message_preview` (≤ 120), `buyer_last_read_at`, `seller_last_read_at`, `created_at`. Único `(listing_id, buyer_id)`. Índices `(buyer_id, last_message_at)` y `(seller_id, last_message_at)`.

#### `messages`
`id`, `conversation_id` (FK, cascade), `sender_id` (null = mensaje del sistema), `kind` (`text`, `offer`, `system`), `body` (1–2000), `offer_id` (null), `created_at`. Índice `(conversation_id, id)`.

#### `offers`
`id`, `listing_id`, `conversation_id`, `buyer_id`, `amount`, `status` (`pending`, `accepted`, `rejected`, `withdrawn`, `expired`), `expires_at`, `responded_at`, `created_at`. Índice único parcial `(listing_id, buyer_id) WHERE status = 'pending'`.

#### `sales`
`id`, `listing_id` (único), `seller_id`, `buyer_id` (null = vendido fuera de la plataforma), `final_price`, `created_at`.

#### `reviews`
`id`, `sale_id`, `reviewer_id`, `reviewee_id`, `reviewee_role` (`seller`, `buyer`), `rating` (1–5, `CHECK`), `comment` (≤ 500, null), `is_hidden` (bool), `created_at`. Único `(sale_id, reviewer_id)`.

#### `reports`
`id`, `reporter_id`, `target_type` (`listing`, `user`, `message`, `review`), `target_id`, `reason` (`prohibited_item`, `fraud`, `wrong_info`, `offensive`, `spam`, `other`), `details` (≤ 1000), `status` (`open`, `resolved`, `dismissed`), `resolved_by_id`, `resolution_note`, `created_at`, `resolved_at`. Índice único parcial `(reporter_id, target_type, target_id) WHERE status = 'open'`.

#### `notifications`
`id`, `user_id`, `type`, `data` (JSON con `title`, `body`, `link` e ids relacionados), `read_at` (null), `created_at`. Índice `(user_id, read_at, created_at)`.

#### `audit_logs`
`id`, `actor_id` (null = sistema), `action` (`listing.hide`, `user.suspend`, `report.resolve`, `category.update`…), `entity_type`, `entity_id`, `meta` (JSON), `ip`, `created_at`.

### 4.3 Relaciones

```
users 1─* listings 1─* listing_images
users *─* listings                      (favorites)
listings 1─* conversations 1─* messages
conversations 1─* offers
listings 1─0..1 sales 1─0..2 reviews    (una por cada parte)
categories 1─* categories (hijas) · categories 1─* listings
departments 1─* cities 1─* listings, users
users 1─* notifications · users 1─* reports · users 1─* refresh_tokens
```

### 4.4 Migraciones

- Una migración por fase como mínimo, generada con `alembic revision --autogenerate` y revisada a mano.
- La tabla FTS5 y sus triggers se crean en una migración manual con `op.execute(...)`. En `env.py`, `include_object` debe ignorar las tablas `listings_fts*` para que el autogenerate no intente borrarlas.
- La app nunca crea tablas con `Base.metadata.create_all` fuera de las pruebas.

---

## 5. Reglas de negocio

### 5.1 Campos de una publicación

| Campo | Regla |
|---|---|
| category_id | Categoría hoja activa. Solo se puede cambiar mientras es borrador. |
| title | 10–80 caracteres. Si más del 70 % de las letras son mayúsculas, se rechaza con "Evita escribir todo en mayúsculas". |
| description | 30–3000 caracteres, texto plano. |
| brand, model, year | Opcionales (la marca se recomienda en la UI). |
| condition | Obligatorio. |
| functional_status | Obligatorio. |
| fault_description | 10–500, obligatoria si `functional_status` no es `working`. |
| price | 1.000 – 100.000.000. |
| attributes | Validados contra el `attribute_schema` de la categoría: claves desconocidas se rechazan; se validan tipos, mínimos, máximos, opciones y obligatorios. |
| city_id | Obligatorio. |
| delivery_options | Al menos una opción. |
| warranty_days | Opcional, 0–365. |
| Fotos | Entre 1 y 10 para poder publicar. |

Los borradores aceptan datos incompletos (solo se validan tipos y longitudes máximas). La validación completa se aplica al publicar y en cada edición de una publicación que ya no es borrador. Los errores de atributos se devuelven con claves `attributes.<key>`.

### 5.2 Ficha técnica por categoría (`attribute_schema`)

```json
{
  "fields": [
    { "key": "screen_size_in", "label": "Tamaño de pantalla", "unit": "pulgadas",
      "type": "number", "min": 10, "max": 120, "required": true, "filterable": true },
    { "key": "resolution", "label": "Resolución", "type": "select",
      "options": ["HD", "Full HD", "4K", "8K"], "filterable": true },
    { "key": "panel", "label": "Tipo de pantalla", "type": "select",
      "options": ["LED", "LCD", "OLED", "QLED", "Plasma", "CRT (de tubo)"] },
    { "key": "smart_tv", "label": "Smart TV", "type": "boolean", "filterable": true },
    { "key": "includes_remote", "label": "Incluye control remoto", "type": "boolean" }
  ]
}
```

Tipos admitidos: `text` (con `max_length`), `number` (con `min`, `max`, `unit`, `integer`), `select` (con `options`), `boolean`. El frontend renderiza el formulario y los filtros a partir del esquema; el backend valida con el mismo esquema. Un esquema mal formado se rechaza al guardarlo desde el admin (validarlo con un modelo Pydantic `AttributeSchema`).

### 5.3 Máquina de estados de una publicación

```mermaid
stateDiagram-v2
    [*] --> draft: create
    draft --> active: publish
    active --> paused: pause
    paused --> active: resume
    active --> reserved: reserve / aceptar oferta
    reserved --> active: unreserve
    active --> sold: mark_sold
    reserved --> sold: mark_sold
    paused --> sold: mark_sold
    active --> expired: job de vencimiento
    expired --> active: renew
```

| Acción | Desde | Hacia | Quién | Condiciones y efectos |
|---|---|---|---|---|
| create | — | draft | usuario | |
| publish | draft | active | dueño | Correo verificado (si `REQUIRE_EMAIL_VERIFICATION`), validación completa, ≥ 1 foto, menos de `MAX_ACTIVE_LISTINGS` activas. Fija `published_at` y `expires_at = ahora + LISTING_EXPIRATION_DAYS`. |
| pause | active | paused | dueño | |
| resume | paused | active | dueño | Si `expires_at` ya pasó, se renueva. Respeta el límite de activas. |
| reserve | active | reserved | dueño, o automático al aceptar oferta | `buyer_id` opcional; si se da, debe tener conversación en la publicación. Mensaje de sistema y notificación al comprador. |
| unreserve | reserved | active | dueño | Limpia `reserved_for_id`. |
| mark_sold | active, reserved, paused | sold | dueño | Crea `sale`; rechaza ofertas pendientes; notifica. Final en la v1. |
| expire | active | expired | sistema | `expires_at < ahora`. |
| renew | expired | active | dueño | Nuevo `expires_at`. Respeta el límite de activas. |
| delete | todos salvo sold | deleted | dueño | Borrado lógico (`deleted_at`). |
| hide | todos salvo deleted | hidden | admin | Guarda `status_before_hidden` y `hidden_reason`; notifica al vendedor; auditoría. |
| restore | hidden | estado anterior | admin | Auditoría. |

Una transición no permitida responde `409 INVALID_STATE_TRANSITION`. Al publicar: datos incompletos o sin fotos → `422 VALIDATION_ERROR` con `fields` (incluida la clave `images`); correo sin verificar → `403 EMAIL_NOT_VERIFIED`; límite de activas → `409 LIMIT_EXCEEDED`. Implementa la tabla como un diccionario de transiciones en `services/listings.py` y pruébala de forma parametrizada.

**Visibilidad y edición por estado:**

| Estado | En búsqueda | Detalle público | Editable |
|---|---|---|---|
| draft | no | solo el dueño | sí |
| active | sí | sí | sí |
| paused | no | solo el dueño | sí |
| reserved | no | sí, con aviso "Reservado" | no |
| sold | no | sí, con aviso "Vendido" y sin botones de contacto | no |
| expired | no | solo el dueño | sí, y se puede renovar |
| hidden | no | el dueño (ve el motivo) y admins | no |
| deleted | no | nadie (404); admins sí | no |

Las publicaciones de un vendedor suspendido no aparecen en búsqueda y su detalle responde 404 para los demás.

### 5.4 Límites (configurables por entorno)

| Regla | Valor |
|---|---|
| Publicaciones activas por usuario | 30 |
| Fotos por publicación | 1–10 · máx. 8 MB cada una · JPEG, PNG o WebP |
| Precio | 1.000 – 100.000.000 COP |
| Vencimiento de una publicación | 60 días (aviso 3 días antes) |
| Mensaje | 1–2000 caracteres |
| Oferta | ≥ 50 % y < 100 % del precio · 1 pendiente por comprador y publicación · vence en 48 h |
| Ventana para reseñar | 30 días después de la venta |

### 5.5 Permisos

- Un recurso privado de otro usuario responde **404** (no 403) para no revelar que existe. Los chequeos de rol (admin) responden 403.
- No se puede marcar como favorita, contactar ni ofertar una publicación propia.
- Un usuario suspendido no puede iniciar sesión; sus sesiones se revocan; su acceso se corta en la siguiente petición (ver 7.1).
- Solo los participantes leen o escriben en una conversación.
- El backend devuelve en el detalle de una publicación un objeto `permissions` (`can_contact`, `can_offer`, `can_favorite`, `can_edit`, `can_report`) para que el frontend no duplique la lógica.

### 5.6 Conversaciones y mensajes

- Una conversación por par (publicación, comprador). Volver a "Contactar" reutiliza la existente.
- Se pueden iniciar conversaciones en publicaciones `active` o `reserved` (por si la reserva se cae).
- No se pueden enviar mensajes nuevos si la publicación está `deleted` o `hidden`, o si alguna de las partes está suspendida (`409` con mensaje claro). El historial sigue visible.
- No leídos: mensajes de la otra parte con `created_at` posterior a mi `*_last_read_at`.
- La notificación `message_received` se agrupa: no se crea otra si ya existe una sin leer para esa conversación.

### 5.7 Ofertas

1. El comprador ofrece un monto (y un mensaje opcional) desde la publicación. Si no hay conversación, se crea. Se inserta un mensaje `kind = offer` y se notifica al vendedor.
2. El vendedor **acepta**: la oferta pasa a `accepted`, la publicación queda `reserved` para ese comprador, las demás ofertas pendientes pasan a `rejected` (con mensaje de sistema y notificación) y se notifica al comprador. El mensaje de sistema recuerda que aceptar no es un pago: hay que verificar el aparato funcionando y pagar al recibirlo.
3. El vendedor **rechaza**: `rejected` y se notifica.
4. El comprador **retira** su oferta pendiente: `withdrawn`.
5. Las ofertas pendientes vencen a las 48 h (job): `expired` y se notifica al comprador.
6. En la v1 no hay contraofertas formales: el vendedor responde en el chat.

### 5.8 Reserva, venta y reseñas

- **Marcar como vendida:** el vendedor elige al comprador entre los interesados (usuarios con conversación en la publicación) o "Lo vendí por fuera de Ecológica", y confirma el precio final (por defecto, el precio publicado). Se crea la `sale`, se incrementa `sales_count` del vendedor y se notifica a ambos con `sale_completed` para que se califiquen.
- **Reseñas:** solo si hay `sale` con comprador; una por parte; dentro de 30 días; `rating` de 1 a 5 y comentario opcional. No se editan en la v1. Al crearla se recalculan `rating_avg` y `rating_count` del reseñado en la misma transacción. Las reseñas ocultas por moderación no cuentan.
- **Insignias:** "Vendedor confiable" con ≥ 5 reseñas y promedio ≥ 4,5. "Nuevo en Ecológica" si la cuenta tiene menos de 30 días.

### 5.9 Baja de precio

Si el dueño baja el precio de una publicación activa, se guarda `previous_price` y `price_dropped_at`, y se notifica con `price_drop` a quienes la tienen en favoritos (como máximo una notificación por publicación cada 24 h). La tarjeta muestra el badge "Bajó de precio" durante 7 días. Si el precio sube, se limpia `previous_price`.

### 5.10 Notificaciones

El backend escribe `title`, `body` y `link` en `data`; el frontend solo las muestra.

| Tipo | Cuándo | Para quién |
|---|---|---|
| message_received | Mensaje nuevo (agrupado por conversación) | La otra parte |
| offer_received | Oferta nueva | Vendedor |
| offer_accepted, offer_rejected, offer_expired | Cambio de estado de la oferta | Comprador |
| listing_reserved | Reserva a nombre de un comprador | Ese comprador |
| sale_completed | Venta registrada con comprador | Ambos (invitación a calificar) |
| review_received | Reseña nueva | Reseñado |
| price_drop | Baja de precio | Quienes la tienen en favoritos |
| listing_expiring, listing_expired | 3 días antes y al vencer | Vendedor |
| listing_hidden | Moderación | Vendedor |
| report_resolved | Reporte resuelto | Quien reportó |

### 5.11 Impacto ecológico

- Cada categoría tiene `avg_weight_kg` (valores de referencia en la sección 13, marcados como estimados y editables desde el admin).
- `GET /stats/impact` devuelve aparatos vendidos y kilos reutilizados (suma de `avg_weight_kg` de las ventas), con caché en memoria de 10 minutos.
- La UI siempre presenta la cifra como **estimada**. Nada de afirmaciones de CO₂ sin una fuente validada.

### 5.12 Tareas periódicas

Un bucle en el `lifespan` de FastAPI que ejecuta funciones síncronas con `asyncio.to_thread`, cada una con su propia sesión, idempotente y con logs:

| Frecuencia | Tarea |
|---|---|
| 15 min | Vencer publicaciones; vencer ofertas; avisos `listing_expiring` (sin duplicar) |
| Diaria | Purgar tokens vencidos; borrar `listing_views` de más de 30 días; borrar borradores sin cambios en 30 días (y sus archivos) |

Solo se ejecutan si `RUN_JOBS=true` (y el servidor corre con un solo worker, como corresponde a SQLite).

---

## 6. API REST

### 6.1 Convenciones

- Base: `/api/v1`. JSON en `snake_case` (el frontend también usa `snake_case` en los datos de la API; no transformar).
- Autenticación: `Authorization: Bearer <access_token>`.
- Paginación: `?page=1&page_size=24` (máx. 48) → `{ "items": [...], "total": 0, "page": 1, "page_size": 24, "pages": 0 }`. Los mensajes usan cursor: `?before_id=` / `?after_id=` y `limit`.
- Fechas en ISO 8601 UTC con `Z`. Dinero en enteros. Las imágenes se devuelven como rutas `/media/...`.
- Todos los endpoints declaran `response_model`, `summary` y los códigos de error posibles, para que el OpenAPI y los tipos generados sean completos.

**Formato de error (siempre el mismo):**

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Revisa los campos marcados.",
    "fields": { "price": "Debe ser de al menos $ 1.000.", "attributes.capacity_kg": "Es obligatorio." },
    "request_id": "01JH…"
  }
}
```

| Código | HTTP | Cuándo |
|---|---|---|
| VALIDATION_ERROR | 422 | Datos inválidos (incluye los errores de Pydantic, traducidos al español) |
| UNAUTHENTICATED | 401 | Falta sesión |
| TOKEN_EXPIRED | 401 | Access token vencido (el cliente refresca) |
| INVALID_CREDENTIALS | 401 | Correo o contraseña incorrectos |
| FORBIDDEN | 403 | Rol insuficiente |
| EMAIL_NOT_VERIFIED | 403 | Acción que exige correo verificado |
| ACCOUNT_SUSPENDED | 403 | Cuenta suspendida |
| NOT_FOUND | 404 | No existe o no es visible para quien pregunta |
| EMAIL_TAKEN | 409 | Registro con correo existente |
| INVALID_STATE_TRANSITION | 409 | Acción no permitida en el estado actual |
| LIMIT_EXCEEDED | 409 | Límite de negocio (publicaciones, fotos, ofertas…) |
| CONFLICT | 409 | Otros conflictos |
| FILE_TOO_LARGE | 413 | Archivo > límite |
| UPLOAD_INVALID | 422 | Archivo que no es una imagen válida |
| RATE_LIMITED | 429 | Demasiadas peticiones (con `Retry-After`) |
| INTERNAL_ERROR | 500 | Error inesperado (sin detalles internos; se registra con `request_id`) |

### 6.2 Endpoints

Acceso: `—` público · `opc` sesión opcional · `auth` con sesión · `dueño` · `part.` participante · `admin`.

**Autenticación**

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | /auth/register | — | `{email, password, full_name, display_name?}` → 201 `{user}`; envía correo de verificación |
| POST | /auth/login | — | `{email, password}` → `{access_token, user}` + cookie de refresh |
| POST | /auth/refresh | cookie | → `{access_token, user}`; rota la cookie |
| POST | /auth/logout | cookie | Revoca el refresh actual y borra la cookie → 204 |
| POST | /auth/logout-all | auth | Revoca todas las sesiones → 204 |
| POST | /auth/verify-email | — | `{token}` → 204 |
| POST | /auth/resend-verification | auth | → 204 |
| POST | /auth/forgot-password | — | `{email}` → 204 siempre |
| POST | /auth/reset-password | — | `{token, new_password}` → 204; revoca sesiones |

**Usuarios**

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | /users/me | auth | Perfil privado |
| PATCH | /users/me | auth | `full_name`, `display_name`, `phone`, `show_whatsapp`, `bio`, `city_id` |
| PUT | /users/me/avatar | auth | multipart → `{avatar_url}` |
| DELETE | /users/me/avatar | auth | → 204 |
| POST | /users/me/password | auth | `{current_password, new_password}` → 204; revoca las demás sesiones |
| DELETE | /users/me | auth | `{password}` → anonimiza la cuenta (ver 7.9) → 204 |
| GET | /users/{id} | — | Perfil público: `display_name`, avatar, ciudad, miembro desde, reputación, ventas, insignias, aparatos reutilizados |
| GET | /users/{id}/listings | — | Publicaciones activas (paginado) |
| GET | /users/{id}/reviews | — | Reseñas recibidas visibles (paginado) |

**Catálogo y ubicaciones**

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | /categories | — | Árbol completo con `icon` y `attribute_schema` (cacheable) |
| GET | /categories/{slug} | — | Categoría, hijas y migas de pan |
| GET | /locations/departments | — | Departamentos |
| GET | /locations/departments/{id}/cities | — | Ciudades de un departamento |
| GET | /locations/cities?q= | — | Búsqueda para el combobox (máx. 20, sin tildes) |

**Publicaciones**

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | /listings | opc | Búsqueda pública (sección 9) → página de `ListingCard` |
| GET | /listings/{id} | opc | `ListingDetail`; registra la vista |
| GET | /listings/{id}/similar | — | Hasta 8: misma categoría, precio ±40 %, primero la misma ciudad |
| POST | /listings | auth | Crea borrador `{category_id, title?, …}` → 201 |
| PATCH | /listings/{id} | dueño | Actualiza campos (ver 5.1) |
| DELETE | /listings/{id} | dueño | Borrado lógico → 204 |
| POST | /listings/{id}/publish | dueño | draft → active |
| POST | /listings/{id}/pause · /resume · /renew | dueño | Transiciones (5.3) |
| POST | /listings/{id}/reserve | dueño | `{buyer_id?}` |
| POST | /listings/{id}/unreserve | dueño | |
| POST | /listings/{id}/mark-sold | dueño | `{buyer_id?, final_price}` → `sale` |
| GET | /listings/{id}/interested | dueño | Usuarios con conversación (para reservar o vender) |
| POST | /listings/{id}/images | dueño | multipart, un archivo por petición → imagen |
| DELETE | /listings/{id}/images/{image_id} | dueño | → 204 |
| PUT | /listings/{id}/images/order | dueño | `{image_ids: [...]}`; el primero es la portada |
| GET | /me/listings?status= | auth | Mis publicaciones con métricas (vistas, favoritos, conversaciones) |

**Favoritos**

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | /me/favorites | auth | Paginado (incluye publicaciones ya vendidas, marcadas como tal) |
| PUT | /listings/{id}/favorite | auth | Idempotente → 204 |
| DELETE | /listings/{id}/favorite | auth | Idempotente → 204 |

**Conversaciones y ofertas**

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | /conversations | auth | Lista paginada: otra parte, mini publicación, último mensaje, `unread_count` |
| POST | /conversations | auth | `{listing_id, message}` → crea o reutiliza y agrega el mensaje |
| GET | /conversations/{id} | part. | Detalle + oferta pendiente + `permissions` |
| GET | /conversations/{id}/messages | part. | Cursor `before_id` / `after_id`, `limit` ≤ 50 |
| POST | /conversations/{id}/messages | part. | `{body}` |
| POST | /conversations/{id}/read | part. | Marca como leída → 204 |
| POST | /listings/{id}/offers | auth | `{amount, message?}` |
| POST | /offers/{id}/accept · /reject | vendedor | |
| POST | /offers/{id}/withdraw | comprador | |

**Ventas y reseñas**

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | /me/purchases | auth | Compras con estado de la reseña (pendiente, hecha, vencida) |
| GET | /me/sales | auth | Ventas con estado de la reseña |
| POST | /sales/{id}/reviews | parte de la venta | `{rating, comment?}` |

**Notificaciones y contadores**

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | /notifications?unread_only= | auth | Paginado |
| POST | /notifications/{id}/read | auth | → 204 |
| POST | /notifications/read-all | auth | → 204 |
| GET | /me/counters | auth | `{unread_messages, unread_notifications}` (para el polling del header) |

**Reportes**

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | /reports | auth | `{target_type, target_id, reason, details?}` → 201 |

**Administración** (todas con `admin`; cada acción que modifica escribe en `audit_logs`)

| Método | Ruta | Descripción |
|---|---|---|
| GET | /admin/stats | Usuarios (total, nuevos 7 días), publicaciones activas, ventas 30 días, reportes abiertos, kg reutilizados, publicaciones nuevas por día (30 días), activas por categoría |
| GET | /admin/reports?status=&target_type= | Cola de reportes con el objetivo resumido |
| PATCH | /admin/reports/{id} | `{status, resolution_note, action: none, hide_target, suspend_user}` |
| GET | /admin/listings?status=&q= | Todas las publicaciones |
| POST | /admin/listings/{id}/hide · /restore | `{reason}` en hide |
| GET | /admin/users?q=&status= | Usuarios |
| POST | /admin/users/{id}/suspend · /reactivate | `{reason}` en suspend; revoca sesiones |
| PATCH | /admin/users/{id}/role | `{role}`; un admin no puede quitarse su propio rol |
| POST | /admin/reviews/{id}/hide · /restore | Recalcula la reputación |
| GET · POST · PATCH | /admin/categories[/{id}] | CRUD. No se borran: se desactivan. Valida `attribute_schema` |
| GET | /admin/audit-logs | Paginado, filtros por actor, acción y entidad |

**Públicos y sistema**

| Método | Ruta | Descripción |
|---|---|---|
| GET | /stats/impact | `{items_reused, kg_reused, active_listings}` |
| GET | /health | `{status: "ok", db: "ok"}` |

### 6.3 Schemas principales

`ListingCard`:

```json
{
  "id": 128,
  "slug": "televisor-samsung-50-4k-smart-tv",
  "title": "Televisor Samsung 50\" 4K Smart TV",
  "price": 450000,
  "previous_price": 520000,
  "is_negotiable": true,
  "condition": "like_new",
  "functional_status": "working",
  "status": "active",
  "cover": { "sm": "/media/listings/128/3f2a…_sm.webp", "md": "/media/listings/128/3f2a…_md.webp", "width": 1600, "height": 1200 },
  "images_count": 5,
  "city": { "id": 5001, "name": "Medellín", "department": "Antioquia" },
  "published_at": "2026-12-20T15:04:05Z",
  "is_favorite": false
}
```

`ListingDetail` = `ListingCard` + `description`, `brand`, `model`, `year`, `fault_description`, `attributes` (lista ya resuelta con etiquetas: `[{key, label, value, display: "50 pulgadas"}]`), `category` (con migas de pan), `delivery_options`, `warranty_days`, `neighborhood`, `images` (`sm`, `md`, `lg`, `width`, `height`), `seller` (`id`, `display_name`, `avatar_url`, `city`, `member_since`, `rating_avg`, `rating_count`, `sales_count`, `badges`), `views_count`, `favorites_count`, `is_owner`, `permissions`, `whatsapp_url` (solo si el vendedor lo activó y quien pregunta tiene sesión), y para el dueño `expires_at` y `hidden_reason`.

---

## 7. Autenticación y seguridad

### 7.1 Sesión

- `login` y `refresh` devuelven un **access token** JWT de 15 minutos (`sub`, `role`, `iat`, `exp`) en el cuerpo, y ponen una cookie `refresh_token`: valor aleatorio de 32 bytes (`secrets.token_urlsafe`), guardado como hash SHA-256; `HttpOnly; SameSite=Lax; Path=/api/v1/auth; Max-Age=30 días; Secure` en producción.
- **Rotación con detección de reúso:** cada refresh revoca el token usado (`replaced_by_id`) y emite uno nuevo de la misma `family_id`. Si llega un token ya revocado, se revoca toda la familia (posible robo) y se responde 401.
- `get_current_user` decodifica el JWT **y carga el usuario de la base en cada petición**: si no está `active`, responde 403 `ACCOUNT_SUSPENDED`. Así una suspensión tiene efecto inmediato.
- Cambio o restablecimiento de contraseña y suspensión revocan todos los refresh tokens.
- **CSRF:** la cookie solo la usan `/auth/refresh` y `/auth/logout`. Además de `SameSite=Lax`, esos endpoints verifican que el header `Origin` coincida con `FRONTEND_ORIGIN`.

**En el frontend:** el access token vive solo en memoria (nunca en `localStorage`). Al arrancar la app, `AuthProvider` llama a `/auth/refresh` para restaurar la sesión (estado `loading` → `authenticated` o `anonymous`). El cliente de API, ante un `401 TOKEN_EXPIRED`, hace **un solo refresh compartido** entre peticiones simultáneas y reintenta una vez; si el refresh falla, pasa a `anonymous` y, si la ruta lo exige, redirige a `/ingresar?next=<ruta>`.

```ts
// lib/api.ts (idea)
let accessToken: string | null = null;
let refreshInFlight: Promise<string | null> | null = null;

function refreshOnce(): Promise<string | null> {
  refreshInFlight ??= fetch("/api/v1/auth/refresh", { method: "POST", credentials: "include" })
    .then(async (r) => (r.ok ? ((await r.json()).access_token as string) : null))
    .finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}
```

### 7.2 Contraseñas

Mínimo 8 y máximo 128 caracteres, con al menos una letra y un número, distinta del correo. Hash Argon2id con pwdlib; si los parámetros cambian, re-hashear al iniciar sesión (`verify_and_update`).

### 7.3 Tokens de correo

`secrets.token_urlsafe(32)`, guardados como hash. Verificación: 24 h. Restablecimiento: 1 h. Un solo uso; emitir uno nuevo invalida los anteriores del mismo propósito. Los enlaces apuntan al frontend: `/verificar?token=…`, `/restablecer?token=…`.

### 7.4 Anti-enumeración

El login responde siempre "Correo o contraseña incorrectos". `forgot-password` responde 204 exista o no el correo. El registro sí informa `EMAIL_TAKEN` (es aceptable en un marketplace), protegido por rate limit.

### 7.5 Límites de peticiones

| Acción | Límite |
|---|---|
| login | 5/min por IP |
| register | 3/min y 20/día por IP |
| forgot-password, resend-verification | 3/hora por IP |
| Enviar mensaje | 30/min por usuario |
| Crear conversación u oferta | 10/min por usuario |
| Subir imagen | 30/min por usuario |
| Reportar | 10/hora por usuario |
| GET /listings | 120/min por IP |

### 7.6 Validación y salida

- Pydantic con longitudes máximas en todos los campos de texto; se recortan espacios.
- Todo el contenido de usuario es texto plano. El frontend **nunca** usa `dangerouslySetInnerHTML`; las descripciones se muestran con `white-space: pre-line`.
- Solo ORM o SQL parametrizado. Las claves de atributos que llegan en filtros se comparan contra una lista blanca del esquema de la categoría antes de usarse en `json_extract` (sección 9).

### 7.7 Cabeceras y CORS

- Middleware con `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` y un `Permissions-Policy` mínimo. En producción, CSP desde el reverse proxy (`default-src 'self'; img-src 'self' data: blob:`).
- CORS solo para `FRONTEND_ORIGIN`, con credenciales.

### 7.8 Secretos

`.env` nunca va al repositorio (solo `.env.example`). Si `ENV=production` y `SECRET_KEY` es la de ejemplo o tiene menos de 32 caracteres, la app no arranca.

### 7.9 Privacidad

- El correo y el teléfono nunca aparecen en respuestas públicas; solo `whatsapp_url` bajo las condiciones de 6.3.
- Las fotos se guardan sin metadatos EXIF (pueden traer GPS).
- **Eliminar cuenta:** correo → `deleted-{id}@invalid`, nombre → "Usuario eliminado", se borran teléfono, avatar y biografía, se revocan las sesiones y se eliminan (lógicamente) sus publicaciones no vendidas. Ventas y reseñas se conservan por integridad.
- Los logs no incluyen contraseñas, tokens ni cuerpos de los endpoints de autenticación.

---

## 8. Imágenes

1. **Recepción:** se lee el archivo por partes y se aborta si supera `MAX_UPLOAD_MB` (413).
2. **Validación:** se abre con Pillow (`Image.open` + `verify`, luego se reabre). Formatos JPEG, PNG o WebP según el contenido real, no la extensión. Límite de 40 MP (`Image.MAX_IMAGE_PIXELS`) contra bombas de descompresión. Si falla: 422 `UPLOAD_INVALID` con un mensaje amable.
3. **Procesamiento:** `ImageOps.exif_transpose`, conversión a RGB y tres tamaños en WebP sin metadatos:

| Tamaño | Lado mayor | Calidad | Uso |
|---|---|---|---|
| `sm` | 400 px | 75 | Tarjetas en móvil, miniaturas |
| `md` | 800 px | 80 | Tarjetas en escritorio y pantallas retina |
| `lg` | 1600 px | 82 | Galería y visor a pantalla completa |

4. **Almacenamiento:** interfaz `Storage` (`save`, `delete_prefix`, `url`) con implementación `LocalStorage`. Ruta: `media/listings/{listing_id}/{uuid}_{size}.webp`; en la base se guarda `listings/{listing_id}/{uuid}`. En desarrollo se sirve con `StaticFiles` en `/media`; en producción, desde el reverse proxy con caché larga (`immutable`, porque los nombres son únicos).
5. **Avatares:** mismo flujo, recorte cuadrado centrado a 256 px y 96 px.
6. **Borrado:** borrar una imagen elimina sus archivos. El borrado lógico de una publicación conserva los archivos; la limpieza diaria elimina los de borradores abandonados.
7. **Frontend:** antes de subir, reduce en el navegador las fotos de más de 2560 px (canvas → JPEG 0,9) para que la subida desde el celular sea rápida. El backend valida igual.

---

## 9. Búsqueda y filtros

### 9.1 Índice FTS5 (migración manual)

```sql
CREATE VIRTUAL TABLE listings_fts USING fts5(
  title, description, brand, model,
  content='listings', content_rowid='id',
  tokenize = "unicode61 remove_diacritics 2"
);

CREATE TRIGGER listings_fts_ai AFTER INSERT ON listings BEGIN
  INSERT INTO listings_fts(rowid, title, description, brand, model)
  VALUES (new.id, new.title, new.description, new.brand, new.model);
END;

CREATE TRIGGER listings_fts_ad AFTER DELETE ON listings BEGIN
  INSERT INTO listings_fts(listings_fts, rowid, title, description, brand, model)
  VALUES ('delete', old.id, old.title, old.description, old.brand, old.model);
END;

-- Solo reindexa cuando cambian columnas indexadas (no en cada vista o favorito)
CREATE TRIGGER listings_fts_au AFTER UPDATE OF title, description, brand, model ON listings BEGIN
  INSERT INTO listings_fts(listings_fts, rowid, title, description, brand, model)
  VALUES ('delete', old.id, old.title, old.description, old.brand, old.model);
  INSERT INTO listings_fts(rowid, title, description, brand, model)
  VALUES (new.id, new.title, new.description, new.brand, new.model);
END;
```

`remove_diacritics 2` hace que "televisión" y "television" coincidan.

### 9.2 Construcción segura de la consulta

El texto del usuario **nunca** se pasa directo a `MATCH` (comillas, guiones o asteriscos rompen la sintaxis de FTS5 y producen errores 500). Se tokeniza y se arma la expresión:

```python
_TOKEN = re.compile(r"\w+", re.UNICODE)
SYNONYMS = {"tv": "televisor", "tele": "televisor", "refrigerador": "nevera",
            "nevecon": "nevera", "pc": "computador", "laptop": "portatil"}

def _singular(t: str) -> str:
    if len(t) > 5 and t.endswith("es"):
        return t[:-2]          # televisores → televisor
    if len(t) > 4 and t.endswith("s"):
        return t[:-1]          # lavadoras → lavadora
    return t

def build_fts_query(q: str) -> str | None:
    terms = []
    for raw in _TOKEN.findall(q.lower())[:8]:
        if len(raw) < 2:
            continue
        options = {_singular(raw)}
        if raw in SYNONYMS:
            options.add(SYNONYMS[raw])
        terms.append("(" + " OR ".join(f'"{o}"*' for o in sorted(options)) + ")")
    return " AND ".join(terms) or None
```

Consulta (sin alias en la tabla FTS):

```sql
SELECT l.* FROM listings l
JOIN listings_fts ON listings_fts.rowid = l.id
JOIN users u ON u.id = l.seller_id
WHERE listings_fts MATCH :q
  AND l.status = 'active' AND u.status = 'active'
  -- + filtros
ORDER BY bm25(listings_fts, 10.0, 1.0, 5.0, 5.0), l.id DESC
LIMIT :limit OFFSET :offset;
```

### 9.3 Parámetros de `GET /listings`

| Parámetro | Ejemplo | Notas |
|---|---|---|
| q | `televisor samsung` | Texto libre |
| category | `televisores` | Slug; un grupo incluye sus hijas |
| department_id, city_id | `5`, `5001` | |
| price_min, price_max | `100000` | |
| condition | `like_new,good` | Varios separados por coma |
| functional_status | `working` | Varios |
| brand | `samsung` | Sin distinguir mayúsculas ni tildes |
| delivery | `seller_delivers` | Varios |
| negotiable | `true` | |
| with_warranty | `true` | `warranty_days > 0` |
| `attr_<key>` | `attr_smart_tv=true`, `attr_resolution=4K` | Para `select` y `boolean`; solo con `category` hoja |
| `attr_<key>_min`, `attr_<key>_max` | `attr_screen_size_in_min=40` | Para `number` |
| sort | `relevance`, `recent`, `price_asc`, `price_desc`, `popular` | `relevance` solo con `q`; por defecto `recent` |
| page, page_size | `1`, `24` | |

- Los filtros de atributos solo se aceptan si la clave está en el esquema de la categoría con `filterable: true`; si no, 422. La ruta JSON se construye desde la lista blanca, nunca desde el texto recibido: `CAST(json_extract(l.attributes, '$.screen_size_in') AS REAL) >= :min`.
- `popular` = `favorites_count DESC, views_count DESC`. Todos los órdenes desempatan por `id DESC` para que la paginación sea estable.
- El total sale de un `COUNT(*)` con los mismos filtros.
- Evitar N+1: la portada y la ciudad se cargan en la misma consulta o con `selectinload`.
- Objetivo de rendimiento: p95 < 150 ms en local con 5.000 publicaciones (`seed --many 5000`). Revisar con `EXPLAIN QUERY PLAN` que se usan los índices.

---

## 10. Frontend: rutas, pantallas y patrones

### 10.1 Rutas

| Ruta | Pantalla | Acceso |
|---|---|---|
| `/` | Inicio | público |
| `/explorar` | Resultados con filtros (estado en la URL) | público |
| `/categoria/:slug` | Explorar con categoría fija y encabezado de categoría | público |
| `/p/:id/:slug?` | Detalle de publicación (corrige el slug a la versión canónica) | público |
| `/vender` | Asistente para nueva publicación | sesión |
| `/vender/:id` | Continuar borrador o editar | dueño |
| `/mis-publicaciones` | Panel del vendedor | sesión |
| `/mensajes` · `/mensajes/:id` | Bandeja y conversación | sesión |
| `/favoritos` | Favoritos | sesión |
| `/notificaciones` | Notificaciones | sesión |
| `/cuenta` · `/cuenta/seguridad` · `/cuenta/compras` · `/cuenta/ventas` | Mi cuenta | sesión |
| `/u/:id` | Perfil público | público |
| `/ingresar` · `/registro` · `/recuperar` · `/restablecer` · `/verificar` | Autenticación (si ya hay sesión, redirige) | público |
| `/admin` · `/admin/reportes` · `/admin/publicaciones` · `/admin/usuarios` · `/admin/categorias` · `/admin/auditoria` | Administración | admin |
| `/ayuda/como-funciona` · `/ayuda/seguridad` · `/ayuda/prohibidos` · `/terminos` · `/privacidad` | Contenido | público |
| `*` | 404 | público |

Todas las rutas se cargan con `lazy`. Cada ruta tiene `errorElement` con un estado de error amable y botón de reintentar. Cada página define su `<title>` (`"Lavadoras usadas · Ecológica"`) y `<meta name="description">` con el soporte nativo de React 19.

### 10.2 Layout general

- **Header (escritorio):** logo · barra de búsqueda central (con búsquedas recientes en `localStorage`) · botón primario "Vender" · íconos de mensajes, favoritos y notificaciones con badge de no leídos · menú del avatar (Mi cuenta, Mis publicaciones, Compras, Ventas, Admin si aplica, Cerrar sesión). Sin sesión: "Ingresar" y "Crear cuenta".
- **Móvil:** barra superior con logo y búsqueda; **barra inferior fija** con Inicio, Explorar, Vender (botón central destacado), Mensajes (badge) y Cuenta. Respeta `env(safe-area-inset-bottom)`.
- **Footer:** cómo funciona, consejos de seguridad, artículos prohibidos, términos, privacidad, mensaje de impacto.
- Banner no intrusivo "Verifica tu correo para publicar" mientras el correo no esté verificado, con botón para reenviar.

### 10.3 Pantallas

**Inicio (`/`)**
1. Hero: título, subtítulo, barra de búsqueda grande y fila de categorías populares en chips.
2. Grilla de categorías (grupos) con ícono y nombre.
3. "Recién publicados": 8–12 tarjetas y enlace a explorar.
4. "Cómo funciona": tres pasos (Publica · Conversa · Concreta).
5. Contador de impacto (aparatos y kg reutilizados, estimado).
6. Llamado a vender: "¿Tienes un electrodoméstico que ya no usas?".

**Explorar (`/explorar`, `/categoria/:slug`)**
- Escritorio: panel de filtros a la izquierda (categoría, precio mín./máx., estado, funcionamiento, ciudad con combobox, marca, entrega, negociable, con garantía y, si hay categoría hoja, sus atributos filtrables). Móvil: botón "Filtros (n)" que abre un `Sheet` inferior con "Ver resultados".
- Arriba: total de resultados, chips de filtros activos (cada uno se quita con una X), "Limpiar todo" y el selector de orden.
- Grilla: 2 columnas en móvil, 3 en tablet, 4 en escritorio. Paginación numerada que conserva los filtros.
- Los filtros viven en la URL (enlace compartible; el botón atrás funciona). Se parsean con Zod y se ignoran valores inválidos. El texto de búsqueda se aplica al enviar, no en cada tecla.
- Estados: skeletons de tarjetas al cargar; vacío con sugerencias ("Prueba con menos filtros"); error con reintentar.

**Anatomía de `ListingCard`:**

```
┌─────────────────────────┐
│ [Como nuevo]        (♥) │  foto 4:3 object-cover; badge de estado arriba a la izquierda;
│                         │  botón de favorito arriba a la derecha
│          FOTO           │
│                   ▣ 5   │  número de fotos
├─────────────────────────┤
│ $ 450.000  [Negociable] │  precio grande con números tabulares; badge ámbar
│ Televisor Samsung 50"   │  título, máximo 2 líneas (line-clamp-2)
│ 4K Smart TV             │
│ ● Funciona · Medellín   │  indicador de funcionamiento + ciudad
│ hace 2 h                │  tiempo relativo, color atenuado
└─────────────────────────┘
```

Todos los símbolos del dibujo son íconos de lucide en la implementación, no caracteres. La tarjeta entera es un enlace; el favorito es un botón aparte (no anida enlaces). Imagen con `srcset` (`sm 400w, md 800w`), `sizes` acorde a la grilla, `loading="lazy"`, `decoding="async"` y relación de aspecto fija para que no haya saltos de layout. Si no hay imagen: fondo `muted` con el ícono de la categoría.

**Detalle (`/p/:id/:slug`)**

```
Inicio › Televisores y video › Televisores
┌───────────────────────────────┬────────────────────────┐
│ Galería: foto grande 4:3      │ Título                 │
│ [mini][mini][mini][mini]      │ $ 450.000 [Negociable] │
│                               │ [Como nuevo][Funciona] │
│ Descripción                   │ Medellín · hace 2 h    │
│ Ficha técnica (2 columnas)    │ [ Contactar        ]   │
│ Falla reportada (si aplica)   │ [ Hacer oferta     ]   │
│ Entrega y garantía            │ WhatsApp · ♥ · Compartir│
│ Consejos de seguridad         │ ── Vendedor ──         │
│                               │ Avatar Nombre ★4,8 (12)│
│                               │ En Ecológica desde 2025│
└───────────────────────────────┴────────────────────────┘
Publicaciones similares  [tarjeta][tarjeta][tarjeta][tarjeta]
```

- Columna derecha `sticky`. En móvil: galería a todo el ancho con deslizamiento, contenido en una columna y **barra inferior fija** con precio y "Contactar".
- Visor a pantalla completa con teclado (flechas, Esc) y gestos.
- Vista del dueño: en vez de contactar, "Editar", "Pausar/Reanudar", "Marcar como vendida", más vistas, favoritos y conversaciones.
- Avisos según estado: Reservado, Vendido, Pausada, Vencida (con "Renovar") u Oculta (con el motivo, solo para el dueño).
- "Compartir" usa la Web Share API y, si no existe, copia el enlace con un toast.
- "Reportar" en un menú secundario (⋯).

**Vender (`/vender`): asistente de 5 pasos**
1. **¿Qué vendes?** Grupo de categoría (tarjetas con ícono) → categoría hoja → título. Al continuar se crea el borrador.
2. **Detalles:** marca, modelo, año, estado (tarjetas de selección con descripción corta), funcionamiento (tarjetas), falla (aparece si no funciona perfectamente), atributos dinámicos de la categoría y descripción con contador y consejos.
3. **Fotos:** arrastrar y soltar o elegir (en móvil abre cámara o galería), previsualización, progreso por foto, reordenar arrastrando, elegir portada, borrar. Consejos: "de frente, la placa con el modelo, funcionando y los detalles o golpes".
4. **Precio y entrega:** precio con separador de miles mientras se escribe, negociable, ciudad (combobox), barrio, opciones de entrega y garantía.
5. **Revisar y publicar:** vista previa como tarjeta y como detalle resumido; "Publicar".

Cada "Siguiente" guarda el borrador (PATCH); si el usuario sale, lo retoma desde Mis publicaciones › Borradores. Stepper visible con pasos completados. En escritorio, vista previa de la tarjeta en vivo a la derecha. Validación por paso con Zod (mismos límites que el backend); los errores del backend se pintan en los campos con `setError`. Editar una publicación usa el mismo asistente con los pasos desbloqueados.

**Mis publicaciones (`/mis-publicaciones`)**
Pestañas con contador: Activas, Reservadas, Pausadas, Borradores, Vencidas, Vendidas, Ocultas. Fila o tarjeta con foto, título, precio, estado, vistas, favoritos, conversaciones y días para vencer, más acciones según estado. Las acciones destructivas se confirman con `AlertDialog`.

**Mensajes (`/mensajes`)**
- Escritorio: dos paneles (lista y conversación). Móvil: uno a la vez.
- Lista: avatar y nombre de la otra parte, miniatura y título de la publicación, último mensaje, hora y punto de no leído.
- Conversación: encabezado con la publicación (foto, precio, estado) y acciones (vendedor: "Reservar para esta persona", "Marcar como vendida"; comprador: "Hacer oferta"); burbujas (propias a la derecha en color primario, ajenas a la izquierda en `muted`); separadores por día; mensajes de sistema centrados y pequeños; burbuja de oferta con monto, estado y botones Aceptar/Rechazar o Retirar; editor que crece solo (Enter envía, Shift+Enter salta línea); respuestas rápidas cuando la conversación está vacía; aviso de seguridad fijo arriba.
- Polling: conversación abierta cada 4 s con `after_id`; lista cada 15 s; contadores del header cada 30 s. Todo se pausa cuando la pestaña no está visible. Los mensajes nuevos se anuncian a lectores de pantalla (`aria-live="polite"`).
- Envío optimista: el mensaje aparece al instante con estado "enviando" y, si falla, "No se envió · Reintentar".

**Favoritos, Notificaciones, Cuenta y Perfil público**
- Favoritos: grilla de tarjetas; las vendidas o no disponibles aparecen atenuadas con su aviso. Quitar un favorito es optimista y tiene "Deshacer" en el toast.
- Notificaciones: menú desplegable desde la campana (últimas 10) y página completa; "Marcar todo como leído".
- Cuenta: Perfil (datos, avatar, teléfono y opción de WhatsApp), Seguridad (cambiar contraseña, cerrar sesión en todos los dispositivos, eliminar cuenta), Compras y Ventas (con botón "Calificar" si está pendiente).
- Perfil público: encabezado con avatar, nombre, ciudad, miembro desde, reputación e insignias, aparatos reutilizados; pestañas Publicaciones y Reseñas.

**Autenticación**
Diseño de dos columnas en escritorio (formulario e ilustración o foto con el mensaje de marca), una columna en móvil. Mostrar/ocultar contraseña, indicador de requisitos, mensajes de error en el campo, redirección a `next` después de entrar.

**Administración (`/admin`)**
Layout con barra lateral. Dashboard con tarjetas de métricas y dos gráficos (publicaciones nuevas por día y activas por categoría). Tablas con paginación y filtros del lado del servidor. Reportes: cola con panel lateral de detalle (objetivo, historial, acciones). Categorías: árbol, edición y editor del `attribute_schema` con vista previa del formulario que genera. Auditoría: tabla filtrable.

### 10.4 Patrones de datos

- **Query keys** por feature (`listingKeys.list(filters)`, `listingKeys.detail(id)`…). Las mutaciones invalidan lo que afectan.
- `staleTime`: categorías y ubicaciones `Infinity`; detalle 60 s; listados 30 s; contadores 0 con `refetchInterval`.
- **Optimismo** en favoritos, marcar notificaciones como leídas y envío de mensajes, con rollback si falla.
- **Formularios:** RHF + Zod; los esquemas viven en `features/*/schemas.ts` y copian los límites del backend.
- **`ApiError`:** el cliente convierte el sobre de error en una clase con `status`, `code`, `message` y `fields`. Un helper aplica `fields` a RHF; el resto se muestra con toast.
- **Formato:** `formatPrice(450000)` → "$ 450.000" (`Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })`); fechas relativas con `formatDistanceToNowStrict` en español ("hace 2 horas"); fechas absolutas en `America/Bogota`.
- **Etiquetas de enums** centralizadas en `lib/constants.ts` (sección 12.1).

---

## 11. Sistema de diseño

### 11.1 Dirección

Cálido, confiable y ordenado: un mercado de barrio bien organizado, no una tienda de lujo ni una plantilla genérica. Fondos blanco cálido, verde bosque como color de marca, ámbar para lo que debe resaltar, fotos de los productos como protagonistas y mucho aire entre elementos.

**Evitar:** degradados morados o azules genéricos, sombras pesadas, borde y sombra a la vez en todo, más de dos familias tipográficas, gris claro ilegible, colores distintos para botones de la misma jerarquía, centrar todo, emojis como íconos, Lorem ipsum.

### 11.2 Color

Los tokens se definen como variables CSS en `styles/globals.css` y se conectan a Tailwind v4 con `@theme inline`, siguiendo la convención de shadcn/ui.

| Token | Claro | Uso |
|---|---|---|
| `--background` | `#FAF9F6` | Fondo general (blanco cálido) |
| `--foreground` | `#1C1B18` | Texto principal |
| `--card`, `--popover` | `#FFFFFF` | Superficies |
| `--primary` | `#1F5C46` | Verde bosque: botón principal, enlaces, foco |
| `--primary-foreground` | `#FFFFFF` | |
| `--secondary` | `#EEF3EF` | Botón secundario (verde muy suave) |
| `--secondary-foreground` | `#1F5C46` | |
| `--muted` | `#F2F0EA` | Fondos de sección, fondo de imágenes |
| `--muted-foreground` | `#6B675F` | Texto secundario (≈ 5,3:1 sobre el fondo) |
| `--accent` | `#EEF3EF` | Hover de menús de shadcn (**no** es el ámbar) |
| `--accent-foreground` | `#1C1B18` | |
| `--border`, `--input` | `#E5E2D9` | |
| `--ring` | `#1F5C46` | |
| `--destructive` | `#B42318` | |
| `--highlight` | `#E9A23B` | Ámbar: "Negociable", "Bajó de precio", estrellas |
| `--highlight-foreground` | `#3D2A06` | |
| `--success` | `#1F7A4D` | |
| `--warning` | `#9A5B00` | |
| `--info` | `#1E5A8A` | |

> En shadcn, `--accent` es el fondo de hover de menús y listas. El ámbar de marca va en un token propio (`--highlight`) para no teñir todos los menús.

**Badges de estado del artículo:**

| Estado | Fondo | Texto |
|---|---|---|
| Como nuevo | `#E6F0EA` | `#1F5C46` |
| Buen estado | `#E3EEF5` | `#1E5A8A` |
| Con detalles de uso | `#FBF0DC` | `#8A5A00` |
| Para repuestos | `#EFEDE8` | `#57534B` |

**Modo oscuro (opcional, fase 8):** `--background #111412`, `--card #181C19`, `--foreground #ECEBE6`, `--muted #1F2420`, `--muted-foreground #A3A097`, `--border #2A302B`, `--primary #5DB58D`, `--primary-foreground #0B1F16`, `--highlight #F0B252`. Verifica contraste AA de cada par antes de activarlo.

### 11.3 Tipografía

- **Títulos:** Bricolage Grotesque (600–700), `letter-spacing: -0.02em`, `line-height: 1.15`.
- **Interfaz y texto:** Inter (400, 500, 600), `line-height: 1.5`. Precios y contadores con `font-variant-numeric: tabular-nums`.
- Escala: 12 · 14 · 16 · 18 · 20 · 24 · 30 · 36 · 48 px. Texto base de 16 px; metadatos nunca por debajo de 13 px. En los inputs, 16 px mínimo para que iOS no haga zoom.
- Fuentes alojadas con `@fontsource-variable/*` (sin CDN externo).

### 11.4 Espacio, forma y elevación

- Escala de espaciado de 4 px. Contenedor máximo de 1280 px; márgenes laterales de 16 px (móvil), 24 px (tablet) y 32 px (escritorio). Separación de grilla de 16 px en móvil y 24 px en escritorio.
- Radios: 6 px (badges pequeños), 10 px (inputs y botones), 14 px (tarjetas), 20 px (modales y sheets), completo (chips y avatares). `--radius: 0.75rem` como base de shadcn.
- Sombras: tarjeta `0 1px 2px rgb(28 27 24 / .06)`; hover `0 8px 24px -8px rgb(28 27 24 / .18)`. Las tarjetas llevan borde **o** sombra, no ambos con fuerza.
- Áreas táctiles de 44 × 44 px como mínimo.

### 11.5 Movimiento

- Duraciones de 150–220 ms con `cubic-bezier(0.2, 0.8, 0.2, 1)`.
- Tarjeta en hover (solo con puntero fino): sube 2 px, sombra de hover y la imagen escala a 1,03 dentro de su contenedor.
- Favorito: pequeño "pop" (1 → 1,15 → 1) al marcar.
- Sheets y diálogos: entrada con deslizamiento corto y opacidad.
- Skeletons con un brillo muy sutil.
- Sin transiciones entre páginas, sin animar acciones de teclado ni listas que se actualizan por polling.
- Con `prefers-reduced-motion: reduce`, se quitan desplazamientos y escalas (solo cambios de opacidad).

### 11.6 Íconos e imágenes

- lucide-react, trazo 1,75, tamaños 16, 20 y 24. Ejemplos por categoría: `tv`, `washing-machine`, `refrigerator`, `microwave`, `cooking-pot`, `air-vent`, `fan`, `speaker`, `laptop`, `monitor`, `printer`, `smartphone`, `gamepad-2`, `wrench`.
- Fotos en 4:3 con `object-cover` sobre fondo `muted`. Sin foto: ícono de la categoría centrado.

### 11.7 Componentes

- **De shadcn/ui:** Button, Input, Textarea, Select, Checkbox, RadioGroup, Switch, Label, Form, Dialog, AlertDialog, Sheet, DropdownMenu, Popover, Command (combobox de ciudad), Tabs, Badge, Avatar, Skeleton, Tooltip, Separator, Card, Breadcrumb, Pagination, Table, Sonner.
- **Propios:** ListingCard, ListingGrid, ListingGallery + Lightbox, PriceTag, ConditionBadge, FunctionalBadge, StatusBadge, SellerCard, RatingStars, SearchBar, CategoryGrid, FilterPanel, ActiveFilterChips, SortSelect, CityCombobox, AttributeFields (formulario dinámico), ImageUploader, PublishWizard + Stepper, ConversationList, MessageThread, MessageBubble, OfferBubble, QuickReplies, NotificationBell, EmptyState, ErrorState, ConfirmDialog, ImpactCounter, Header, Footer, BottomNav, PageHeader, StatCard, DataTable.
- Cada componente maneja sus estados: cargando, vacío, error, deshabilitado y foco visible.

### 11.8 Accesibilidad y responsive

- WCAG 2.2 AA: contraste, foco visible (`ring` de 2 px), navegación completa con teclado, `label` en todos los campos, errores asociados con `aria-describedby`, `alt` de las fotos con el título de la publicación ("Foto 2 de 5: Televisor Samsung 50"").
- Se prueba en 375, 768, 1024 y 1280 px. Nada se corta ni se desborda con títulos largos, precios de 9 dígitos, nombres largos o sin fotos.
- Altura de pantalla completa con `dvh`, no `vh`. Sin resaltado azul al tocar (`-webkit-tap-highlight-color: transparent`) y hover solo con `@media (hover: hover)`.

---

## 12. Contenido, textos y páginas legales

### 12.1 Etiquetas de enums

| Enum | Valor → Texto |
|---|---|
| condition | `like_new` Como nuevo · `good` Buen estado · `fair` Con detalles de uso · `for_parts` Para repuestos |
| functional_status | `working` Funciona perfectamente · `partially_working` Funciona con fallas · `not_working` No funciona |
| delivery_options | `pickup` Recoger en el sitio · `seller_delivers` El vendedor lo lleva · `shipping_agreed` Envío a convenir |
| listing status | `draft` Borrador · `active` Activa · `paused` Pausada · `reserved` Reservada · `sold` Vendida · `expired` Vencida · `hidden` Oculta por moderación · `deleted` Eliminada |
| report reason | `prohibited_item` Artículo prohibido o robado · `fraud` Posible estafa · `wrong_info` Información falsa o engañosa · `offensive` Contenido ofensivo · `spam` Spam o publicación repetida · `other` Otro motivo |

Descripciones cortas para las tarjetas de estado del asistente:
- **Como nuevo:** sin marcas de uso visibles, funciona como el primer día.
- **Buen estado:** marcas de uso leves, todo funciona.
- **Con detalles de uso:** rayones, golpes o piezas desgastadas; se explican en la descripción.
- **Para repuestos:** no funciona o le faltan piezas; sirve para reparar o aprovechar partes.

### 12.2 Textos clave

- Hero: **"Dale una segunda vida a tus electrodomésticos"** · "Compra y vende televisores, lavadoras, neveras y más, cerca de ti. Lo que ya no usas puede ser justo lo que alguien necesita."
- Búsqueda: "Busca un televisor, una lavadora, una nevera…"
- Cómo funciona: **Publica** ("Sube fotos y completa la ficha en 3 minutos") · **Conversa** ("Resuelve dudas y recibe ofertas sin salir de Ecológica") · **Concreta** ("Revisa el aparato funcionando, paga al recibir y califica").
- Impacto: "{n} aparatos reutilizados · {kg} kg que no terminaron en la basura (estimado)".
- Sin resultados: "No encontramos resultados para «{q}». Prueba con menos filtros o con otra palabra."
- Favoritos vacío: "Aún no tienes favoritos. Toca el corazón en una publicación para guardarla aquí."
- Mensajes vacío: "Cuando le escribas a alguien o te escriban, verás la conversación aquí."
- Aviso en el chat: "Por tu seguridad: revisa el aparato funcionando antes de pagar y nunca hagas pagos por adelantado."
- Respuestas rápidas: "Hola, ¿sigue disponible?" · "¿Cuál es el último precio?" · "¿Dónde lo puedo ver funcionando?" · "¿Tiene alguna falla que deba saber?"
- Error de red: "No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo."
- Mensaje de WhatsApp prellenado: "Hola, vi tu publicación «{título}» en Ecológica. ¿Sigue disponible?"

### 12.3 Páginas de contenido

- **Cómo funciona** y **Consejos de seguridad** (encontrarse en lugares públicos y de día, probar el aparato conectado, revisar la placa con el modelo, no pagar por adelantado, desconfiar de precios demasiado bajos, no compartir códigos de verificación).
- **Artículos prohibidos:** robados o sin procedencia, falsificados, aparatos con gas refrigerante manipulado o con fugas, baterías infladas o dañadas, cualquier cosa fuera del rubro.
- **Términos** y **Privacidad:** textos provisionales y claros, marcados en el código con `TODO legal`. La política de privacidad debe mencionar el tratamiento de datos personales conforme a la Ley 1581 de 2012. Antes de producción, los debe revisar un abogado.

---

## 13. Datos semilla

`python -m scripts.seed` es idempotente. `--reset` borra y recrea la base; `--many N` agrega N publicaciones aleatorias para pruebas de rendimiento. Nunca se ejecuta en producción (`ENV=production` lo bloquea).

**Contenido:**
- Usuario admin desde `ADMIN_EMAIL` y `ADMIN_PASSWORD`, más 6 usuarios demo con contraseña `Demo1234!` (documentados en el README, solo para desarrollo).
- Los 32 departamentos de Colombia y Bogotá D. C., cada uno con su capital y sus municipios principales (JSON en `app/seed/data/colombia.json`).
- Categorías con sus esquemas y pesos de referencia (abajo).
- ~60 publicaciones repartidas en categorías, ciudades, estados del artículo y estados de publicación, con 2–4 imágenes generadas con Pillow (fondo de color suave por categoría y el nombre del aparato; nada descargado de internet).
- Conversaciones con mensajes, algunas ofertas, 6 ventas con reseñas y 3 reportes abiertos.

**Categorías, atributos y peso de referencia.** Los pesos son estimados para el contador de impacto: hay que validarlos y se pueden editar desde el admin.

| Grupo | Categoría hoja | Atributos (`*` obligatorio, `F` filtrable) | Peso ref. |
|---|---|---|---|
| Televisores y video | Televisores | screen_size_in* F, resolution F, panel, smart_tv F, includes_remote, includes_base | 12 kg |
| | Proyectores | brightness_lumens, resolution F | 3 kg |
| Lavado y secado | Lavadoras | capacity_kg* F, load_type F (Carga superior, Carga frontal), washer_type (Automática, Semiautomática, Doble tina), voltage (110 V, 220 V) | 60 kg |
| | Secadoras | capacity_kg* F, energy (Eléctrica, Gas) | 40 kg |
| | Centros de lavado | capacity_kg* F, voltage | 85 kg |
| Refrigeración | Neveras | capacity_l* F, fridge_type F (Una puerta, Dos puertas, Side by side, French door), no_frost F, has_dispenser | 65 kg |
| | Congeladores | capacity_l* F, freezer_type (Horizontal, Vertical) | 50 kg |
| | Minibares | capacity_l F | 20 kg |
| Cocina | Estufas | stove_type* F (Gas natural, Gas propano, Eléctrica, Inducción), burners F, has_oven F | 35 kg |
| | Hornos | oven_type (Gas, Eléctrico), capacity_l | 25 kg |
| | Microondas | capacity_l F, power_w, has_grill | 12 kg |
| | Pequeños de cocina | appliance_type (Licuadora, Freidora de aire, Cafetera, Sanduchera, Otro) | 3 kg |
| Climatización | Aires acondicionados | btu* F, ac_type F (Ventana, Minisplit, Portátil), inverter F, voltage | 30 kg |
| | Ventiladores | fan_type (Pedestal, Torre, Techo, Mesa) | 5 kg |
| | Calentadores | heater_type (Gas, Eléctrico, De paso), capacity_l | 15 kg |
| Audio | Equipos de sonido y parlantes | audio_type (Minicomponente, Barra de sonido, Parlante, Teatro en casa), bluetooth F | 8 kg |
| Computación | Computadores | computer_type* F (Portátil, Escritorio, Todo en uno), processor, ram_gb F, storage_gb F, storage_type (HDD, SSD) | 4 kg |
| | Monitores | screen_size_in F, resolution | 5 kg |
| | Impresoras | printer_type (Tinta, Láser), wifi | 6 kg |
| Celulares y tablets | Celulares y tablets | device_type (Celular, Tablet), storage_gb F, ram_gb, battery_health_pct, unlocked F | 0,3 kg |
| Videojuegos | Consolas | platform (texto), controllers_included | 3 kg |
| Hogar | Aspiradoras y planchas | appliance_type (Aspiradora, Robot aspiradora, Plancha) | 4 kg |
| Repuestos | Repuestos y partes | part_for (texto), compatible_brand | 2 kg |

---

## 14. Calidad: pruebas, lint y CI

### 14.1 Convenciones de código

- **Python:** ruff (lint y formato), tipos en todas las funciones, mypy sobre `app/`. Schemas `XCreate`, `XUpdate`, `XOut` con `model_config = ConfigDict(from_attributes=True)`. Nada de lógica en routers.
- **TypeScript:** `strict`, sin `any`, ESLint + Prettier, alias `@/`. Componentes en `PascalCase.tsx`, hooks `useAlgo.ts`, utilidades en `camelCase.ts`.
- **Git:** Conventional Commits (`feat:`, `fix:`, `test:`, `chore:`…), al menos un commit por fase.

### 14.2 Pruebas del backend (pytest)

BD SQLite temporal por prueba (archivo en `tmp_path`, para que WAL y FTS5 se comporten igual que en real), con migraciones aplicadas o `create_all` + creación de FTS. Factories para usuarios, publicaciones y conversaciones. Cobertura ≥ 80 % en `app/services`.

Casos obligatorios:
- **Auth:** registro duplicado → 409; login incorrecto → 401 con mensaje genérico; refresh rota el token; reusar un refresh revocado revoca la familia; restablecer contraseña cierra todas las sesiones; usuario suspendido → 403 con un access token todavía válido.
- **Publicaciones:** publicar sin fotos → 422 con `fields.images`; editar una ajena → 404; tabla de transiciones completa (permitidas e inválidas) parametrizada; validación de atributos por categoría (clave desconocida, tipo, mínimo, obligatorio); `fault_description` condicional; límite de activas; baja de precio notifica a quienes la tienen en favoritos.
- **Búsqueda:** entradas con `"`, `-`, `*`, `(`, `NEAR`, emojis o solo espacios no producen 500; "television" encuentra "Televisión"; "lavadoras" encuentra "Lavadora"; filtros combinados; filtro de atributo fuera de la lista blanca → 422; vendedor suspendido no aparece; paginación estable.
- **Imágenes:** un `.jpg` que no es imagen → 422; archivo > límite → 413; la foto guardada no conserva EXIF; máximo 10; reordenar cambia la portada.
- **Chat y ofertas:** no se contacta lo propio; un tercero no lee una conversación (404); contadores de no leídos; una oferta pendiente por comprador; aceptar → reservada y las demás rechazadas; las ofertas vencen.
- **Ventas y reseñas:** reseñar una venta inexistente o ajena → 404; reseñar dos veces o fuera de la ventana de 30 días → 409; una vez por parte; rating fuera de 1–5 → 422; la reputación se recalcula; ocultar una reseña la excluye del promedio.
- **Admin:** no admin → 403; ocultar una publicación la saca de la búsqueda y deja auditoría; suspender revoca sesiones.

### 14.3 Pruebas del frontend

- **Vitest + Testing Library:** `formatPrice`, fechas relativas, parseo de filtros desde la URL, esquemas Zod, `ListingCard` (con y sin foto, título larguísimo), `AttributeFields` a partir de un esquema, lógica de refresh compartido del cliente de API.
- **Playwright (E2E):** recorrido completo — registro → verificación (token tomado del log o de un endpoint solo de pruebas habilitado con `ENV=test`) → publicar con fotos → buscarla → otro usuario la contacta y oferta → aceptar → marcar vendida → reseñas mutuas. Además: navegación con teclado del asistente y vista móvil (375 px) del detalle y del chat. Auditoría de accesibilidad con `@axe-core/playwright` en inicio, explorar, detalle y vender, sin violaciones serias.

### 14.4 CI

`.github/workflows/ci.yml` con dos jobs:
- **backend:** `uv sync`, `ruff check`, `ruff format --check`, `mypy app`, `pytest`.
- **frontend:** `npm ci`, `lint`, `typecheck`, `vitest run`, `build`.
El E2E puede ir en un job aparte, manual o nocturno.

---

## 15. Configuración y ejecución local

### 15.1 Requisitos

Python 3.12+, `uv`, Node.js LTS y npm. Los comandos están en PowerShell (Windows).

> **Ojo con OneDrive:** si el proyecto está dentro de una carpeta sincronizada por OneDrive, la sincronización puede bloquear el archivo SQLite (con WAL se generan `app.db-wal` y `app.db-shm`) y volverse muy lenta con `node_modules` y `.venv`. Lo recomendado es mover el repositorio fuera de OneDrive (por ejemplo `C:\dev\ecologica`) o, como mínimo, poner `DATABASE_URL` y `MEDIA_DIR` en una carpeta no sincronizada.

### 15.2 Backend

```powershell
cd backend
uv sync
Copy-Item .env.example .env        # y edita SECRET_KEY y ADMIN_PASSWORD
uv run alembic upgrade head
uv run python -m scripts.seed      # datos de demo
uv run fastapi dev app/main.py     # http://localhost:8000/docs
```

### 15.3 Frontend

```powershell
cd frontend
npm install
npm run dev                        # http://localhost:5173 (proxy /api y /media → :8000)
npm run gen:api                    # con el backend corriendo: regenera src/types/api.d.ts
```

### 15.4 Calidad

```powershell
cd backend;  uv run ruff check .; uv run ruff format --check .; uv run mypy app; uv run pytest
cd frontend; npm run lint; npm run typecheck; npm test; npx playwright test
```

### 15.5 Variables de entorno (`backend/.env.example`)

```dotenv
APP_NAME=Ecológica
ENV=development                       # development | test | production
SECRET_KEY=cambia-esto-por-un-valor-largo-y-aleatorio
DATABASE_URL=sqlite:///./data/app.db
FRONTEND_ORIGIN=http://localhost:5173
ACCESS_TOKEN_MINUTES=15
REFRESH_TOKEN_DAYS=30
REQUIRE_EMAIL_VERIFICATION=true
EMAIL_BACKEND=console                 # console | smtp
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
EMAIL_FROM=no-reply@ecologica.local
MEDIA_DIR=./media
MAX_UPLOAD_MB=8
MAX_IMAGES_PER_LISTING=10
MAX_ACTIVE_LISTINGS=30
LISTING_EXPIRATION_DAYS=60
OFFER_EXPIRATION_HOURS=48
OFFER_MIN_RATIO=0.5
CURRENCY=COP
TIMEZONE=America/Bogota
RUN_JOBS=true
ADMIN_EMAIL=admin@ecologica.local
ADMIN_PASSWORD=
```

`.gitignore` debe incluir: `.env`, `backend/data/`, `backend/media/`, `.venv/`, `node_modules/`, `dist/`, `playwright-report/`, `test-results/`, `__pycache__/`, `.pytest_cache/`, `.mypy_cache/`, `.ruff_cache/`.

### 15.6 Producción (referencia)

Un solo servidor: Uvicorn con **un worker** detrás de Caddy o Nginx (HTTPS, compresión, CSP, sirve `frontend/dist` y `/media` con caché larga, y reenvía `/api` al backend). Copias de seguridad diarias con `scripts/backup.py` (API de backup de `sqlite3`, que funciona con la base en uso) más la carpeta `media/`.

---

## 16. Plan de trabajo por fases

### Fase 0 — Cimientos

Backend
- [x] Estructura de carpetas (3.2), `pyproject.toml`, ruff, mypy y pytest configurados.
- [x] `config.py` con pydantic-settings y `.env.example`.
- [x] `database.py`: engine, PRAGMAs, `SessionLocal`, `get_db`, `Base`, `UTCDateTime`.
- [x] Alembic con `render_as_batch=True` y `include_object` para FTS.
- [x] `errors.py`: `AppError`, subclases y handlers (incluidos 422 de Pydantic traducidos y 500 genérico) con el sobre estándar.
- [x] Middlewares: request id, logs, CORS, cabeceras de seguridad. Rate limiter registrado.
- [x] `GET /api/v1/health`. `conftest.py` con BD temporal y `TestClient`.

Frontend
- [x] Vite + React + TS strict, alias `@/`, ESLint, Prettier y Vitest.
- [x] Tailwind v4 + shadcn/ui con los tokens de la sección 11 y las fuentes.
- [x] Router con `RootLayout` (Header, Footer, BottomNav), páginas provisionales, 404 y `errorElement`.
- [x] `lib/api.ts` con `ApiError`, `QueryClientProvider`, Toaster, proxy de Vite y script `gen:api`.

Aceptación: ambos servidores arrancan; `/docs` carga; el inicio muestra header, footer y barra inferior móvil con el diseño; lint y pruebas pasan.

### Fase 1 — Cuentas y autenticación

Backend
- [x] Modelos y migración: `users`, `refresh_tokens`, `user_tokens`.
- [x] `security.py` (Argon2id, JWT, tokens) y backends de correo (console, smtp) con plantillas de verificación y restablecimiento.
- [x] Endpoints de `/auth` y `/users/me` (sin avatar todavía si las imágenes no existen; el avatar puede cerrarse en la fase 2).
- [x] `get_current_user`, `get_optional_user`, `require_admin`; rate limits de auth; admin creado desde el seed.
- [x] Pruebas de auth de la sección 14.2.

Frontend
- [x] Páginas `/ingresar`, `/registro`, `/recuperar`, `/restablecer`, `/verificar`.
- [x] `AuthProvider` con restauración silenciosa de sesión; refresh compartido; guardas `RequireAuth` y `RequireAdmin` con `next`.
- [x] Menú del avatar; `/cuenta` (perfil) y `/cuenta/seguridad` (contraseña, cerrar todas las sesiones, eliminar cuenta); banner de verificación.

Aceptación: registrarse → abrir el enlace impreso en la consola → verificar → entrar → recargar la página conserva la sesión → salir. Reusar una cookie de refresh vieja cierra todas las sesiones.

### Fase 2 — Publicar

Backend
- [x] Modelos y migraciones: `departments`, `cities`, `categories`, `listings`, `listing_images`, `listing_views`, FTS5 con triggers.
- [x] Seed de ubicaciones y categorías con esquemas.
- [x] Servicio de atributos (validación por esquema) y máquina de estados.
- [x] Pipeline de imágenes y `LocalStorage`; avatar de usuario.
- [x] Endpoints de catálogo, ubicaciones, CRUD y transiciones de publicaciones, imágenes y `/me/listings`.
- [x] Pruebas de publicaciones e imágenes de la sección 14.2.

Frontend
- [x] Asistente `/vender` de 5 pasos con autoguardado, `AttributeFields`, `CityCombobox` e `ImageUploader` (reordenar, portada, progreso, reducción previa).
- [x] Edición en `/vender/:id`.
- [x] `/mis-publicaciones` con pestañas, métricas y acciones según estado.

Aceptación: desde un viewport de 375 px se publica una lavadora con 3 fotos en menos de 3 minutos; las fotos quedan en WebP y sin EXIF; una transición inválida responde 409 y la UI lo explica; un borrador abandonado se retoma donde quedó.

### Fase 3 — Explorar, buscar y ver

Backend
- [x] `GET /listings` con búsqueda FTS segura, filtros, filtros de atributos, orden y paginación.
- [x] `GET /listings/{id}` con vistas, `permissions` y atributos resueltos; `/similar`.
- [x] `GET /stats/impact` (devuelve 0 hasta la fase 6).
- [x] Seed de ~60 publicaciones con imágenes generadas y opción `--many`.
- [x] Pruebas de búsqueda de la sección 14.2.

Frontend
- [x] Inicio completo (sección 10.3).
- [x] Explorar y categoría: filtros en la URL, panel y sheet móvil, chips, orden, paginación, skeletons, vacío y error.
- [x] Detalle: galería con visor, bloques de información, ficha técnica, vista del dueño, avisos por estado, barra fija en móvil, similares.
- [x] SearchBar del header con búsquedas recientes.

Aceptación: "television samsung" encuentra "Televisión Samsung 50''"; los filtros combinados generan un enlace que, abierto en otra pestaña, muestra lo mismo; el botón atrás conserva filtros y scroll; p95 < 150 ms con 5.000 publicaciones.

### Fase 4 — Favoritos y perfiles públicos

Backend
- [x] `favorites`, `is_favorite` en tarjetas y detalle, contador atómico.
- [x] `/users/{id}`, `/users/{id}/listings`, `/users/{id}/reviews` (vacío hasta la fase 6).
- [x] Baja de precio (`previous_price`, `price_dropped_at`); la notificación se conecta en la fase 5.

Frontend
- [x] Favorito optimista en tarjeta y detalle (pide iniciar sesión si no hay sesión y vuelve a la misma página).
- [x] `/favoritos` con "Deshacer".
- [x] `/u/:id` y `SellerCard` enlazado al perfil.
- [x] Badge "Bajó de precio" con precio anterior tachado.

Aceptación: el corazón responde al instante y revierte si falla; un visitante que toca el corazón vuelve, tras entrar, a la misma publicación ya marcada.

### Fase 5 — Mensajes, ofertas y notificaciones

Backend
- [x] Modelos y migración: `conversations`, `messages`, `offers`, `notifications`.
- [x] Servicios de chat, ofertas y notificaciones (con agrupación) y `/me/counters`.
- [x] Reserva y quitar reserva; `/listings/{id}/interested`.
- [x] Tareas periódicas: vencimiento de ofertas y publicaciones, avisos de vencimiento; notificación `price_drop`.
- [x] Pruebas de chat y ofertas de la sección 14.2.

Frontend
- [x] "Contactar" (diálogo con respuestas rápidas) → conversación.
- [x] `/mensajes` de dos paneles, polling con `after_id`, envío optimista, burbujas de oferta y de sistema, aviso de seguridad.
- [x] Diálogo "Hacer oferta" con validación de monto mínimo.
- [x] Badges del header, `NotificationBell` y `/notificaciones`.

Aceptación: en dos navegadores (normal e incógnito) dos usuarios conversan y ven los mensajes nuevos en ≤ 5 s; aceptar una oferta reserva la publicación y rechaza las demás con aviso; los badges se actualizan en ≤ 30 s.

### Fase 6 — Ventas, reseñas y reputación

Backend
- [x] Modelos y migración: `sales`, `reviews`.
- [x] `mark-sold` con comprador o venta externa; `sales_count`; notificaciones `sale_completed` y `review_received`.
- [x] Reseñas con ventana de 30 días y recálculo de reputación; insignias.
- [x] `/me/purchases`, `/me/sales`; impacto real en `/stats/impact` y en el perfil.
- [x] Pruebas de ventas y reseñas de la sección 14.2.

Frontend
- [x] Diálogo "Marcar como vendida" (lista de interesados o venta externa, precio final).
- [x] `/cuenta/compras` y `/cuenta/ventas` con "Calificar"; diálogo de reseña (estrellas accesibles con teclado + comentario).
- [x] `RatingStars` e insignias en `SellerCard` y perfil; pestaña de reseñas; `ImpactCounter` con datos reales.

Aceptación: tras marcar vendida con comprador, ambos reciben la invitación, cada uno califica una sola vez y el promedio del perfil cambia; el contador de impacto del inicio aumenta.

### Fase 7 — Moderación y administración

Backend
- [x] Modelos y migración: `reports`, `audit_logs`.
- [x] `POST /reports` y todos los endpoints de `/admin` con auditoría.
- [x] Ocultar y restaurar publicaciones y reseñas; suspender y reactivar usuarios (revoca sesiones); CRUD de categorías con validación de esquema.
- [x] Pruebas de admin de la sección 14.2.

Frontend
- [x] `ReportDialog` para publicación, usuario, mensaje y reseña.
- [x] `/admin`: dashboard con métricas y gráficos, cola de reportes con panel lateral, tablas de publicaciones y usuarios, categorías con editor de esquema y vista previa, auditoría.

Aceptación: un reporte resuelto con "ocultar" saca la publicación de la búsqueda al instante, notifica al vendedor y a quien reportó, y queda en la auditoría; un usuario no admin que abre `/admin` ve la página 404 y la API le responde 403.

### Fase 8 — Pulido y cierre

- [x] Páginas de ayuda, términos y privacidad (12.3); favicon y `manifest.webmanifest`.
- [x] Pase de diseño completo: espaciados, jerarquía, estados vacíos y de error en todas las pantallas; pruebas con datos extremos (títulos de 80 caracteres sin espacios, precio de 100 millones, nombres largos, sin fotos, 0 y 10.000 resultados).
- [x] Accesibilidad: recorrido completo con teclado, axe sin violaciones serias, contraste verificado.
- [x] Rendimiento: rutas lazy, imágenes con `srcset`, revisión del bundle, `EXPLAIN QUERY PLAN` de las consultas principales.
- [ ] Modo oscuro (opcional) con selector en el menú. *No se hizo en la v1; ver §19.*
- [x] E2E de Playwright del recorrido completo y en móvil.
- [x] README final (instalación, credenciales demo, comandos, arquitectura en breve), `scripts/backup.py` y CI en verde. *Los mismos comandos del CI pasan en local; el workflow aún no ha corrido en GitHub.*

Aceptación: el recorrido E2E completo pasa en CI; la app se ve y se usa bien en 375, 768 y 1280 px; no hay errores en la consola del navegador.

---

## 17. Definición de terminado (para cada funcionalidad)

- [ ] Reglas de negocio implementadas en el servicio, con pruebas de backend que pasan (casos felices, permisos y errores).
- [ ] Endpoint documentado en OpenAPI y tipos del frontend regenerados (`npm run gen:api`) sin errores de TypeScript.
- [ ] Estados de carga, vacío, error y éxito resueltos en la UI.
- [ ] Responsive en 375, 768 y 1280 px; usable con teclado; foco visible; textos en español.
- [ ] Lint, formato y chequeo de tipos limpios; sin `console.error` ni warnings de React.
- [ ] Sin secretos ni datos personales en logs o en el repositorio.

---

## 18. Evolución futura (no implementar en la v1)

- Chat en tiempo real con WebSocket o SSE (los endpoints actuales con `after_id` facilitan el cambio).
- Pagos con pasarela local (por ejemplo Wompi, Mercado Pago o PSE) y pago protegido.
- Envíos integrados con transportadoras.
- Búsquedas guardadas con alertas; notificaciones push (PWA) y por correo.
- Verificación de teléfono por SMS e identidad para vendedores frecuentes.
- Migración a PostgreSQL (el SQL específico de SQLite está aislado en `database.py` y `search.py`) y almacenamiento de imágenes en S3 o equivalente.
- Render del lado del servidor o pre-render para SEO y vistas previas al compartir.
- Moderación automática de imágenes y textos.
- Mapa de puntos de reciclaje de RAEE para los aparatos que no se venden.

---

## 19. Registro de decisiones

Quien implementa agrega aquí cada decisión que no esté en este documento o que lo cambie.

| Fecha | Decisión | Motivo |
|---|---|---|
| 28/12/2026 | TypeScript fijado en `~5.9`. | TypeScript 7 ya salió, pero `typescript-eslint` exige `< 6.1` y `openapi-typescript` exige `^5`. |
| 28/12/2026 | `uv` se usa como `python -m uv` (instalado con pip en el usuario). | No estaba en el PATH de Windows. |
| 28/12/2026 | El proxy de Vite apunta a `127.0.0.1:8000`, no a `localhost`. | En Windows, Node puede resolver `localhost` a `::1` y Uvicorn escucha en IPv4. |
| 28/12/2026 | `sonner.tsx` de shadcn reescrito sin `next-themes`. | El tema lo maneja la app; no se necesita esa dependencia. |
| 28/12/2026 | `/auth/register` devuelve `TokenOut` (inicia sesión de una vez) en lugar de solo `{user}`. | Menos fricción: la persona entra directo y ve el aviso para verificar su correo. |
| 28/12/2026 | `POST /users/me/password` devuelve `TokenOut`: revoca todas las sesiones y emite una nueva para el dispositivo actual. | Así no se cierra la sesión en el equipo desde donde se cambió la contraseña. |
| 28/12/2026 | Cookie indicadora `eco_session=1` (no HttpOnly, sin datos) junto a la de refresh. | El frontend solo intenta restaurar la sesión al cargar si existe, y evita un 401 en cada visita anónima. |
| 28/12/2026 | El avatar se implementa en la Fase 2, junto con el procesamiento de imágenes. | Reutiliza el mismo pipeline de Pillow. |
| 28/12/2026 | Nuevo endpoint `GET /me/listings/{id}` que devuelve `OwnerListing` (con `publish_issues`). | El asistente necesita los valores crudos (atributos, ids) y saber qué falta para publicar; el detalle público es otra vista. |
| 28/12/2026 | El grupo «Celulares y tablets» se divide en dos hojas: Celulares y Tablets. También «Videojuegos» → Consolas, «Hogar» → Aspiradoras y planchas, «Repuestos» → Repuestos y partes. | Un grupo y su hoja no pueden compartir slug. |
| 28/12/2026 | Correos demo y admin en `example.com` (no `.local`). | El validador de correos rechaza dominios de uso especial como `.local`; `example.com` está reservado para ejemplos. |
| 28/12/2026 | Dependencia `tzdata` en el backend. | Windows no trae la base de zonas horarias y `America/Bogota` fallaba. |
| 28/12/2026 | Toda migración futura que haga `batch_alter_table('listings')` debe recrear los triggers de `listings_fts`. | En SQLite el modo batch recrea la tabla y se pierden sus triggers. |
| 28/12/2026 | `seed --reset` revierte y reaplica las migraciones si no puede borrar el archivo de la BD. | En Windows el archivo queda bloqueado si el servidor está abierto o lo sincroniza OneDrive. |
| 28/12/2026 | Reservar y marcar como vendida se exponen en las Fases 5 y 6 (la máquina de estados ya las contempla). | Dependen de conversaciones y ventas. |
| 28/12/2026 | La búsqueda de texto une un CTE `MATERIALIZED` con las coincidencias FTS en vez de unir la tabla virtual directamente. | Unida directo, SQLite evaluaba el `MATCH` fila por fila (1,4 s con 5.000 publicaciones). Con el CTE: p95 = 79 ms. |
| 28/12/2026 | Nuevo endpoint `GET /locations/cities/{id}`. | Para mostrar el nombre de la ciudad filtrada al abrir un enlace compartido. |
| 28/12/2026 | Sinónimos de búsqueda por prefijo (`tv`, `televisor` y `televisión` → `televis*`). | Así «TV» o «televisor» encuentran «Televisión» y viceversa. |
| 28/12/2026 | En desarrollo en Windows, Uvicorn corre sin `--reload`. | El recargador de WatchFiles se quedaba colgado sirviendo código viejo. |
| 28/12/2026 | El botón de contactar del detalle llega en la Fase 5; mientras tanto se muestran WhatsApp (si aplica) o «Ingresa para contactar». | Depende de la mensajería. |
| 28/12/2026 | `/me/counters` cuenta conversaciones con mensajes sin leer (no mensajes sueltos). | Es lo que muestra el badge del header. |
| 28/12/2026 | Los mensajes del sistema causados por una acción propia (aceptar, reservar…) no cuentan como no leídos para quien la hizo. | Evita badges falsos. |
| 28/12/2026 | El hilo resincroniza los 50 mensajes recientes cuando llega un evento de oferta o reserva. | El sondeo con `after_id` solo trae mensajes nuevos y no actualizaba el estado de ofertas anteriores. |
| 28/12/2026 | Tablas del panel admin con los componentes `Table` de shadcn, sin TanStack Table. | Paginación, filtros y búsqueda ya van en el servidor; una librería de tablas no aportaba nada aquí. |
| 28/12/2026 | Gráficas del dashboard con Recharts y un solo color de serie (`--chart-1`: `#2f8a61` claro / `#3fa674` oscuro), cada una con su vista de tabla. | Una sola serie por gráfica: el color no codifica identidad; contraste verificado con el validador de paletas. |
| 28/12/2026 | `audit.record` usa parámetros solo posicionales antes de `**meta`. | Un dato de meta llamado `action` chocaba con el parámetro del mismo nombre. |
| 28/12/2026 | Resolver un reporte con «ocultar» o «suspender» cierra todos los reportes abiertos sobre el mismo objetivo y notifica a cada persona que reportó. | Evita que la cola quede con reportes duplicados de algo ya atendido. |
| 28/12/2026 | Los administradores ven el detalle de cualquier publicación (también ocultas y borradores). | Necesitan revisar lo que moderan; para el resto siguen siendo 404. |
| 28/12/2026 | El editor de ficha técnica valida la forma de cada campo en el navegador antes de mostrar la vista previa; el servidor vuelve a validar al guardar. | Un JSON a medio escribir no debe romper la vista previa. |
| 28/12/2026 | Endpoint `GET /api/v1/testing/outbox` que devuelve los correos enviados a una dirección. | Lo usa el E2E para tomar el enlace de verificación. Solo se monta con `ENV=test`, se niega a responder en otro entorno y no aparece en el OpenAPI. |
| 28/12/2026 | El E2E levanta su propio backend (puerto 8001, `data/e2e.db` recreada con la semilla) y Vite en el 5174 con `API_PROXY_TARGET` y `--bypass-lock`. | No toca la base de desarrollo y puede correr con los servidores de desarrollo abiertos (Vite 8 bloquea por defecto un segundo servidor del mismo proyecto). |
| 28/12/2026 | La actividad demo (conversaciones, ofertas, ventas, reseñas y reportes) se crea con los servicios reales y luego se corren las fechas hacia atrás. | Así los mensajes del sistema, las notificaciones y la reputación quedan coherentes y la demo no parece recién creada. |
| 28/12/2026 | `Field` acepta `controlId` y hay un `PrefixInput` para campos con «$». | Al envolver el input en un div, `Field` le ponía el id al div y la etiqueta no nombraba al campo (precio, oferta, precio final y los `Select` de Radix). Lo encontró el E2E. |
| 28/12/2026 | Se quitó la librería `motion`: el «pop» del corazón de favoritos es una animación CSS (`animate-heart-pop`). | Era la única animación con JS y sumaba ~35 kB gzip a la grilla de publicaciones (inicio y explorar). |
| 28/12/2026 | `chunkSizeWarningLimit` en 650 kB. | El chunk de entrada es la base común (react-dom, react-router, TanStack Query, Radix: ~195 kB gzip); lo pesado (recharts, dnd-kit, zod) ya carga diferido. |
| 28/12/2026 | La bandeja de mensajes precarga la publicación y sus fotos con `selectinload`. | Revisando el SQL con `EXPLAIN QUERY PLAN` apareció una consulta de fotos por conversación (N+1). |
| 28/12/2026 | Modo oscuro no incluido en la v1. | Era opcional. Los tokens `.dark` y los colores de las gráficas ya están definidos, pero falta el selector y un pase visual de cada pantalla en oscuro. |
| 28/12/2026 | Términos y privacidad son provisionales (`TODO legal`) y usan `CONTACT_EMAIL` de ejemplo en `src/lib/constants.ts`. | Los debe revisar un abogado y completar los datos del responsable del tratamiento antes de producción. |
| 28/12/2026 | `scripts/backup.py` guarda en `backend/backups/AAAAMMDD-HHMMSS`, verifica `integrity_check` y conserva las últimas N copias. | Copia en caliente con la API de backup de SQLite; la carpeta está en `.gitignore`. |
| 29/12/2026 | v2: la migración `tienda en linea` borra las tablas del marketplace y no se puede revertir (`downgrade` lanza error). | Era la forma limpia de pasar de un modelo a otro antes de producción; no había datos reales que conservar. |
| 29/12/2026 | v2: el inventario se reserva al crear el pedido con un `UPDATE ... WHERE stock >= cantidad` atómico. | Evita vender dos veces la última unidad aunque dos personas paguen al tiempo. |
| 29/12/2026 | v2: la referencia de cada intento de pago es `CODIGO-n`. | Wompi no deja reutilizar una referencia ya usada; cada reintento necesita una nueva. |
| 29/12/2026 | v2: el checkout de Wompi incluye `expiration-time` (el vencimiento del pedido) dentro de la firma. | Así la pasarela deja de aceptar pagos de pedidos ya vencidos. |
| 29/12/2026 | v2: un pago aprobado para un pedido cancelado lo reactiva si aún hay inventario; si no, queda `needs_review` para reembolso. | Cubre el caso de PSE u otros medios que se demoran más que el plazo del pedido. |
| 29/12/2026 | v2: el carrito vive en el navegador; el servidor recalcula precios, inventario y envío en `/checkout/quote` y `/orders`. | Menos tablas y nada que sincronizar; el cliente nunca impone precios. |
| 29/12/2026 | v2: la consulta `GET /transactions/{id}` de Wompi se hace con la llave privada (Bearer). | La documentación actual dice que sin llave privada responde 404. |
| 29/12/2026 | v2: el webhook responde 401 si el checksum no coincide y 200 si la referencia no existe. | Lo primero hace que Wompi reintente un envío dañado; lo segundo evita reintentos inútiles. |
| 29/12/2026 | v2: las reseñas muestran el nombre visible y la inicial del apellido. | Da confianza sin exponer más datos del comprador. |
| 29/12/2026 | v2: el chat no lleva conteo por mensaje: una conversación está «sin leer» si el último mensaje es de la otra parte y es posterior a la última lectura. | Más simple y suficiente para el badge. |
| 29/12/2026 | v2: de la tienda de referencia (challenger.com.co) solo se toman ideas de estructura: árbol de categorías, ficha con pestañas (descripción, especificaciones, garantía), comparador, WhatsApp y páginas de políticas. No se copian fotos, textos ni marca. | Su sitio prohíbe la reproducción de contenido sin autorización; las fotos y fichas oficiales las debe entregar cada fabricante o distribuidor. |
| 29/12/2026 | v2: comprar no exige correo verificado. | En una tienda la verificación frena la compra sin aportar seguridad: el pago lo valida la pasarela y los avisos del pedido llegan al correo de la cuenta. |
| 29/12/2026 | v2: el carrito guarda solo `product_id` y cantidad en `localStorage` (`eco-cart-v1`); títulos, fotos y precios salen siempre de `/checkout/quote`. | Un precio viejo guardado en el navegador nunca llega al pedido. |
| 29/12/2026 | v2: la ayuda para el redimensionado de fotos vive en `lib/image-resize.ts` (la usan el editor de productos y el avatar). | Dejó de ser parte del asistente de publicación, que ya no existe. |
| 29/12/2026 | v2: el botón de WhatsApp solo aparece si existe `VITE_WHATSAPP_NUMBER`; en el celular sube por encima de la barra de compra de la ficha. | Sin número configurado no hay un enlace roto; en la ficha no tapa el botón «Agregar». |
| 29/12/2026 | v2: se pidió que la tienda fuera «exactamente igual» a la de Challenger; no se copia su marca, logo, colores, fotos, textos ni diseño. Se adopta la estructura común de las grandes tiendas (promociones, menú de categorías, banner rotativo, carruseles de ofertas, pie completo) con identidad propia. | Copiarla haría pasar la tienda por la oficial de otra empresa (confusión del consumidor, competencia desleal y derechos de autor). La identidad se cambia fácil si la empresa entrega su marca. |
| 29/12/2026 | v2: los banners se dibujan con texto HTML sobre la imagen (opcional) en vez de imágenes con el texto incrustado. | Se leen con lector de pantalla, se traducen y se editan sin diseñador; quien tenga piezas gráficas listas puede apagar el texto. |
| 29/12/2026 | v2: el boletín no envía correos desde la app; se exporta en CSV y la persona se retira pidiéndolo (se borra en el panel). | Evita montar envío masivo y gestión de rebotes; la herramienta de correo de la tienda ya trae baja con un clic. |
| 29/12/2026 | v2: suscribirse con un correo ya inscrito responde igual que uno nuevo. | No revela qué correos están en la lista. |
