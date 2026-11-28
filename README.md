# Start Coding Club — Django + React

Converted from the uploaded React/Vite/Figma Make prototype. **The original components, Tailwind CSS, images, layouts, navigation and QR interfaces remain in place.** Figma Make configuration and build plugins have been removed. Django now handles server-side persistence, membership applications, event registrations, portal sign-in, and staff updates.

## Stack

- Frontend: React 19, TypeScript, Vite 8, Tailwind CSS 4
- Backend: Django (JSON HTTP endpoints under `/api/`)
- Local database: `backend/db.sqlite3` (created on migration)
- Vercel production database: **external PostgreSQL is required** — never use ephemeral Vercel SQLite for persistent data
- Django Admin: `/admin/` (on the Django host)

## Run locally

Install Python 3.11+ and Node 20.19+ / 22.12+. From the project root:

```bash
python -m venv .venv
source .venv/bin/activate                # Windows: .venv\Scripts\activate
pip install -r requirements.txt
export DJANGO_DEBUG=true                # Windows PowerShell: $env:DJANGO_DEBUG="true"
export DJANGO_SECRET_KEY=replace-this-for-real-use
python backend/manage.py migrate
python backend/manage.py seed_club
python backend/manage.py createsuperuser
python backend/manage.py runserver 8000
```

In a **second terminal**:

```bash
npm install
npm run dev
```

Visit `http://localhost:5173`. Vite proxies `/api` to Django on `127.0.0.1:8000`. Open `/portal` and sign in with your Django superuser password. Use **Site settings** to edit public colors, footer text, contact email, and About content. In the **Our Legacy** panel, add, reorder, or remove profiles and update their portraits using a hosted image URL or a JPG, PNG, or WebP upload up to 350 KB. Use **Portal accounts** to issue or rotate a token for each president, vice president, department leader, or event project owner. Share each token privately when it is displayed. Portal users sign in with their username and token. Replacing a token also signs that account out of existing sessions. Existing Django staff accounts keep their Django permissions and credentials. Issue separate portal accounts for staff who need scoped access.

Use **Members** to manage department rosters and **Departments → Edit cover** to upload a JPG, PNG, WebP, GIF, AVIF, or BMP, or set an image URL. The browser accepts files up to 50 MiB and converts large images to a still WebP for database storage. Files up to 4 MiB and 24 megapixels retain their original format. In **Events**, add an official website, details and gallery photos, or remove the event while retaining its data and registrations. The Join SCC form requires a phone number, which authorized application reviewers can see.

The initial seed loads the **original prototype departments and event examples** only, once, without replacing later database edits. The starter events remain sample content — edit or archive them in the portal before launching publicly. New applications, registrations and portal edits persist across browser reloads in SQLite locally.

## API

| Route | Method | Access |
| --- | --- | --- |
| `/api/health/` | GET | Public |
| `/api/workspace/` | GET | Public receives departments + published/archived events only; staff receives full workspace |
| `/api/applications/` | POST | Public (validated) |
| `/api/registrations/` | POST | Public (validated, published/open/upcoming events only) |
| `/api/csrf/` | GET | Public; issues CSRF token |
| `/api/auth/login/` | POST | Portal token or superuser password |
| `/api/auth/logout/` | POST | Logged in |
| `/api/auth/session/` | GET | Current session and assigned role |
| `/api/workspace/` | PATCH | Authorized portal roles; persists record changes |
| `/api/site-settings/` | PATCH | Superuser |
| `/api/auth/accounts/` | GET, POST | Superuser; lists assignments or issues a login token |

All mutations use Django CSRF protection and same-origin session cookies. Public data submissions are not implemented by sending the entire workspace back to the server. Private member and applicant records are not included in public workspace responses.

### Storage model

Django migrations create site settings and portal assignments, plus separate tables for departments, events, members, workshops, applications, participants, department plans, event checklists, activity, and workspace revision. Each entity stores its UI document in a Django `JSONField` keyed by its identifier; this preserves the existing TypeScript component data shapes without redesigning the UI. These are **JSON-backed Django models**, not a fully relational schema with foreign keys. For extensive scaling or reporting, normalize key fields and add database constraints.

### Vercel deployment

