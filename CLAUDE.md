# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Loca** — music streaming service for local/regional artists. Monorepo with:
- `backend/` — ASP.NET Core Web API (`.NET 10`), PostgreSQL, MinIO, JWT auth
- `frontend/` — React + Vite web app (Tailwind v4, Zustand, Leaflet)

## Commands

### Infrastructure
```bash
# From backend/
docker compose up -d    # PostgreSQL (5432) + MinIO (API 9000, console 9001)
docker compose down
```

### Full stack in Docker
```bash
cp .env.example .env   # JWT_SECRET, POSTGRES_PASSWORD, MINIO_ROOT_PASSWORD
docker compose -f docker-compose.prod.yml up -d --build   # web http://localhost:8080
```
Images: `backend/Loca.API/Dockerfile` (context `backend/`, alpine, non-root, port 8080) and `frontend/Dockerfile` (Vite build → nginx; `frontend/nginx.conf` proxies `/api/` to `api:8080`, SPA fallback). CI builds both.

### Backend
```bash
cd backend

# Build / test (CI order)
dotnet restore Loca.Backend.slnx
dotnet build Loca.Backend.slnx --no-restore
dotnet test Loca.Backend.slnx --no-build

# Run single test
dotnet test Loca.API.Tests --filter "FullyQualifiedName~YourTestName"

# Run API (Swagger at /swagger)
dotnet run --project Loca.API
```

### Backend migrations (run from `backend/`)
```bash
# dotnet and dotnet-ef tools live in ~/.dotnet — add to PATH first:
export PATH="$PATH:$HOME/.dotnet:$HOME/.dotnet/tools"

dotnet ef migrations add <Name> --project Loca.API
dotnet ef database update --project Loca.API
```

### Frontend
```bash
cd frontend
pnpm install
pnpm dev     # http://localhost:5173 (або `npm start` з кореня чи frontend/)
pnpm build
pnpm typecheck   # tsc --noEmit (CI runs it)
pnpm lint        # ESLint: rules-of-hooks/TS errors fail CI, exhaustive-deps is a warning
pnpm test        # Vitest (jsdom), tests live next to code as *.test.ts
```

## Architecture

### Backend

