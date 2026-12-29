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

## Приложение для Mac

Нужен Mac с процессором Apple и macOS 14 или новее. Скачайте [Ideoto.dmg](https://github.com/deniscorets/ideoto/releases/latest/download/Ideoto.dmg), откройте и перетащите Ideoto в «Программы».

Приложение не заверено у Apple, поэтому в первый раз macOS его не откроет. Закройте предупреждение и нажмите «Всё равно открыть» внизу страницы «Системные настройки → Конфиденциальность и безопасность». Это нужно один раз.

То же самое в Терминале, без предупреждений (закройте Ideoto, если он уже открыт):

```sh
curl -fL -o /tmp/Ideoto.zip https://github.com/deniscorets/ideoto/releases/latest/download/Ideoto.zip
rm -rf /Applications/Ideoto.app
ditto -x -k /tmp/Ideoto.zip /Applications
open /Applications/Ideoto.app
```

Дальше приложение обновляется само: «Настройки → Приложение» или «Ideoto → Проверить обновления…».

Код лежит в `mac`. Интерфейс тот же, что на сайте, но встроен в приложение: от сервера нужны только данные. Сборка (нужны Node.js и `xcode-select --install`): `mac/build.sh`, результат в `mac/build/Ideoto.app`.

## Выпуск версии

Номер состоит из трёх цифр от 0 до 9: после `0.1.9` идёт `0.2.0`, после `0.9.9` идёт `1.0.0`.

```sh
npm version 0.2.1 --no-git-tag-version      # номер один для сервера и приложения
git commit -am "Ideoto 0.2.1" && git tag v0.2.1 && git push origin main v0.2.1
mac/build.sh && mac/pack.sh                 # Ideoto.zip и Ideoto.dmg
docker buildx build --platform linux/amd64 --load -t deniscorets/ideoto:0.2.1 .
deploy/bundle.sh                            # ideoto-server.tar.gz
docker push deniscorets/ideoto:0.2.1 && docker push deniscorets/ideoto:latest
gh release create v0.2.1 mac/build/Ideoto.{zip,dmg} deploy/build/ideoto-server.tar.gz --title "Ideoto 0.2.1" --notes "Что нового"
```

Приложения находят новую версию по последнему релизу, файл в нём должен называться `Ideoto.zip`. Установка сервера: `deploy/README.md`.
