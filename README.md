# ЗемляОблік

Інформаційна система обліку купівлі-продажу земельних ділянок (курсова робота з МПІС).

## Запуск
1. Встановіть Node.js 22.5 або новіший.
2. У цьому каталозі виконайте `npm start`.
3. Відкрийте http://localhost:3000

Тестові облікові записи (пароль `12345678`): buyer@zemlya.ua, seller@zemlya.ua, manager@zemlya.ua, notary@zemlya.ua, admin@zemlya.ua.

## Тести
`npm test`

## Зміна клієнтського коду
`npm install`, потім `npm run build`.

Щоб скинути дані, видаліть `data/zemlya.db`.

## Розгортання на Vercel
Проєкт уже налаштовано (`vercel.json`, `api/index.js`).

**Через GitHub (без командного рядка):**
1. Створіть репозиторій на github.com і завантажте в нього вміст цієї папки (Add file → Upload files).
2. На vercel.com: Add New → Project → Import цього репозиторію → Deploy (налаштування підхопляться з `vercel.json`).
3. Бажано: Settings → Environment Variables → `SESSION_SECRET` = довгий випадковий рядок → Redeploy.

**Через Vercel CLI:** `npm i -g vercel`, потім у цій папці `vercel` і `vercel --prod`.

Обмеження: на Vercel база SQLite зберігається в тимчасовому каталозі `/tmp`, тому після простою дані повертаються до тестових. Для постійного зберігання потрібна зовнішня БД (Turso, Postgres).