```
backend/
├── docker-compose.yml
├── Loca.Backend.slnx
├── Loca.API/
│   ├── Program.cs              # DI, auth, CORS, Swagger, bucket init
│   ├── Controllers/            # Thin, sealed; query EF Core directly (no repository layer)
│   │   ├── AuthController      # POST /api/auth/register, /login → { token, refreshToken }; POST /refresh (rotation), /logout (revoke); duplicate email → 409
│   │   ├── TracksController    # GET /nearby, /feed, /liked, /mine, /random, /{id}; POST (sets OwnerId, key must start with tracks/), DELETE /{id} (owner only; removes orphaned MinIO objects + empty album); POST /{id}/like (toggle); POST /sync [Authorize, Development only]
│   │   ├── AlbumsController    # GET /api/albums (Album rows with tracks), GET /{id:guid}/tracks, GET /map-data; POST (creates Album, returns real Id) [Authorize]
│   │   ├── UsersController     # GET/PUT /api/users/me (email, city, username), PUT /me/location, PUT /me/password (min 8; revokes all refresh tokens, returns a new pair) [all Authorize]
│   │   ├── PlaylistsController # CRUD /api/playlists + POST/DELETE /{id}/tracks/{trackId} [Authorize]
│   │   ├── MemoriesController  # /api/tracks/{id}/memories(/random|/mine), /api/memories/carousel, /api/memories/mine
│   │   └── StorageController   # Presigned PUT URLs (audio + jpeg/png/webp covers); GET download-url only for keys referenced by tracks/albums; DELETE /{**key} (`tracks/` keys only, owner of linked track/album) [Authorize]
│   ├── Services/
│   │   ├── MinioStorageService # IStorageService — AWSSDK.S3, ForcePathStyle=true
│   │   ├── TrackSyncService    # ITrackSyncService — imports bucket mp3s into the catalog (behind POST /api/tracks/sync); album = get-or-create by (ID3 album tag, artist)
│   │   ├── TrackDtoMapper      # ITrackDtoMapper — the only Track → TrackResponseDto mapping + presigning (logs failures, returns null)
│   │   ├── AudioMetadataReader # IAudioMetadataReader — ID3 tags + duration via TagLib#, never throws (except cancellation)
│   │   ├── StorageKeys         # Shared rule: user uploads live under `tracks/`, no `..`
│   │   ├── RefreshTokenService # IRefreshTokenService — SHA-256 hashes in RefreshTokens, rotation, reuse of a revoked token (after 30 s grace) revokes all sessions
│   │   ├── PasswordService     # IPasswordService — Identity PasswordHasher + legacy BCrypt; upgrades old hashes on successful verify
│   │   ├── MinioEndpoint       # Parses MinIO:Endpoint / MinIO:UseSsl (http vs https for client and presigned URLs)
│   │   ├── TokenService, NominatimGeocodingService
│   │   ├── MinioHealthCheck    # IHealthCheck — lists 1 key from the bucket, 3 s timeout, never throws
│   │   └── BucketInitializer   # Auto-creates `loca-audio-files` bucket on startup + Development seed
│   ├── Extensions/             # ClaimsPrincipal.GetUserId()
│   ├── Interfaces/             # IStorageService, ITrackSyncService, ITrackDtoMapper, IPasswordService, IAudioMetadataReader, ITokenService, IGeocodingService
│   ├── Data/ApplicationDbContext.cs
│   ├── Models/                 # User, Track, Album
│   ├── DTOs/
│   └── Migrations/
└── Loca.API.Tests/             # xUnit + FluentAssertions + Moq + InMemory DB
    ├── Controllers/
    └── Services/
```

**Auth**: JWT config lives only in the `Jwt` section (read by both `Program.cs` and `TokenService`); outside Development the app refuses to start with the placeholder or a <32-byte `Jwt:SecretKey`. `/api/auth/*` is rate-limited (10 req/min per IP, policy `auth`). Claims: `sub` (userId), `userId` (string), `username`. Access JWT lives 15 min (`Jwt:ExpirationMinutes`); refresh tokens 30 days (`Jwt:RefreshTokenDays`), stored only as SHA-256 hashes and rotated on every `/api/auth/refresh`. Read the user id with `User.GetUserId()` (`Extensions/ClaimsPrincipalExtensions`, parses the `"userId"` claim, null if anonymous) — not `ClaimTypes.NameIdentifier`.

**Storage upload flow**: client calls `POST /api/storage/upload-url?fileName=&contentType=` → receives presigned PUT URL → uploads directly to MinIO → creates Track record with the returned key. Key format: `tracks/{Guid:N}_{fileName}`.

**Domain**: `Track` → `Album` (required FK, cascade delete). `Track.OwnerId` → `User` (nullable, SetNull) — only the owner can delete a track. `User` ↔ `Track` likes via `UserLikedTrack` entity. Like is a toggle (`POST /{id}/like`).

**Startup**: `Program.cs` applies EF migrations automatically and tolerates Postgres/MinIO being down (logs a warning). In Development, on an empty DB seeds local `SeedData/*.mp3` (gitignored — media lives in MinIO, see `SeedData/README.md`) plus test user `listener@loca.fm` / `listener123` (city `Kyiv`).

**Health**: `GET /health` — liveness (no dependency checks); `GET /health/ready` — PostgreSQL (`AddDbContextCheck`) + MinIO, JSON `{ status, checks[] }`, 503 when anything is down. Both anonymous, no rate limit.

**CORS**: `FrontendDevServer` policy allows `Cors:AllowedOrigins` (default `http://localhost:5173`, `:5174`). In Docker the web app and `/api` share one origin.

