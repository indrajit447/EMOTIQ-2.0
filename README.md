# EMOTIQ 2.0

**Privacy-first facial emotion recognition, mood-refreshing movie & book discovery, AI Life Advisor, and a dedicated Super Admin Command Console.**

![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Express 5](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

---

## Key Features

### User Application (`frontend/`)
- **On-Device Facial Emotion Recognition:** Runs `@vladmandic/face-api` (`tinyFaceDetector` + `faceExpressionNet`) 100% locally in the browser with Exponential Moving Average (EMA) smoothing — video never leaves the user's device.
- **Instant Mood-Refreshing Recommendations:** Auto-updates movie lists and books when a steady expression is detected. Feeling **Sad**, **Stressed**, or **Anxious** automatically activates **Lift / Mood-Refreshing** mode (excluding dark/heavy genres via TMDB `without_genres`).
- **Live Movie & Book Catalogs:**
  - **Movies:** TMDB API (`1,000,000+` movies, search & pagination) with automatic keyless **TVMaze** fallback.
  - **Books:** Open Library API (subject lists, cover art, search & pagination — no API key required).
- **Multi-Provider Free AI Life Advisor:** Multi-turn conversational coach for life Q&A (career, habits, overthinking, relationships) and tailored media picks using a free waterfall: **Groq** → **Google Gemini** → **OpenRouter** → **Pollinations Live AI** (keyless) → offline fallback.
- **Wellness & Personal History:** Interactive 4-7-8 breathing visualizer, mood playlists, personal emotion journal, and saved collections synced to MongoDB.
- **iOS Mobile Safari Ready:** Local HTTPS dev mode (`@vitejs/plugin-basic-ssl`), `<video playsInline muted autoPlay />`, native selfie upload fallback (`capture="user"`), `100dvh` layout, and safe-area bottom navigation.

### Super Admin Command Console (`admin/`)
- **Telemetry & Analytics:** KPI cards, mood distribution chart, 7-day check-in sparkline, top saved media, and live MongoDB / Redis / External API health matrix.
- **User & Session Governance:** Search/filter users, promote/demote roles, suspend/activate accounts, inspect per-user active **Access & Refresh Token** sessions, and force-revoke sessions.
- **Audit & Diagnostics:** Emotion scan logs, saved media moderation, AI conversation audit feed, and a live TMDB/Open Library recommender tester.
- **TOTP Two-Factor Authentication:** Built-in QR code 2FA setup (`otpauth` + `qrcode`) for Google Authenticator, Authy, or Apple Passwords.

### Security & Infrastructure (`backend/`)
- **`httpOnly` Cookie Auth + Refresh Rotation:** Short-lived `15m` JWT access cookies paired with `7d` rotating SHA-256 hashed refresh tokens in MongoDB (`RefreshToken` TTL collection).
- **Hardened API:** `bcryptjs` (12 rounds), `helmet`, `cookie-parser`, `zod` schema validation across all routes, and Redis-backed rate limiting (with automatic in-memory fallback).
- **Password Recovery:** 6-digit SHA-256 hashed reset codes (`15m` expiry) via Brevo transactional email API (or dev console preview when `BREVO_API_KEY` is blank), revoking all active sessions on reset.

---

## System Architecture

```mermaid
flowchart LR
  subgraph Clients
    U["User App (frontend/ · :5173)"]
    A["Super Admin Console (admin/ · :5174)"]
  end

  subgraph Edge["Cloudflare Workers Assets (dist-cf/)"]
    CF1["/ -> frontend/dist"]
    CF2["/admin -> admin/dist"]
  end

  subgraph Backend["Express 5 API (backend/ · :4000)"]
    SEC["Helmet + CORS + Rate Limiter + Zod"]
    AUTH["httpOnly Cookies + Refresh Rotation + Admin 2FA"]
    REC["Movies / Books / Life AI Services"]
  end

  subgraph Data["Databases & External APIs"]
    MDB[("MongoDB")]
    RED[("Redis Cache / Memory Fallback")]
    TMDB["TMDB / TVMaze API"]
    OL["Open Library API"]
    AI["Groq / Gemini / OpenRouter / Pollinations"]
  end

  U -->|credentials: include| SEC
  A -->|credentials: include| SEC
  CF1 -.->|VITE_API_URL| SEC
  CF2 -.->|VITE_API_URL| SEC
  SEC --> AUTH
  SEC --> REC
  AUTH --> MDB
  AUTH --> RED
  REC --> RED
  REC --> TMDB
  REC --> OL
  REC --> AI
```

---

## Project Structure

```text
├── frontend/                 # User React + Vite web app
│   ├── public/models/        # tiny_face_detector & face_expression weights
│   ├── src/
│   │   ├── components/       # AuthGate, FaceScanner, RecommendationHub, AICompanion, BreathingGuide
│   │   ├── context/          # AuthContext (cookie session restore)
│   │   ├── hooks/            # useFaceEmotion, useAuth, useToast
│   │   └── services/         # api.js (auto-refresh on 401, VITE_API_URL support)
│   ├── Dockerfile & nginx.conf
│   └── package.json
├── admin/                    # Standalone Super Admin React + Vite app
│   ├── src/
│   │   ├── components/       # AdminLogin (2FA + reset), Security2FAModal, Overview, Users, Emotions, Content, AI Audit
│   │   └── services/         # adminApi.js (auto-refresh on 401, VITE_API_URL support)
│   ├── Dockerfile & nginx.conf
│   └── package.json
├── backend/                  # Express 5 + Mongoose + Redis API server
│   ├── db/                   # connect.js, redis.js, seedAdmin.js
│   ├── middleware/           # auth.js, rateLimit.js, validate.js
│   ├── models/               # User, RefreshToken, EmotionLog, SavedItem, AiMessage
│   ├── routes/               # auth, admin, emotions, recommendations, saved, ai
│   ├── services/             # moodMap, moviesApi, booksApi, aiApi, mailer
│   ├── .env.example
│   ├── Dockerfile
│   └── package.json
├── scripts/build-cf.mjs      # Combines frontend (/) + admin (/admin/) into dist-cf/
├── docker-compose.yml        # MongoDB 7 + Redis 7 + Backend + Frontend + Admin
├── wrangler.jsonc            # Cloudflare Workers Assets config
└── package.json              # Root orchestration scripts
```

---

## Quick Start

### Option 1: Docker Compose (Recommended)
Runs **MongoDB 7**, **Redis 7**, **Backend API**, **User App**, and **Super Admin Console** with Nginx `/api/` proxying:

1. Copy the environment template and set your secrets/keys:
   ```bash
   cp backend/.env.example backend/.env
   ```
2. Start all 5 containers:
   ```bash
   npm run docker:up
   ```
3. Open:
   - **User App:** `http://localhost:5173`
   - **Super Admin Console:** `http://localhost:5174`
   - **API Health:** `http://localhost:4000/api/health`
4. Stop containers when done:
   ```bash
   npm run docker:down
   ```

### Option 2: Local Node Development
Requires **Node.js 20+** and a local or cloud **MongoDB** URI (Redis is optional; falls back to in-memory cache automatically):

1. Configure `backend/.env` from `backend/.env.example`.
2. Install dependencies for root, backend, frontend, and admin:
   ```bash
   npm install
   npm run install:all
   ```
3. Start all 3 apps concurrently:
   ```bash
   npm run dev:all
   ```
   - **User App (HTTPS for Mobile Safari camera):** `https://localhost:5173`
   - **Super Admin Console:** `http://localhost:5174`
   - **Backend API:** `http://localhost:4000`

---

## Environment Variables (`backend/.env`)

See [`backend/.env.example`](backend/.env.example) for the complete template:

| Variable | Required | Description |
| :--- | :---: | :--- |
| `PORT` | No | Express server port (default `4000`) |
| `MONGODB_URI` | Yes | MongoDB connection string (`mongodb://127.0.0.1:27017/emotiq`) |
| `REDIS_URL` | No | Redis connection URL (`redis://127.0.0.1:6379`); uses memory fallback if unreachable |
| `JWT_SECRET` | Yes | Secret for signing short-lived `15m` access tokens |
| `REFRESH_SECRET` | Yes | Secret for signing admin 2FA challenge cookies |
| `COOKIE_CROSS_SITE` | Prod | Set `true` when frontend & backend are on different HTTPS domains |
| `TMDB_API_KEY` / `TMDB_ACCESS_TOKEN` | No | Free key/token from [TMDB API Settings](https://www.themoviedb.org/settings/api) for 1M+ movies (falls back to TVMaze if blank) |
| `GROQ_API_KEY` / `GEMINI_API_KEY` / `OPENROUTER_API_KEY` | No | Optional free LLM keys (falls back to keyless Pollinations Live AI) |
| `BREVO_API_KEY`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` | No | Brevo API key & sender details for password reset emails (logs reset codes in dev console if blank) |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Yes | Auto-seeded Super Admin credentials on first backend startup |

Frontend & Admin builds also accept `VITE_API_URL` (see [`frontend/.env.example`](frontend/.env.example) and [`admin/.env.example`](admin/.env.example)) when deployed separately from the backend.

---

## API Overview

| Group | Endpoints |
| :--- | :--- |
| **Auth & Sessions** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `POST /api/auth/logout-all`, `GET /api/auth/sessions`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `GET /api/auth/me` |
| **Emotions & Media** | `GET/POST /api/emotions`, `GET /api/recommendations?mood=&intent=&page=&query=`, `GET/POST /api/saved`, `DELETE /api/saved/:id` |
| **AI Life Advisor** | `GET/DELETE /api/ai/history`, `POST /api/ai/suggest` |
| **Super Admin & 2FA** | `POST /api/admin/login`, `POST /api/admin/2fa/verify-login`, `POST /api/admin/2fa/setup`, `POST /api/admin/2fa/enable`, `POST /api/admin/2fa/disable`, `GET /api/admin/overview`, `GET/PATCH/DELETE /api/admin/users`, `GET/POST /api/admin/users/:id/sessions` & `revoke-sessions`, `GET/DELETE /api/admin/emotions`, `GET/DELETE /api/admin/saved`, `GET /api/admin/ai-logs`, `POST /api/admin/recommendations/preview` |
| **Health** | `GET /api/health` |

---

## Scripts & Deployment

| Command | Purpose |
| :--- | :--- |
| `npm run lint` | Run ESLint across `frontend/` and `admin/` |
| `npm run build` | Production build for `frontend/dist` and `admin/dist` |
| `npm run build:cf` | Combined Cloudflare build (`dist-cf/` with User App at `/` and Admin at `/admin/`) |
| `npm run docker:up` / `docker:down` | Start or stop the 5-container Docker Compose stack |

### Deploying to Cloudflare Workers Assets
1. Host `backend/` on a Node-friendly provider (Render, Railway, Fly.io, or VPS) with `NODE_ENV=production` and `COOKIE_CROSS_SITE=true`.
2. In **Cloudflare → Settings → Build**:
   - **Build command:** `npm run build:cf`
   - **Environment variable:** `VITE_API_URL=https://your-backend-domain.com`
3. Deploy using [`wrangler.jsonc`](wrangler.jsonc) (`"directory": "./dist-cf"`).

---

> **Disclaimer:** EMOTIQ 2.0 is an emotional reflection and media discovery application. Facial expression analysis, journaling, and AI advisor responses are for wellness and entertainment purposes only and do not constitute medical, psychological, or emergency care.
