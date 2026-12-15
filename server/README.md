# Публічний API каталогу

З папки `project/server` на Node.js 22+:

```powershell
npm ci
npm test
npm start
```

Після запуску: `http://127.0.0.1:3000/api/games`. Сервер слухає лише локальний інтерфейс, піднімає обидві міграції й синтетичні дані в PGlite в пам’яті. Зовнішня БД, секрети, Supabase API та облікові записи не потрібні. Це локальний режим, не конфігурація для розгортання. Змінна `PORT` змінює порт.

## Запити

- `GET /api/games` — каталог по 12 карток. Необов’язкові `q` (підрядок назви), `genre` (повторюваний UUID, усі обрані жанри), `platform` (повторюваний UUID, хоча б одна платформа), `year`, `sort=name|year|rating`, `page`. За замовчуванням А–Я; рік і рейтинг сортуються за спаданням. Архів вилучено з каталогу.
- `GET /api/catalog/filters` — `genres`, `platforms` (об’єкти `id/name`), `years` (числа), лише активні варіанти.
- `GET /api/games/:id` — картка, `archived`, опис, виробники, медіа, платформи з магазинами, `criteria` за п’ятьма критеріями. Архівна картка читається за прямим ID. `coverPath`, `avatarPath` та `storagePath` — ключі сховища, а не готові URL. У демо фактичних файлів медіа немає.
- `GET /api/games/:id/reviews?page=1` — найновіші публічні відгуки по 10, із загальним балом автора, optional-балами та публічним автором. Видалені й приховані записи, а також відгуки видалених авторів відкидаються. Автор заблокованого профілю відображається дефолтно.

Списки повертають `items`, `page`, `pageSize`, `total`, `totalPages`. Некоректні параметри — 400; правильно сформований, але відсутній UUID гри — 404. Для рейтингу `average` — ціле число тільки за 5 заповнених видимих оцінок, інакше `null`; `count` показує кількість. Для сортування рейтинг порівнюється в SQL без округлення. У малій навчальній вибірці сторінки каталогу нарізаються після фільтрації й сортування; для великого каталогу це слід перенести на рівень БД із відповідною колацією.

`npm test` надсилає справжні HTTP-запити до Express, який читає ізольовану тестову БД. Межі етапу: лише читання каталогу, без Auth, Express-операцій запису, React і підключення до Supabase.


## Режим Supabase (окремо від демо)

`npm start` і далі запускає лише локальне демо на PGlite. Для підключення до хмарної бази:

1. Спочатку погодьте й налаштуйте окрему роль PostgreSQL для читання каталогу. Їй потрібні права `SELECT` і відповідні політики RLS для потрібних таблиць і стовпців; самі гранти при ввімкненому RLS не відкривають рядки. Не використовуйте адміністратора `postgres` або ключ `service_role`. Цей адаптер не створює ролі, не змінює політики та не запускає міграції.
2. У Supabase відкрийте **Connect → Session pooler** і скопіюйте назву хоста. Порт уже встановлено в адаптері: `5432`. Завантажте CA-сертифікат із **Database → Settings → SSL Configuration** і збережіть його локально у форматі PEM (розширення може бути `.crt`).
3. З папки `project/server` виконайте `Copy-Item .env.example .env` (якщо `.env` ще не існує). У `.env` заповніть хост, ім’я користувача у форматі `<роль>.<ідентифікатор-проєкту>`, окремий пароль ролі та шлях до сертифіката. Пароль не потрібно URL-кодувати. Не публікуйте `.env` і не надсилайте його в чат. Шлях до сертифіката може бути абсолютним або відносним до `server/`.
4. Виконайте `npm ci` і `npm run start:supabase`. Стартовий запит перевіряє підключення; якщо воно не вдасться, сервер завершить роботу без перемикання на демо. Адаптер перевіряє і CA, і ім’я хоста.
5. Перевірте `http://127.0.0.1:3000/api/games`: на порожньому каталозі очікується HTTP 200 з порожнім `items`. Це перевірка доступності маршруту, не доказ, що RLS пропускає наявні рядки. Для такої перевірки знадобиться окрема погоджена тестова гра.

Пряме підключення Express не потребує Supabase Data API. Auth і Storage поки не реалізовані в цьому сервері.

