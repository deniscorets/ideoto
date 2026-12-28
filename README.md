# Ideoto

Проекты, идеи, фичи и комментарии. Next.js, shadcn/ui, Tabler Icons, Postgres, better-auth.

## Запуск

Нужны Node и Docker.

    npm install
    npm run dev                     # разработка
    npm run build && npm start      # рабочая сборка

Обе команды сами поднимают базу и применяют новые файлы из `db/`. Адрес: http://localhost:4300.
Первый открывший приложение создаёт аккаунт администратора, остальных он добавляет в настройках.

## Настройки в `.env`

- `POSTGRES_PASSWORD`, `DATABASE_URL`: доступ к базе (порт 55440, только с этого компьютера)
- `BETTER_AUTH_SECRET`: ключ для подписи сеансов
- `APP_URL`: адрес приложения; с `https://` cookie становятся защищёнными

Файл `.env` не попадает в git. Данные лежат в томе Docker `ideoto_data`.
Копия базы: `docker compose exec -T db pg_dump -U ideoto ideoto > ideoto.sql`