This repository includes `api/index.py` (Django WSGI serverless entrypoint), `vercel.json` (Vite output + SPA and API rewrites), and root `requirements.txt` (Python dependencies).

1. Create a persistent **PostgreSQL** database with an external provider. Set `DATABASE_URL` to its secure PostgreSQL connection string.
2. Create a random `DJANGO_SECRET_KEY` and set `DJANGO_DEBUG=false` in Vercel environment variables.
3. Configure `DJANGO_ALLOWED_HOSTS` (e.g. `.vercel.app,yourdomain.com`) and `CSRF_TRUSTED_ORIGINS` (e.g. `https://your-project.vercel.app,https://yourdomain.com`).
4. On a machine/CI runner with access to the same production `DATABASE_URL`, run:

   ```bash
   python backend/manage.py migrate
   python backend/manage.py seed_club
   python backend/manage.py createsuperuser
   ```

   These steps must run **against the production DB**; Vercel filesystem cannot hold the production database or reliably run one-off stateful tasks.
5. Import the repository into Vercel with root directory set to the repository root. Build command is `npm run build`, output is `dist`. Set the production env vars above and deploy.
6. Test `/api/health/`, landing page, `/portal` login, public submissions and QR check-in on the deployed host.

**Deployment has not been executed or verified here.** Serverless rewrites, environment variables and database migrations should be validated on your Vercel project before launch. Vercel's writable filesystem is ephemeral; never use local SQLite there. Django admin static assets also require `python backend/manage.py collectstatic --noinput` during the Python packaging/build process if using `/admin/` on Vercel. You can instead administer via the existing React portal or serve Django Admin on a persistent Python host. Event galleries support hosted image URLs and small uploads.

## Security/production notes

- The server enforces portal roles and limits department leaders and event project owners to their assignments. Run `python backend/manage.py migrate` before starting either the local backend or a deployment with an existing database.
- The frontend sends record-level workspace changes. Simultaneous edits to the same record can still overwrite one another.
- Public forms have basic validation and duplicate checks. Add CAPTCHA/rate limits, email confirmation, stronger DB uniqueness/validation and privacy/consent language before wide public launch.
- Gallery uploads are stored as embedded image data (1.5 MB maximum per file). Use hosted image URLs for larger galleries to keep workspace requests within the deployment body-size limit.
- Do not store any `DJANGO_SECRET_KEY`, DB credentials, passwords or production SQLite database in Git.
- The example Vercel configuration is suitable as a deployment starting point, not proof of production readiness.

## AI-PRENEUR

The SCC Vite project stays at the repository root. The AI-PRENEUR Vite project lives in `ai-preneur-frontend/`. Both use the same Django process, session and user models, and database. AI-PRENEUR has relational tables for its event/configuration, participant registrations, daily check-ins, speakers, and program items. The migrations seed the original prototype program and speakers. Existing SCC events and participants continue using their existing APIs and storage.

### Run both frontends locally

From the repository root, use three terminals:

```bash
# Terminal 1 — shared backend
source .venv/bin/activate
pip install -r requirements.txt
export DJANGO_DEBUG=true
python backend/manage.py migrate
python backend/manage.py runserver 127.0.0.1:8000
```

```bash
# Terminal 2 — SCC at http://localhost:5173
npm ci
npm run dev
```

```bash
# Terminal 3 — AI-PRENEUR at http://localhost:5174
npm --prefix ai-preneur-frontend ci
npm --prefix ai-preneur-frontend run dev
```

