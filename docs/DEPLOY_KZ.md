# Развёртывание на сервере в Казахстане

Закон РК «О персональных данных и их защите» (ст. 12) требует хранить персональные данные граждан РК на территории
Казахстана. Поэтому данные реальных детей — только на сервере в РК. Публичное демо (Railway) работает на вымышленных данных.

## Что нужно
- VPS у казахстанского провайдера (дата-центр в РК): 2 vCPU, 4 ГБ RAM, 40 ГБ SSD, Ubuntu 24.04.
- Домен с A-записью на IP сервера (HTTPS-сертификат Caddy получит автоматически).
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
