# EMOTIQ 2.0

Emotion-driven movie, book, and AI wellness discovery platform with a separate Super Admin Command Console.

## Structure
- `frontend/` — User React + Vite App (`https://localhost:5173`, HTTPS + `/api` proxy for Mobile Safari)
- `admin/` — Super Admin Command Console (`http://localhost:5174`)
- `backend/` — Express + Mongoose (MongoDB) + TMDB, Open Library, Groq/Gemini/Pollinations APIs (`http://localhost:4000`)

## Quick Start
1. Configure `backend/.env` (`MONGODB_URI`, `JWT_SECRET`, `TMDB_API_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`).
2. Install dependencies:
   ```powershell
   npm install
   npm run install:all
   ```
3. Run Backend, User Frontend, and Super Admin together:
   ```powershell
   npm run dev:all
   ```