Use [AI-PRENEUR Control](http://localhost:5174/control) with an existing Django superuser password or SCC leadership account and token. A signed-in Django user granted `clubapi.manage_ai_preneur` can also manage the event. The shared portal login still applies its existing login rules, so an account signing in through Control needs portal access. Localhost cookies are shared across ports. Use the same hostname on both apps if you want to reuse the local session.

Public registration uses the event's configured deadline and limits. The pass confirmation generates a downloadable QR that contains only the registration code. Public status and event-day check-in use that code plus the participant's last name. Reception staff handle walk-ins and can record attendance for a selected program day. There is no email delivery integration. Speakers and program entries can be hidden and republished from Control.

### AI-PRENEUR API

Routes are under `/api/ai-preneur/`. All writes use the same Django CSRF protection. Token bootstrap, login, and logout use the existing `/api/csrf/` and `/api/auth/` routes.

| Route | Methods and access |
| --- | --- |
| `event/` | Public GET. Staff PATCH edits event and registration configuration. |
| `access/` | GET returns session and management access. |
| `registrations/` | Public POST submits a registration. |
| `registrations/status/` | Public POST with pass code and last name. |
| `participants/` | Staff GET supports `q` search and `page` pagination. |
| `participants/<id>/` | Staff PATCH cancels or restores a registration. |
| `check-in/` | Public POST checks in a confirmed pass on the current event day. |
| `attendance/` | Staff GET lists recent check-ins. Staff POST records attendance. |
| `walk-in/` | Staff POST creates a walk-in registration and check-in atomically. |
| `speakers/`, `program/` | Public GET for published content. Staff POST creates items and staff GET with `?manage=1` includes hidden items. |
| `speakers/<id>/`, `program/<id>/` | Staff PATCH updates or hides an existing item. |
| `statistics/` | Public GET returns aggregate counts. Staff also receives total check-ins and cancellations. |

### Three separate Vercel projects

The root `vercel.json` still supports the existing combined SCC and Django deployment. To stage three separate projects, reserve the shared API's HTTPS hostname and run the following locally. The script only copies source files and generates configuration. It excludes SQLite, environment files, local dependencies, and the imported ZIP.

```bash
python scripts/prepare_vercel.py /tmp/scc-vercel-projects --api-origin https://api.example.com
```

1. Use the generated `django-api/` directory for the shared API Vercel project. Use its generated Other framework preset and `public` output directory. Configure persistent PostgreSQL `DATABASE_URL`, a strong `DJANGO_SECRET_KEY`, and `DJANGO_DEBUG=false` on this project only. Set `DJANGO_ALLOWED_HOSTS` to the API hostname and any frontend hostnames forwarded by the reverse proxy. Set `CSRF_TRUSTED_ORIGINS` to both exact frontend HTTPS origins, including approved preview origins as needed. Keep the API origin reachable from the frontend rewrites.
2. With the same production database URL, run `python backend/manage.py migrate` from a trusted terminal before publishing the frontend deployments. This applies the AI-PRENEUR migrations, including the initial program and speakers.
3. Use the generated `club-frontend/` and `ai-preneur-frontend/` directories as two Vite Vercel project roots. Their generated configurations forward browser requests from `/api/` to the shared Django hostname. Each frontend keeps its own host-scoped session cookie in production, so sign in on each origin when needed. Both sessions use the same Django accounts and PostgreSQL database.
4. Verify both frontend origins can reach `/api/health/`, receive a secure cookie from `/api/csrf/`, and complete a login and protected write. Check that a direct reload of `/control` serves the AI-PRENEUR frontend. The staged configuration has no production credentials.

See the [Vercel external rewrite documentation](https://vercel.com/docs/routing/rewrites) for proxy behavior and previews.

### Deploy SCC and Django together

To stage only the club frontend and shared Django backend, run `python scripts/prepare_vercel.py /tmp/scc-only-deploy --club-only`. The staging command and root `.vercelignore` exclude AI-PRENEUR frontend source, the imported ZIP, local SQLite files, dependencies, and secrets. The Django backend still includes both sets of API routes and migrations.

Link the staged directory to the intended Vercel project. Set its Production variables `DJANGO_SECRET_KEY` to a new private random key for a new environment, `DJANGO_DEBUG=false`, `DATABASE_URL` to persistent PostgreSQL, `DJANGO_ALLOWED_HOSTS` to the deployment hostnames, and `CSRF_TRUSTED_ORIGINS` to their HTTPS origins. Keep an existing production Django key when updating a deployment. Run Django migrations against that PostgreSQL database before publishing. For a new database, seed the default SCC content and create the first superuser separately. Upload the staged directory with the Vercel CLI after linking it. Verify `/api/health/`, the SCC homepage, and portal sign-in on its production hostname.

### Vercel API with Netlify frontends

Use one Vercel project for Django and two Netlify sites for the club and AI-PRENEUR frontends. Reserve the Vercel production hostname and the two Netlify site names before configuring Django.

```bash
python scripts/prepare_vercel.py /tmp/scc-split-deploy --netlify --api-origin https://your-api.vercel.app
```

- Deploy the generated `django-api/` on Vercel. Set `DATABASE_URL` to persistent PostgreSQL and set `DJANGO_SECRET_KEY` and `DJANGO_DEBUG=false`. Add the API hostname and both frontend hostnames to `DJANGO_ALLOWED_HOSTS`. Set `CSRF_TRUSTED_ORIGINS` to both exact Netlify HTTPS origins. Run the Django migrations against the intended PostgreSQL database before serving traffic. For a new database, seed the default club content and set up the first administrator.
- Deploy `club-frontend/` and `ai-preneur-frontend/` as separate Netlify sites. Each generated `netlify.toml` builds with Node 22 and publishes `dist`. For a manual upload, build each frontend and upload its `dist` directory. The generated `_redirects` proxies `/api/*` to Vercel before applying the SPA fallback.
- Verify `/api/health/` and `/api/csrf/` through both Netlify domains, along with direct visits to `/portal` and `/control`. Test sign-in and a write on each site. Sessions are scoped to the frontend host, so staff sign in separately on each domain.

## Docker, Render and Netlify

### Run both frontends behind Nginx locally

```bash
git lfs pull
docker compose up --build
```

Open the club site at `http://localhost:8080` and AI-PRENEUR at `http://localhost:8081`. Nginx serves each frontend and forwards Django routes to Gunicorn on the private Compose network. Compose starts a separate PostgreSQL database with a named volume. The backend applies migrations on startup. To seed the sample club content and create a local administrator, run:

```bash
docker compose exec backend python manage.py seed_club
docker compose exec backend python manage.py createsuperuser
```

### Deploy Django to Render

Connect this GitHub repository and deploy it as a Docker web service using the root `Dockerfile` and `/api/health/` as the health check path. The root `render.yaml` is also available as a Blueprint for the free web service with an existing PostgreSQL database. The container binds to Render’s `PORT`, applies database migrations at startup, and serves Django admin static files through WhiteNoise.

| Render environment variable | Value |
| --- | --- |
| `DATABASE_URL` | Connection string for your persistent PostgreSQL database. Use its internal URL when the database runs on Render in the same region. |
| `DJANGO_SECRET_KEY` | Random secret of at least 50 characters. Generate it with `python -c "import secrets; print(secrets.token_urlsafe(64))"` and enter it directly in Render. |
| `DJANGO_DEBUG` | `false` |
| `CSRF_TRUSTED_ORIGINS` | Comma-separated exact HTTPS origins of both Netlify sites. Update this if either site's domain changes. |
| `DJANGO_ALLOWED_HOSTS` | Netlify hostnames and any custom API hostname if used, without schemes. The default Render hostname is accepted automatically. |

To create the first Django admin during deployment, set `DJANGO_SUPERUSER_EMAIL` and a strong `DJANGO_SUPERUSER_PASSWORD` under the Render web service's environment variables. The username defaults to `admin`. Set `DJANGO_SUPERUSER_USERNAME` to use another name. The container creates the account after migrations and keeps existing credentials on later deploys. Once you can sign in at the Render service's `/admin/` page, remove `DJANGO_SUPERUSER_PASSWORD` from Render.

If you want sample club content, run `seed_club` from a trusted terminal connected to the production database.

### Deploy the two sites to Netlify

Create two Netlify sites linked to the same repository and branch. Leave the club site's base directory at the repository root. Set the AI-PRENEUR site's base directory to `ai-preneur-frontend`. Each site's `netlify.toml` configures Node 22 and publishes `dist`.

Set these build environment variables in **both** Netlify sites before deploying:

- `SCC_API_ORIGIN` to the Render HTTPS origin, for example `https://scc-django-api.onrender.com`.
- `GIT_LFS_ENABLED=true` so Netlify downloads the image assets stored in Git LFS.

The build generates a same-origin `/api/*` proxy to Render and a fallback for React routes. After deployment, check `/api/health/` through both Netlify sites and test staff sign-in at `/portal` and `/control`. Each site has its own session cookie.
