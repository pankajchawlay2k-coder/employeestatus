# ProductivityPulse

Minimal scaffold for the ProductivityPulse employee activity & presence tracking system.

## Setup

1. Copy `.env.example` to `.env` and set values (MONGO_URI, JWT_SECRET, PORT, CORS_ORIGIN)
2. npm install
3. npm run dev

## Notes

- This repo contains a skeleton: server, auth, session endpoints, and simple public pages.
- Next: implement full client-side face-api integration, more robust socket authentication, and analytics UI.

## Face-api models

Face detection requires pre-trained model files from `face-api.js`. For privacy and performance we recommend hosting the models locally under `public/models`.

Download the model weights (e.g., `tiny_face_detector_model-weights_manifest.json` and related files) from the official face-api.js repo and place them in `public/models` so the client can load them via `/models`.

Privacy: the client runs detection locally and the server only receives boolean `isFaceDetected` flags — **no images or video frames are sent or stored**.

## Tests

Automated tests use Jest + Supertest and an in-memory MongoDB server. Run:

npm install
npm test

This will run auth and activity endpoint tests in an isolated environment.

## Admin Dashboard & Analytics

Access `/admin.html` as a user with the `admin` role. The admin dashboard provides:

- Live list of online employees (status updated via Socket.io).
- Click "View" to see a 7-day active-minutes chart for an employee.
- Click "Export CSV" to download raw session records for an employee.
- **CSV exports** support optional `start` and `end` date filters (YYYY-MM-DD) to restrict exported sessions.
- The employees list supports **server-side pagination** via `GET /api/admin/users?page=1&limit=25` and a simple UI to navigate pages.

## CI

A GitHub Actions workflow is included at `.github/workflows/nodejs.yml` to run tests on push/PR to `main`.