[Офіційна документація Supabase: способи підключення і TLS](https://supabase.com/docs/guides/database/connecting-to-postgres)

## Перевірка game-reviews-dev

Міграції 001 і 002 та роль `catalog_read` уже застосовані в тестовому проєкті. Не запускайте `database/drafts/003_catalog_read.draft.sql` повторно в цій базі. Пароль ролі зберігається лише в локальному `server/.env`; у Git його немає. Вхід працює через Session pooler з TLS і перевіркою сертифіката.

Перевірено на порожній хмарній БД: `GET /api/games` і `GET /api/catalog/filters` повертають HTTP 200; запит гри, якої немає, і її відгуків повертає 404. Роль не має дозволу змінювати назви ігор, читати причини блокування або журнал модерації. Демо-дані в Supabase не завантажувалися.
## Профіль і перевірка сесії

Профільні маршрути в режимі Supabase вмикаються за наявності обох змінних:
`SUPABASE_PROFILE_DB_PASSWORD` (пароль окремої ролі `profile_write`) та
`SUPABASE_AUTH_PUBLISHABLE_KEY` (publishable key цього проєкту). Каталог продовжує
використовувати окремий пул `catalog_read`. Роль `profile_write` не використовується
в браузері. Застосування SQL 004 та активація входу ролі не відбуваються при старті сервера.

Для запитів потрібен `Authorization: Bearer <access_token>` із Supabase Auth.
`GET /api/profile` повертає власний профіль або `403 profile_required`, якщо профілю
немає. Для створення: `POST /api/profile`, JSON `{"nickname":"Мій нік"}`. Перший
успішний запит повертає 201, повторний 200 без перезапису; зайнятий нік повертає 409.
Роль і Auth ID із тіла запиту не приймаються. Без валідної сесії повертається 401.
Ознака блокування повертається власнику профілю, але не заважає увійти та читати.
### Перевірка профілю на game-reviews-dev

SQL 004 застосовано; окрему роль `profile_write` активовано, а її пароль збережено
локально в `server/.env`. У тестовому проєкті вимкнено підтвердження email.
Перевірено з реальним Supabase Auth: запит без токена повертає 401, валідна
сесія без профілю - 403, два одночасні створення - 201 та 200 з однаковим
профілем, повторний вхід - 200 з тим самим ID. Тестові Auth-акаунт і профіль
після перевірки видалено. Фронтенд форми ще не підключено.

## Перша публікація відгуку
`POST /api/games/:id/reviews` працює з валідним Supabase Bearer-токеном.
JSON: `{"body":"Текст відгуку","overallScore":84,"scores":{"gameplay":90}}`.
Текст і загальний бал 0–100 обов’язкові, решта критеріїв необов’язкові.
Успішна публікація повертає 201; без сесії — 401, без профілю або при
блокуванні — 403, для невідомої гри — 404, для гри в архіві або при
наявному відгуку цього автора — 409.

`review_write` має доступ лише до вузької функції першої публікації, без
прямих прав на таблиці. Функція повторно перевіряє профіль та стан гри в
БД, а унікальність пари автор/гра захищає від одночасних вставок.
Роль і SQL з `database/drafts/005_review_publish.draft.sql` не активуються при
старті. Для увімкнення маршруту після активації ролі потрібен локальний
`SUPABASE_REVIEW_DB_PASSWORD`. Ролі читання та профілів не розширюються.
Оновлення, видалення, повторна публікація та модерація не входять у цей етап.

005 застосовано в `game-reviews-dev`, серверну роль активовано. У живій БД
перевірено права лише на функцію та відмову, якщо профілів немає; через сайт
запит гостя повертає 401. Успішну публікацію, конфлікт і поріг рейтингу перевірено
на ізольованій БД. У хмарний каталог синтетичні відгуки не додавали.
### Редагування та видалення власного відгуку

`GET /api/games/:id/reviews/mine` повертає лише поточний власний відгук
або `{"review":null}`; `PUT` приймає той самий JSON, що публікація,
`DELETE` очищає текст і бали та виключає оцінку з агрегатів.
SQL 006 застосовано у game-reviews-dev. Роль `review_write` має тільки виклик
точкових функцій, без табличних прав. Власник не може змінювати стан модерації.
В ізольованих тестах перевірено заблокованого автора, архівну гру, прихований
відгук і відгук на перевірці. У живій БД наявний публічний відгук не змінювався;
всі три маршрути для гостя повертають 401.

### Republication and test catalogue

Apply database/drafts/007_review_republish.draft.sql after 006_review_owner.draft.sql.
The existing POST route can restore an author-deleted review in the same row. It
preserves the original ID/creation date and only restores public visibility if the
review was visible before deletion. A deleted pending submission is restored as a
hidden draft, not put back in the moderation queue without an explicit action.

Use database/seeds/003_demo_catalog_and_reviews.sql only in game-reviews-dev.
It adds 12 catalog games and 90 explicitly tagged synthetic reviews. The 10 demo
identities have no email, password or sign-in identity. The seed does not change
existing accounts or reviews. It is intended for repeatable test runs, not production.
Store cover files are served locally by the frontend.

### PlayMarks management features

In game-reviews-dev, apply drafts 008 through 013 in order and set the scoped
playmarks_write role password on the server. It can execute a short list of functions,
with no direct table access. Existing catalog, profile and review roles stay unchanged.
Run npm run start:supabase from server and npm run dev from client.

The first administrator is assigned out of band, not through the public profile
endpoint. Browser role labels control presentation only; the database verifies
permissions for every staff action. Access the staff panel via the avatar menu.

Asset uploads/cleanup and Auth account deletion require the server-only key in the
server configuration. The playmarks-media bucket serves public images; only the server
can write. Bucket setup is not part of the SQL deployment, and the actions fail safely
until Storage and the key are configured. Other PlayMarks features do not need it.

Run npm test in server and client, and npm run build in client.

Storage/Auth are configured and verified on game-reviews-dev. The live smoke test uploaded an avatar, refused unauthenticated writes, and confirmed deletion of the disposable Auth user, profile and image.
