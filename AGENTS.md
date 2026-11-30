# Repository Guidelines

## Project Structure & Module Organization
- `src/` contains the SCC React/TypeScript site and portal; styling lives in `src/index.css`, with public images in `public/assets/`.
- `ai-preneur-frontend/` is a separate Vite application with its own dependencies, source, and assets.
- `backend/config/` holds Django settings and routing. `backend/clubapi/` contains models, API handlers, migrations, management commands, and tests. Both frontends share this backend.
- `api/index.py` provides the Vercel entrypoint; `scripts/`, `docker/`, and root hosting configuration support deployment. See `README.md` for setup details.

## Build, Test, and Development Commands
Run from the repository root unless specified:
- `npm ci` and `npm --prefix ai-preneur-frontend ci`: install each frontend's locked dependencies.
- `pip install -r requirements.txt`: install backend dependencies inside an activated virtual environment.
- `python backend/manage.py migrate`: apply database migrations; `python backend/manage.py seed_club` adds initial SCC sample content.
- `DJANGO_DEBUG=true python backend/manage.py runserver 8000`: start the local API with development cookies.
- `npm run dev`: serve SCC on port 5173. `npm --prefix ai-preneur-frontend run dev`: serve AI-PRENEUR on port 5174. Both proxy `/api` to Django.
- `npm run build` and `npm --prefix ai-preneur-frontend run build`: generate each frontend's `dist/` output.
- `npm run format`: run Oxfmt; review its diff before committing.

## Coding Style & Naming Conventions
Follow surrounding code: two-space indentation, single quotes, and generally no semicolons in TypeScript; four-space indentation in Python. Use PascalCase for React components and snake_case for Python functions. Respect strict TypeScript settings. Include Django migrations for model changes. No dedicated lint script is configured.

## Testing Guidelines
Run `python backend/manage.py test clubapi`. Tests use Django `TestCase` in `tests.py` and `test_ai_preneur.py`, with methods named `test_*`. Cover validation, CSRF, permissions, and persistence when changing APIs. No coverage threshold or frontend test runner is configured; build affected frontends and manually verify changed flows.

## Commit & Pull Request Guidelines
Existing commits use concise imperative subjects, such as “Containerize Django and configure Render and Netlify.” Keep commits focused. PRs should describe behavior changes, validation performed, configuration or migration requirements, and related issues where applicable. Include screenshots for UI changes.

## Security & Configuration
Use `.env.example` as a configuration reference. Never commit secrets, portal tokens, or database files. Preserve server-side authorization and CSRF checks. Production requires persistent PostgreSQL, a strong `DJANGO_SECRET_KEY`, and `DJANGO_DEBUG=false`.

## AI-PRENEUR UI/UX Development Guidelines
- Focus exclusively on improving the AI-PRENEUR frontend. Restrict UI changes to `ai-preneur-frontend/`.
- Do not modify the SCC frontend, Django backend, database schema, or deployment configuration without explicit approval, including deployment configuration within `ai-preneur-frontend/`.
- Preserve all existing API integrations, authentication, registration, QR codes, attendance, and administrative functionality.
- Create reusable, maintainable React components that follow the existing TypeScript conventions and separate presentation from application logic.
- Prioritize premium design, accessibility, responsiveness, and performance. Use semantic markup, keyboard-accessible controls, visible focus states, readable contrast, and layouts that work across screen sizes.
- Preserve official event branding and content, including event details, logos, and approved assets.
- Avoid generic AI-generated design patterns; make deliberate visual choices grounded in the official event identity.
- Make incremental changes and validate each increment using `npm --prefix ai-preneur-frontend run build`. Manually verify affected user flows and responsive layouts.

### AI-PRENEUR Official Brand Identity
- Treat `ai-preneur-frontend/docs/brand-guidelines.pdf` as the official identity reference. Improve its application; do not invent a replacement identity.
- Official colors: Deep Navy `#00032C`, Electric Blue `#165DFF`, White `#FFFFFF`, Black `#000000`. SCC colors are supporting accents only. Derived blue tones may support readable UI surfaces and states.
- English and French typography: Space Grotesk. Arabic typography: IBM Plex Sans Arabic. Use only weights 300, 400, 500, and 700.
- Use sweeping curves inspired by the official logo, layered blue geometric shapes, blue architectural imagery, and subtle circuit-inspired patterns with a clean, professional academic and technological aesthetic.
- Preserve official logo proportions, colors, composition, and clear space. Do not crop, stretch, rotate, recolor, or overlay the logo.
- Preserve official communication: “Leading the AI Revolution in Entrepreneurship”; “The Era of Tech-Startups, BankTech AI & Deep Tech!”; “LEARN — EXPLORE — CREATE”.
- Centralize palette, semantic light/dark theme tokens, typography, spacing, borders, radii, focus, and feedback roles in `ai-preneur-frontend/src/tokens.css`. Reuse these tokens rather than introducing unrelated colors or typefaces.
- For the first implementation phase, preserve layouts, navigation structure, registration flows, homepage sections, and existing functionality; limit changes to the design foundations. Continue validating increments with `npm --prefix ai-preneur-frontend run build`.
