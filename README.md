# 🎧 Loca

**Loca** — музичний стрімінговий сервіс для локальних і регіональних артистів. Слухач бачить, що звучить у його місті, знаходить виконавців на карті, читає історії створення пісень і залишає власні спогади, пов'язані з треками.

[![CI](https://github.com/Potuznist/Loca/actions/workflows/ci.yml/badge.svg)](https://github.com/Potuznist/Loca/actions/workflows/ci.yml)
![.NET 10](https://img.shields.io/badge/.NET-10-512BD4)
![React 18](https://img.shields.io/badge/React-18-61DAFB)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-336791)
![License: MIT](https://img.shields.io/badge/license-MIT-green)

<p align="center">
  <img src="docs/screenshots/home.png" width="200" alt="Головна">
  <img src="docs/screenshots/now-playing.png" width="200" alt="Плеєр">
  <img src="docs/screenshots/map.png" width="200" alt="Карта артистів">
  <img src="docs/screenshots/memories.png" width="200" alt="Спогади слухачів">
</p>

## Можливості

| | Функція | Як працює |
|---|---|---|
| 📍 | **Музика поруч** | Стрічка треків з міста користувача з пагінацією і свайпами. Місто визначається з геолокації через зворотне геокодування Nominatim (OpenStreetMap) або вибирається вручну |
| 🗺️ | **Карта артистів** | Артисти групуються за містом треку і показуються на Leaflet-карті з тайлами OpenStreetMap |
| ⬆️ | **Завантаження треків** | Файл іде напряму в MinIO через presigned PUT URL, тож API не пропускає через себе мегабайти аудіо. Ліміт розміру перевіряється на сервері |
| 📝 | **Спогади** | Короткі історії слухачів до треку; на плеєрі показується карусель спогадів |
| 📖 | **Легенди пісень** | Автор додає історію створення треку під час завантаження |
| ❤️ | **Лайки, плейлисти, альбоми** | Улюблені треки, власні плейлисти, бібліотека альбомів |
| 🎲 | **Абсолютний рандом** | Випадковий трек з усієї бази, щоб вийти з бульбашки рекомендацій |
| 🔐 | **Акаунти** | Реєстрація та вхід (JWT), профіль, зміна пароля, rate limiting на auth |

## Стек

**Backend:** ASP.NET Core Web API (.NET 10), Entity Framework Core + PostgreSQL, MinIO (S3 API через AWSSDK.S3), JWT, TagLib# (ID3-теги), xUnit + FluentAssertions + Moq.

**Frontend:** React 18 + TypeScript, Vite, Tailwind CSS v4, React Router 7, Zustand (стан плеєра), Leaflet, Framer Motion.

**Інфраструктура:** Docker Compose (PostgreSQL + MinIO), GitHub Actions CI (build, тести, typecheck).

## Архітектура

```mermaid
flowchart LR
    UI["React SPA<br/>(Vite, :5173)"] -- "REST + JWT" --> API["ASP.NET Core API<br/>(:5115)"]
    API -- "EF Core" --> DB[("PostgreSQL")]
    API -- "presigned URLs" --> S3[("MinIO<br/>loca-audio-files")]
    UI -- "PUT / GET аудіо та обкладинок<br/>за presigned URL" --> S3
    API -- "координати → місто" --> OSM["Nominatim"]
```

Завантаження треку:
1. Клієнт запитує `POST /api/storage/upload-url` і отримує presigned PUT URL та ключ `tracks/{guid}_{name}`.
2. Файл завантажується напряму в MinIO, з прогресом через XHR.
3. Клієнт викликає `POST /api/tracks` з ключем. Сервер перевіряє, що ключ виданий через upload-url, файл існує і не перевищує ліміт.
4. Для відтворення API віддає короткоживучі presigned GET URL; плеєр оновлює їх перед кожним треком.

Безпека: видаляти трек і його файли може лише власник; presigned-посилання видаються тільки на об'єкти з каталогу; секрет JWT поза Development обов'язковий і перевіряється на старті.

## Структура репозиторію

```
backend/
  Loca.API/            ASP.NET Core API: Controllers, Services, Models, DTOs, Migrations
  Loca.API.Tests/      xUnit-тести контролерів і сервісів (EF InMemory + Moq)
  docker-compose.yml   PostgreSQL + MinIO
frontend/src/
  app/                 точка входу застосунку і маршрути
  pages/<розділ>/      екрани: auth, home, player, library, memories, artists, profile, mood
  components/          спільні компоненти
  services/            клієнт API (fetch + JWT), presigned-завантаження
  stores/              Zustand-стор плеєра
docs/screenshots/
.github/workflows/     CI
```

## Запуск локально

Потрібно: Docker, .NET 10 SDK, Node.js 22 і pnpm.

```bash
# 1. Інфраструктура: PostgreSQL :5432, MinIO :9000 (консоль :9001)
cd backend && docker compose up -d

# 2. API: http://localhost:5115, Swagger на /swagger
dotnet run --project Loca.API

# 3. Frontend: http://localhost:5173
cd ../frontend && pnpm install && pnpm dev
```

Міграції застосовуються автоматично на старті, бакет MinIO створюється сам. У Development на порожній БД створюється тестовий акаунт **`listener@loca.fm` / `listener123`**. Якщо покласти mp3 у `backend/Loca.API/SeedData/`, вони теж засіються (див. [SeedData/README.md](backend/Loca.API/SeedData/README.md)).

Для не-Development середовища потрібен власний секрет JWT (мінімум 32 байти):

```bash
cd backend/Loca.API
dotnet user-secrets set "Jwt:SecretKey" "<random-secret>"
```

## Тести

```bash
cd backend && dotnet test Loca.Backend.slnx
cd frontend && pnpm typecheck
```

CI запускає те саме на кожен push у `main` і на кожен PR.

## Статус

Реалізовано і працює з реальним API все, що перелічено в «Можливостях».

Деякі екрани поки існують лише як UI-прототипи на статичних даних: групове прослуховування (Sync Room), сповіщення, добірки за настроєм, «Локальні новинки», підключені пристрої, частина налаштувань.

У планах:
- синхронні кімнати прослуховування на SignalR;
- геопошук за радіусом (PostGIS) замість міста;
- мобільний клієнт.

## Ліцензія

[MIT](LICENSE)
