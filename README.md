# PlayMarks

Навчальний вебзастосунок для пошуку ігор, публікації відгуків та роботи з каталогом. React і Vite на клієнті, Express на сервері, PostgreSQL / Supabase для даних, входу та зображень.

## Локальне демо

Потрібні Node.js 22.12+ і npm. Відкрийте два термінали в корені репозиторію:

| Сервер | Клієнт |
| --- | --- |
| `cd server` | `cd client` |
| `npm ci` | `npm ci` |
| `npm start` | `npm run dev` |

Відкрийте http://127.0.0.1:5173. Локальне демо використовує PGlite й не потребує доступу до Supabase. Для входу, запису відгуків і панелі керування підключіть власний тестовий проєкт Supabase за інструкціями в [server/README.md](server/README.md) та [client/README.md](client/README.md). Справжні параметри доступу не входять до репозиторію.

## Перевірки

- У `server/`: `npm test`
- У `client/`: `npm test` і `npm run build`
- SQL-міграції, демодані й перевірки: [database/](database/).
