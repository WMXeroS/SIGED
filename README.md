# SIGED — Sistema Ejecutivo de Gestión de Desempeño

Aplicación web full-stack modular para seguimiento, evaluación y analítica ejecutiva del desempeño de equipos de trabajo, lista para despliegue gratuito sin Docker en **Vercel** (frontend), **Render** (backend) y **Neon Tech** (PostgreSQL serverless).

---

## Arquitectura del Monorepo

- **`backend/`**: Python 3.11+, FastAPI, SQLAlchemy 2.0, Pydantic v2, `psycopg[binary]`, `passlib[bcrypt]`, `python-jose[cryptography]`, `openpyxl`.
- **`frontend/`**: React 18, Vite, TypeScript, Tailwind CSS, Recharts, TanStack Table v8, Lucide React.

---

## Ejecución Local

### 1. Backend (FastAPI)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
> Si no defines `DATABASE_URL` en `backend/.env`, el backend inicia automáticamente con SQLite local (`siged_local.db`), crea todas las tablas y ejecuta `seed.py` si la base está vacía.

### 2. Frontend (React + Vite)
```powershell
cd frontend
npm install
npm run dev
```
Accede en `http://localhost:5173`.

---

## Cuentas Demo Iniciales (`seed.py`)

| Perfil | Usuario | Contraseña | Acceso |
| :--- | :--- | :--- | :--- |
| Administrador | `admin` | `admin123` | Total + Usuarios/Permisos + 4 Catálogos |
| Subdirectora / Evaluador | `crojas` | `siged123` | Global + Evaluar + Reglas de Puntos + Exportar |
| Director | `cmendoza` | `siged123` | Global solo lectura + Exportar Excel |
| Gestor (Analista 1) | `avargas` | `siged123` | Vista personal aislada |
| Gestor (Analista 2) | `plopez` | `siged123` | Vista personal aislada |

---

## Importación Masiva desde Excel

Coloca tu archivo `.xlsx` en la raíz o en `backend/` y ejecuta:

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.scripts.import_excel ..\tu_archivo.xlsx
```

El script crea automáticamente catálogos o usuarios faltantes (aplicando la regla institucional `inicial + primer apellido`) y recalcula toda la base de datos con `metrics_engine.py`.

---

## Despliegue en la Nube (Sin Docker)

1. **Base de datos (Neon Tech)**: Crea un proyecto PostgreSQL y copia el `DATABASE_URL`.
2. **Backend (Render Web Service)**:
   - Root Directory: `backend`
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Variables de entorno: `DATABASE_URL`, `SECRET_KEY`, `CORS_ORIGINS=https://tu-app.vercel.app`, `AUTO_SEED=true`.
3. **Frontend (Vercel)**:
   - Root Directory: `frontend`
   - Framework Preset: `Vite`
   - Variable de entorno: `VITE_API_URL=https://tu-backend.onrender.com`
   - `frontend/vercel.json` ya incluye el rewrite SPA `/(.*) -> /index.html`.
