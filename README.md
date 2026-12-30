# Ideoto

Место для своих проектов: идеи, планы, то, что сейчас в работе, и заметки рядом. Ideoto стоит на вашем сервере, данные лежат в вашей базе. Открывается в браузере, на iPhone и в приложениях для Mac, Windows и Linux.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/overview-dark.png">
  <img alt="Страница «Обзор»: строка для новой идеи, полка с проектами, списки дел и недавние заметки" src="docs/overview-light.png">
</picture>

## Что умеет

- **Обзор.** Все проекты на одной полке, под ними то, что сейчас в работе, правки и что дальше. Новая идея записывается одной строкой.
- **Сроки.** Записи можно назначить день. Список «Сроки» собирает просроченное, сегодняшнее и ближайшее из всех проектов, а самое срочное видно в Обзоре.
- **Правки.** Отдельное место для того, что уже есть, но требует изменений. Готовую запись можно вернуть сюда и доработать.
- **Проекты.** У каждого свой цвет, готовый или любой другой, и значок: их больше двухсот, есть поиск. Записи внутри можно разложить по разделам и расставить в своём порядке.
- **Путь записи.** Идея, в планах, в работе, готово. То, до чего руки дойдут нескоро, ждёт в «Когда-нибудь». Готовое собирается в журнал по датам.
- **Комментарии** к записям: ход мысли остаётся рядом с делом.
- **Заметки.** Простой текст или Markdown с подсветкой кода, отдельно или внутри проекта. Заголовки, списки, цитаты и код ставятся кнопками, на iPhone они лежат над клавиатурой.
- **Теги и поиск** по всем проектам и заметкам сразу. Тег можно добавить кнопкой или написать прямо в тексте: `#тег`.
- **Синхронизация.** Изменения с других устройств появляются сами за несколько секунд.
- **Копирование списком.** Отметьте несколько записей или заметок кнопкой «Выбрать несколько», и их названия попадут в буфер обмена списком. На компьютере быстрее так: ⌘ или Ctrl и клик, Shift берёт всё подряд.
- **Изображения.** Снимок экрана вставляется в запись из буфера обмена, перетаскивается мышью или выбирается кнопкой. Хранятся они в базе вашего сервера.
- **Импорт и экспорт** всех данных, кроме изображений, одним файлом.
- **Несколько пользователей**, у каждого свои проекты. Вход по логину и паролю, без внешних сервисов.
- **Состояние сервера** в настройках: пинг, версия, база, место на диске и последняя резервная копия.

Есть светлая и тёмная темы. Интерфейс на русском языке.

## Как поставить

1. **Сервер.** Нужны Docker на linux/amd64 и домен с https. Возьмите [ideoto-server.tar.gz](https://github.com/deniscorets/ideoto/releases/latest/download/ideoto-server.tar.gz) и следуйте [инструкции](deploy/README.md). Копии базы делаются каждую ночь.
2. **iPhone.** Откройте свой адрес в Safari и выберите «Поделиться → На экран „Домой“».
3. **Mac, Windows, Linux.** Поставьте приложение, как описано ниже, и укажите адрес сервера. Если браузер и iPhone не нужны, сайт на сервере можно выключить: `WEB=off`.

Для работы нужна связь с сервером, без интернета Ideoto не открывается.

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

## Приложение для Windows и Linux

Нужен 64-разрядный процессор Intel или AMD. Файлы последней версии:

| Система | Файл | Установка |
|---|---|---|
| Windows 10 и 11 | [Ideoto-Setup.exe](https://github.com/deniscorets/ideoto/releases/latest/download/Ideoto-Setup.exe) | открыть, права администратора не нужны |
| Ubuntu, Debian | [ideoto.deb](https://github.com/deniscorets/ideoto/releases/latest/download/ideoto.deb) | `sudo apt install ./ideoto.deb` |
| Fedora и похожие | [ideoto.rpm](https://github.com/deniscorets/ideoto/releases/latest/download/ideoto.rpm) | `sudo dnf install ./ideoto.rpm` |
| Другой Linux | [Ideoto.AppImage](https://github.com/deniscorets/ideoto/releases/latest/download/Ideoto.AppImage) | `chmod +x Ideoto.AppImage`, затем открыть |

У установщика для Windows нет платной подписи, поэтому SmartScreen может показать предупреждение: «Подробнее», затем «Выполнить в любом случае».

Приложение обновляется само, как и на Mac. Для deb и rpm система при этом спросит пароль администратора. Меню открывается клавишей Alt.

Код лежит в `desktop`: оболочка на Electron, интерфейс общий с приложением для Mac. Сборка для той системы, на которой запущена: `cd desktop && npm ci && npm run build`, результат в `desktop/build/dist`. Проверки: `desktop/test`, на GitHub их запускает `.github/workflows/desktop.yml`.

## Разработка

Next.js, React, Tailwind, shadcn/ui, Tabler Icons, Postgres и better-auth. Нужны Node и Docker.

    npm install
    npm run dev                     # разработка
    npm run build && npm start      # рабочая сборка

Обе команды сами поднимают базу и применяют новые файлы из `db/`. Адрес: http://localhost:4300.
Первый открывший приложение создаёт аккаунт администратора, остальных он добавляет в настройках.

### Настройки в `.env`

- `POSTGRES_PASSWORD`, `DATABASE_URL`: доступ к базе (порт 55440, только с этого компьютера)
- `BETTER_AUTH_SECRET`: ключ для подписи сеансов
- `APP_URL`: адрес приложения; с `https://` cookie становятся защищёнными

Файл `.env` не попадает в git. Данные лежат в томе Docker `ideoto_data`.
Копия базы: `docker compose exec -T db pg_dump -U ideoto ideoto > ideoto.sql`

## Выпуск версии

Номер состоит из трёх цифр от 0 до 9: после `0.1.9` идёт `0.2.0`, после `0.9.9` идёт `1.0.0`.

```sh
npm version 0.2.8 --no-git-tag-version      # номер один для сервера и приложений
git commit -am "Ideoto 0.2.8" && git tag v0.2.8 && git push origin main v0.2.8
mac/build.sh && mac/pack.sh                 # Ideoto.zip и Ideoto.dmg
deploy/bundle.sh                            # ideoto-server.tar.gz
docker buildx build --platform linux/amd64 --push -t deniscorets/ideoto:0.2.8 -t deniscorets/ideoto:latest .

# Windows и Linux собирает и проверяет GitHub, когда приходит тег
gh run watch $(gh run list -w desktop -b v0.2.8 -L 1 --json databaseId -q '.[0].databaseId') --exit-status
# Оттуда же файлы попадают в черновик релиза
gh workflow run release -f tag=v0.2.8 -f run=$(gh run list -w desktop -b v0.2.8 -L 1 --json databaseId -q '.[0].databaseId')

# Когда черновик готов: файлы для Mac и сервера, затем публикация
gh release upload v0.2.8 mac/build/Ideoto.{zip,dmg} deploy/build/ideoto-server.tar.gz
gh release edit v0.2.8 --draft=false --latest --notes "Что нового"
```

Приложения находят новую версию по последнему релизу, в нём должны быть `Ideoto.zip` для Mac, `latest.yml` для Windows и `latest-linux.yml` для Linux. Поэтому релиз публикуется, только когда в нём все файлы. Установка сервера: `deploy/README.md`.
