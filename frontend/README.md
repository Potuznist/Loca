# Loca: frontend

React 18 + TypeScript SPA на Vite і Tailwind CSS v4. Загальний опис, архітектура і запуск усього проєкту описані в [кореневому README](../README.md).

```bash
pnpm install
pnpm dev         # http://localhost:5173, /api проксіюється на http://localhost:5115
pnpm typecheck   # tsc --noEmit (запускається в CI)
pnpm build
```

Адресу API можна змінити змінною `VITE_API_BASE_URL`.