**Conventions**: Ukrainian comments in code. Nullable reference types + implicit usings enabled. `CancellationToken ct = default` on async controller methods. Controllers stay thin; multi-step logic that is not a simple EF query goes into `Services/` behind an interface in `Interfaces/` (registered in `Program.cs`). Log through `ILogger<T>`, never `Console.WriteLine`.

### Frontend

```
frontend/src/
├── main.tsx                    # Entry — mounts <App />
├── app/
│   ├── App.tsx                 # AuthProvider + RouterProvider, init global <audio>
│   └── routes.tsx              # All routes (pages lazy-loaded); privateRoute → ProtectedRoute, publicRoute → PublicOnlyRoute; `*` → NotFound
├── pages/<area>/<Page>.tsx     # One file per screen, grouped: auth, home, player, library, memories, artists, profile, mood
│   └── mood/moods.ts           # Static config for /mood/:slug (UI prototype, no backend yet)
├── components/                 # Shared components; components/ui/ = dialog (shadcn/ui on Radix) + cn()
├── services/                   # API layer: api.ts (apiRequest<T>, ApiError), auth, tracks, albums, playlists, memories, users, upload (presigned XHR)
├── stores/audioStore.ts        # Zustand player state (persisted to localStorage)
├── context/AuthContext.tsx     # JWT decode, token in localStorage (`loca.authToken`)
├── hooks/, types/, utils/
└── styles/                     # Tailwind v4 + theme.css design tokens
```

**Imports**: use the `@/` alias (→ `src/`, configured in both `vite.config.ts` and `tsconfig.json`) for anything outside the current folder; `./` only for siblings.

**API client**: `apiRequest<T>` in `services/api.ts` auto-attaches Bearer token from localStorage. Throws `ApiError` (with `.status` and `.details.errors` for validation) on non-2xx. Backend URL via `VITE_API_BASE_URL` env var (default `''` — relative `/api`, proxied by Vite dev server to `http://localhost:5115`).

**Auth state**: `AuthContext` decodes JWT client-side; access token in `loca.authToken`, refresh token in `loca.refreshToken`. `apiRequest` on 401 calls single-flight `refreshSession()` and retries once; a rejected refresh token → `expireSession()` (AUTH_EXPIRED_EVENT). AuthContext refreshes proactively 2 min before expiry; `logout` revokes the refresh token on the server. `useAuth()` hook exposes `{ user, isAuthenticated, signIn, logout }`. Token expiry checked on mount and on `storage` events (multi-tab sync).

**Routing**: All app routes are protected by default via `privateRoute`. Auth pages (`/`, `/login`) use `publicRoute` (redirect if already authenticated).

## Configuration

Override secrets via User Secrets (preferred for local dev):
```bash
cd backend/Loca.API
dotnet user-secrets set "Jwt:SecretKey" "<your-secret>"
```

Default `appsettings.json` targets Docker Compose services:
- PostgreSQL: `loca_admin` / `loca_password` / `loca_db` on port 5432
- MinIO: endpoint `localhost:9000`, bucket `loca-audio-files` (auto-created); `MinIO:UseSsl` (or an `https://` endpoint) switches client and presigned URLs to HTTPS
- Upload URL TTL: 15 min (`MinIO:UploadUrlTtlMinutes`)
- Download URL TTL: 60 min (`MinIO:DownloadUrlTtlMinutes`)
- `MinIO:PublicEndpoint` (optional): address presigned URLs point to when the browser cannot reach `MinIO:Endpoint` (Docker: API talks to `minio:9000`, the browser to the public host). Signed by a separate keyed `IAmazonS3` (`MinioEndpoint.PresignClientKey`)
- `Cors:AllowedOrigins` (array, default `http://localhost:5173`, `:5174`)
- `ReverseProxy:Enabled`: trust `X-Forwarded-For`/`-Proto` (set in Docker behind nginx, so the auth rate limit sees the client IP). Never enable when the API is reachable directly

## CI

`.github/workflows/ci.yml` — triggers on push to `main` and PRs: backend restore → build → test; frontend install → typecheck → lint → test → build.
