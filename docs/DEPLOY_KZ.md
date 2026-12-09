# Развёртывание на сервере в Казахстане

Закон РК «О персональных данных и их защите» (ст. 12) требует хранить персональные данные граждан РК на территории
Казахстана. Поэтому данные реальных детей — только на сервере в РК. Публичное демо (Railway) работает на вымышленных данных.

## Что нужно
- VPS у казахстанского провайдера (дата-центр в РК): 2 vCPU, 4 ГБ RAM, 40 ГБ SSD, Ubuntu 24.04.
- Домен с A-записью на IP сервера (HTTPS-сертификат Caddy получит автоматически). Без домена и HTTPS не работают
  service worker, установка значков на планшет и экран занятия без интернета (см. «Планшеты и service worker»).
- Docker Engine и плагин docker compose.

## Установка

```bash
# 1. Docker
curl -fsSL https://get.docker.com | sh

# 2. Код
git clone https://github.com/gennadiy0041/nuks-digital.git && cd nuks-digital

# 3. Секреты (файл .env рядом с docker-compose.yml, в git не попадает)
cat > .env <<'EOF'
DOMAIN=nuks.example.kz
POSTGRES_PASSWORD=<длинный случайный пароль>
BETTER_AUTH_SECRET=<openssl rand -base64 32>
DEMO_ENABLED=false
BACKUP_KEEP_DAYS=14
# Администраторы платформы (/admin): email через запятую, регистр не важен. Пусто — /admin отвечает 404 всем.
ADMIN_EMAILS=admin@nuks.example.kz
EOF
chmod 600 .env

# 4. Запуск: postgres → миграции → приложение → caddy (HTTPS) → бэкапы
docker compose up -d --build
docker compose ps
curl -fsS https://nuks.example.kz/api/health
```

## Обновление

```bash
git pull
docker compose up -d --build   # миграции применяются одноразовым контейнером migrate до запуска app
```

Планшеты и телефоны получают новую версию сами при следующем открытии приложения (см. ниже).

## Администратор платформы (`ADMIN_EMAILS`)
- Раздел `/admin`: заявки центров на тариф (подключить / отклонить), заявки на пилот с сайта (только чтение) и общие
  счётчики «реальные / демо» (центры, дети, проведённые занятия — только числа). Профилей, занятий и отчётов детей
  администратор платформы не видит; доступ к детям — только у сотрудников центра.
- Пускает только адреса из `ADMIN_EMAILS` (переменная передаётся контейнеру `app` в `docker-compose.yml`);
  остальным вошедшим раздел отвечает 404 (без входа — страница входа). Аккаунт администратора — обычный аккаунт
  (например, зарегистрированный на `/register`): добавьте его email в `.env` и выполните `docker compose up -d`
  (контейнер `app` пересоздастся с новым окружением).
- Решения по заявкам пишутся в журнал центра (`plan.activate`, `plan.request`).

## PDF-отчёты
- `GET /api/reports/<id>` формирует PDF по запросу и сразу отдаёт его (`Cache-Control: no-store`); на сервере файл
  не сохраняется. Каждая выдача — запись `report.pdf` в журнале центра.
- Шрифты Noto Sans (кириллица с казахскими буквами) лежат в `web/assets/fonts` и читаются с диска. В standalone-сборку
  они попадают через `outputFileTracingIncludes` в `web/next.config.ts`, а `docker/Dockerfile` дополнительно копирует
  их в образ (`/app/web/assets/fonts`). Проверка после обновления:
  ```bash
  docker compose exec app ls web/assets/fonts       # NotoSans-Bold.ttf  NotoSans-Regular.ttf
  ```
  Если шрифтов нет, скачивание PDF отвечает 500, а в `docker compose logs app` — «PDF: не найден шрифт».

## Планшеты и service worker
- Service worker (`/sw.js`) и установка значков работают **только по HTTPS** (исключение — `localhost` при разработке).
  Открывать приложение по IP-адресу или по `http://` нельзя: экран ребёнка не сохранится для работы без интернета.
- `docker/Caddyfile` отдаёт `/sw.js` и манифесты экрана ребёнка (`/kid.webmanifest`, `/kid.kk.webmanifest`,
  `/kid.en.webmanifest`) с `Cache-Control: no-cache`, чтобы браузер каждый раз
  сверялся с сервером и новая версия (смена `VERSION` в `web/public/sw.js`) доходила до планшетов сразу.
  Проверка:
  ```bash
  curl -sI https://nuks.example.kz/sw.js | grep -i cache-control   # cache-control: no-cache
  ```
- Что хранится на планшетах и устройствах специалистов и сколько — `docs/DEVICE_SETUP.md` §8 и `docs/PRIVACY.md`.

## Бэкапы
- Контейнер `backup` раз в сутки делает `pg_dump` в `./backups` и хранит `BACKUP_KEEP_DAYS` дней.
- Раз в сутки копируйте `./backups` на второй носитель **в Казахстане** (другой сервер или хранилище провайдера в РК).
- Восстановление: `docker compose exec -T db pg_restore -U nuks -d nuks --clean < backups/nuks-<дата>.dump`.
- Проверяйте восстановление на тестовом сервере раз в месяц.

## Логи
- `docker compose logs app` — журнал приложения (без персональных данных: в логах нет имён и дат рождения детей).
- Журнал действий и доступа к данным ребёнка хранится в БД (таблица `audit_log`), то есть тоже в РК.

## Безопасность
- Порты наружу: только 80/443 (Caddy). Postgres доступен только внутри сети docker compose.
- Обновляйте образы раз в месяц (`docker compose pull && docker compose up -d --build`) и следите за security-релизами Next.js.
- Доступ по SSH — только по ключам; включите `ufw` (22, 80, 443).
