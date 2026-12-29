# Установка на сервер

Нужны сервер linux/amd64 с Docker и Compose и reverse proxy с https для вашего домена.
Ниже `user@server` и `ideoto.example.com` замените на свои.

## 1. Скопировать файлы

**Из архива.** Скачайте [ideoto-server.tar.gz](https://github.com/deniscorets/ideoto/releases/latest/download/ideoto-server.tar.gz) и положите на сервер. Внутри образ Ideoto и всё, что нужно для запуска, Docker Hub понадобится только для базы (`postgres:17-alpine`).

```sh
tar -xzf ideoto-server.tar.gz && mv ideoto-server ~/ideoto && cd ~/ideoto
docker load -i image.tar && rm image.tar
```

**Или из папки проекта на Mac.** Тогда образ скачается с Docker Hub сам.

```sh
ssh user@server 'mkdir -p ~/ideoto'
cd ~/Projects/ideoto/deploy
scp compose.yaml .env.example user@server:ideoto/
```

## 2. Настройки (на сервере)

```sh
cd ~/ideoto
cp .env.example .env && chmod 600 .env
sed -i "s/^DOMAIN=.*/DOMAIN=ideoto.example.com/" .env
sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 32)/" .env
sed -i "s/^BETTER_AUTH_SECRET=.*/BETTER_AUTH_SECRET=$(openssl rand -hex 32)/" .env
sed -i "s/^SETUP_CODE=.*/SETUP_CODE=$(openssl rand -hex 8)/" .env
```

Выполняйте один раз: после первого запуска пароль базы менять в этом файле нельзя.

## 3. Перенести данные с Mac (по желанию, до первого запуска)

На Mac:

```sh
cd ~/Projects/ideoto
docker compose exec -T db pg_dump -U ideoto -Fc ideoto > ~/ideoto.dump
scp ~/ideoto.dump user@server:ideoto/
```

На сервере:

```sh
cd ~/ideoto
docker compose up -d --wait db
docker compose exec -T db pg_restore -U ideoto -d ideoto < ideoto.dump
```

Логин и пароль останутся прежними. Потом удалите `ideoto.dump` в обоих местах.

## 4. Запуск и reverse proxy

```sh
docker compose up -d
```

Ideoto отвечает по http на `127.0.0.1:4300`. Если proxy на другой машине, укажите в `.env` локальный адрес сервера: `BIND=192.168.x.x`, и закройте порт от всех, кроме proxy.

Что нужно от proxy: https, запросы до 10 МБ, заголовки `Host`, `X-Forwarded-For` (настоящий адрес посетителя, для защиты от подбора пароля) и `X-Forwarded-Proto`. Пример для nginx, внутри `server` с вашим сертификатом:

```nginx
client_max_body_size 10m;

location / {
    proxy_pass http://127.0.0.1:4300;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

## 5. Первый вход

Откройте `https://ideoto.example.com`. Если данные не переносили, создайте аккаунт с кодом установки: `grep SETUP_CODE .env`.

На iPhone: Safari, «Поделиться», «На экран „Домой“».

## Обслуживание

Команды выполняются в `~/ideoto`.

- Состояние: `docker compose ps`, журнал: `docker compose logs app --tail 50`.
- Обновление: `docker compose pull && docker compose up -d`. База обновится сама.
- Обновление из архива, без Docker Hub: `tar -xzf ideoto-server.tar.gz && docker load -i ideoto-server/image.tar && docker compose up -d`. Свой `.env` при этом не меняется, новый `compose.yaml` лежит в `ideoto-server`.
- Оставить только сервер для приложения, без сайта: `WEB=off` в `.env`, затем `docker compose up -d`. Ideoto в браузере и на iPhone при этом перестанет открываться.
- Закрепить версию: `VERSION=0.2.0` в `.env`.

Данные:

- Копии базы: `backups`, раз в сутки, последние 14. Время от времени забирайте их с сервера.
- Восстановление из копии (заменит текущие данные):

```sh
docker compose stop app
docker compose exec -T db pg_restore -U ideoto -d ideoto --clean --if-exists < backups/ideoto-ДАТА.dump
docker compose start app
```

Не запускайте `docker compose down -v`: ключ `-v` удаляет базу.
