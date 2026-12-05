# Loca

**Loca** is a music streaming service for local and regional artists. Listeners see what is playing in their city, find artists on a map, read the stories behind songs, and leave their own memories attached to tracks.

[![CI](https://github.com/Potuznist/Loca/actions/workflows/ci.yml/badge.svg)](https://github.com/Potuznist/Loca/actions/workflows/ci.yml)
![.NET 10](https://img.shields.io/badge/.NET-10-512BD4)
![React 18](https://img.shields.io/badge/React-18-61DAFB)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-336791)
![License: MIT](https://img.shields.io/badge/license-MIT-green)

<p align="center">
  <img src="docs/screenshots/home.png" width="200" alt="Home screen">
  <img src="docs/screenshots/now-playing.png" width="200" alt="Player">
  <img src="docs/screenshots/map.png" width="200" alt="Artists map">
  <img src="docs/screenshots/memories.png" width="200" alt="Listener memories">
</p>

## Table of contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Repository structure](#repository-structure)
- [Getting started](#getting-started)
- [Running tests](#running-tests)
- [Project status](#project-status)
- [License](#license)

## Features

- **Music nearby.** A paginated, swipeable feed of tracks from the listener's city. The city is detected from geolocation via Nominatim (OpenStreetMap) reverse geocoding, or picked manually.
- **Artists map.** Artists are grouped by their tracks' city and shown on a Leaflet map with OpenStreetMap tiles.
- **Track uploads.** Files go straight to MinIO through a presigned PUT URL, so the API never streams audio through itself. The size limit is enforced on the server.
- **Memories.** Listeners attach short stories to a track; the player shows them as a carousel.
- **Song legends.** The author can add the story behind a track when uploading it.
- **Likes, playlists, albums.** Liked songs, user playlists and an album library.
- **True random.** A random track from the whole catalog, to get out of the recommendation bubble.
- **Accounts.** Sign-up and sign-in (JWT), profile, password change, rate limiting on auth endpoints.

## Tech stack

| Layer | Technologies |
|---|---|
| Backend | ASP.NET Core Web API (.NET 10), Entity Framework Core, PostgreSQL, MinIO (S3 API via AWSSDK.S3), JWT, TagLib# (ID3 tags) |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS v4, React Router 7, Zustand (player state), Leaflet, Framer Motion |
| Testing | xUnit, FluentAssertions, Moq, EF Core InMemory |
| Infrastructure | Docker Compose (PostgreSQL + MinIO), GitHub Actions CI |

## Architecture

```mermaid
flowchart LR
    UI["React SPA<br/>(Vite, :5173)"] -- "REST + JWT" --> API["ASP.NET Core API<br/>(:5115)"]
    API -- "EF Core" --> DB[("PostgreSQL")]
    API -- "presigned URLs" --> S3[("MinIO<br/>loca-audio-files")]
    UI -- "PUT / GET audio and covers<br/>via presigned URL" --> S3
    API -- "coordinates → city" --> OSM["Nominatim"]
```

### Upload flow

1. The client calls `POST /api/storage/upload-url` and receives a presigned PUT URL and a key of the form `tracks/{guid}_{name}`.
2. The file is uploaded directly to MinIO, with progress reported via XHR.
3. The client calls `POST /api/tracks` with the key. The server checks that the key was issued by `upload-url`, that the object exists and that it is within the size limit.
4. For playback the API returns short-lived presigned GET URLs; the player refreshes them before each track.

### Security

- Only the owner can delete a track and its files.
- Presigned URLs are issued only for objects referenced by the catalog.
- Outside Development a JWT secret of at least 32 bytes is required and validated at startup.

## Repository structure

```
backend/
  Loca.API/            ASP.NET Core API: Controllers, Services, Models, DTOs, Migrations
  Loca.API.Tests/      xUnit tests for controllers and services (EF InMemory + Moq)
  docker-compose.yml   PostgreSQL + MinIO
frontend/src/
  app/                 app entry point and routes
  pages/<area>/        screens: auth, home, player, library, memories, artists, profile, mood
  components/          shared components
  services/            API client (fetch + JWT), presigned uploads
  stores/              Zustand player store
docs/screenshots/
.github/workflows/     CI
```

## Getting started

### Prerequisites

- Docker
- .NET 10 SDK
- Node.js 22 and pnpm

### Run locally

```bash
# 1. Infrastructure: PostgreSQL :5432, MinIO :9000 (console :9001)
cd backend && docker compose up -d

# 2. API: http://localhost:5115, Swagger at /swagger
dotnet run --project Loca.API

# 3. Frontend: http://localhost:5173
cd ../frontend && pnpm install && pnpm dev
```

Migrations are applied automatically on startup, and the MinIO bucket is created if it does not exist. In Development, an empty database is seeded with a test account: **`listener@loca.fm` / `listener123`**. MP3 files placed in `backend/Loca.API/SeedData/` are seeded too (see [SeedData/README.md](backend/Loca.API/SeedData/README.md)).

### Run with Docker (full stack)

`docker-compose.prod.yml` builds and runs everything: PostgreSQL, MinIO, the API and the web app (nginx serves the build and proxies `/api`).

```bash
cp .env.example .env   # set JWT_SECRET, POSTGRES_PASSWORD, MINIO_ROOT_PASSWORD
docker compose -f docker-compose.prod.yml up -d --build
# App: http://localhost:8080 · API health: docker compose exec api wget -qO- localhost:8080/health/ready
```

The browser uploads and streams audio straight from MinIO using presigned URLs, so MinIO's port must be reachable. `MINIO_PUBLIC_ENDPOINT` is the address those URLs point to: `http://localhost:9000` locally, or your domain on a server.

### Configuration

Any environment other than Development needs its own JWT secret (at least 32 bytes):

```bash
cd backend/Loca.API
dotnet user-secrets set "Jwt:SecretKey" "<random-secret>"
```

## Running tests

```bash
cd backend && dotnet test Loca.Backend.slnx
cd frontend && pnpm typecheck && pnpm lint && pnpm test
```

CI runs the same checks on every push to `main` and on every pull request.

## Project status

Everything listed under [Features](#features) is implemented and works against the real API.

Screens without a backend yet are marked «Скоро» ("coming soon") instead of showing made-up data: group listening (Sync Room), notifications, mood playlists, "Local news", connected devices and interface languages. Some settings toggles are still visual only.

Roadmap:

- real-time listening rooms with SignalR;
- radius-based geo search (PostGIS) instead of city matching;
- a mobile client.

## License

Released under the [MIT License](LICENSE).
