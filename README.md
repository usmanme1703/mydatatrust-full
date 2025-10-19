# MyDataTrust — Full Stack Demo (Frontend + Backend)

This repository contains a ready-to-deploy hackathon submission for MyDataTrust.

## Structure
- `/server` — Express backend (serves API and can serve built frontend)
- `/client` — Vite + React frontend

## Quick local setup
1. Install dependencies for both:
   ```
   npm run install:all
   ```
2. Create `.env` file in `server/` (or copy root .env.example) and set `JWT_SECRET` and `PORT`:
   ```
   JWT_SECRET=supersecret123
   PORT=4000
   ```
3. Start server:
   ```
   cd server && npm start
   ```
4. Start client (in another terminal) for development:
   ```
   cd client && npm run dev
   ```
   Client dev server runs on port 5173 by default (Vite). API calls are proxied to `/api` when hosted together; in dev you may need to set `VITE_API_BASE` env var.

## One-process deploy (recommended for hackathon)
1. Build client:
   ```
   cd client && npm run build
   ```
2. This will create `client/dist` — the server is configured to serve static files from there if present.
3. Start server:
   ```
   cd server && JWT_SECRET=supersecret123 PORT=4000 node index.js
   ```
4. Open `http://localhost:4000`

## Deploy to Render (example)
- Create a new **Web Service** on Render.
- Connect your GitHub repo and set build commands:
  - Build command: `npm run install:all && cd client && npm run build`
  - Start command: `cd server && node index.js`
- Add environment variable `JWT_SECRET` in Render dashboard.

## Notes on security & production
- Replace the demo `JWT_SECRET` with a strong secret (store in environment variable / secret manager).
- Use managed DB (RDS / Azure DB) instead of sqlite for production.
- Use HTTPS/TLS at the load balancer.
- Implement rate-limiting, input validation, and proper IAM policies.
