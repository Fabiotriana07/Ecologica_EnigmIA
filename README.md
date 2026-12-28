# Ecológica

Marketplace para comprar y vender electrodomésticos y aparatos electrónicos de segunda mano.

- **Frontend:** React 19 + TypeScript + Vite, Tailwind CSS v4, shadcn/ui, TanStack Query.
- **Backend:** FastAPI + SQLAlchemy 2 + SQLite (WAL + FTS5), Alembic.
- La especificación completa está en [ESPECIFICACION.md](ESPECIFICACION.md).

## Requisitos

- Python 3.12+ y [uv](https://docs.astral.sh/uv/) (`python -m pip install --user uv`).
- Node.js LTS (22 o superior) y npm.

> Si el proyecto está dentro de OneDrive, la sincronización puede bloquear la base SQLite y volver
> lentas `node_modules` y `.venv`. Es mejor trabajar desde una carpeta no sincronizada (por ejemplo
> `C:\dev\ecologica`).

## Puesta en marcha (PowerShell)

### Backend

```powershell
cd backend
python -m uv sync
Copy-Item .env.example .env          # edita SECRET_KEY y ADMIN_PASSWORD
python -m uv run alembic upgrade head
python -m uv run python -m scripts.seed
python -m uv run fastapi dev app/main.py   # http://127.0.0.1:8000/docs
```

### Frontend

```powershell
cd frontend
npm install
npm run dev        # http://127.0.0.1:5173 (proxy de /api y /media al backend)
npm run gen:api    # con el backend corriendo: regenera src/types/api.d.ts
```

## Calidad

```powershell
cd backend
python -m uv run ruff check .
python -m uv run ruff format --check .
python -m uv run mypy app
python -m uv run pytest

cd ../frontend
npm run lint
npm run typecheck
npm test
npx playwright test
```

## Estructura

```
backend/   API FastAPI (app/), migraciones (alembic/), scripts y pruebas
frontend/  SPA React (src/), pruebas E2E (e2e/)
```
