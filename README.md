# Сайт теннисной школы

- `npm run dev` — запуск у себя, `npm run build` — сборка, `npm test` — тесты функции.
- Данные, цены, акции, вопросы квиза: `src/data/site.ts`. Статьи: `src/pages/blog/*.md`.
- Перед запуском: заполнить данные и поставить `draft: false`.

## Публикация
1. Репозиторий на GitHub, Settings → Pages → Source: GitHub Actions.
2. Домен tennis3030.ru (REG.RU): DNS-записи ниже, потом Settings → Pages → Custom domain → `tennis3030.ru` → Enforce HTTPS.

### DNS в REG.RU для tennis3030.ru
Сейчас у домена DNS-серверы хостинга (`ns1.hosting.reg.ru`). Сначала: Домены → tennis3030.ru → DNS-серверы → «Бесплатные DNS-серверы REG.RU» (`ns1.reg.ru`, `ns2.reg.ru`), чтобы сайт не зависел от продления хостинга. Затем «Управление зоной» и записи:

| Тип | Имя | Значение |
|---|---|---|
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| AAAA | @ | 2606:50c0:8000::153 |
| AAAA | @ | 2606:50c0:8001::153 |
| AAAA | @ | 2606:50c0:8002::153 |
| AAAA | @ | 2606:50c0:8003::153 |
| CNAME | www | ivankonovalov288-hash.github.io |

Старые A-записи REG.RU (заглушка «домен припаркован») удалить. Для защиты от перехвата домена — подтвердить его в GitHub: Settings профиля → Pages → Add a domain (TXT-запись).
3. Settings → Secrets and variables → Actions → Variables: `PUBLIC_LEAD_ENDPOINT` — адрес функции.

## Заявки (хостинг REG.RU → Telegram)
Посредник `server/lead.php` принимает заявку с сайта и пересылает её в чат. Токен бота хранится только на хостинге.

1. Бот: в @BotFather `/newbot`, токен сохранить у себя. Добавить бота в чат заявок.
2. ID чата: написать в чате любое сообщение, открыть в браузере `https://api.telegram.org/bot<ТОКЕН>/getUpdates`, взять `"chat":{"id":-100...}`. Если пусто — отправить в чат `/start@имя_бота` и обновить страницу.
3. Хостинг REG.RU → панель хостинга → сайт `tennis3030.online` → включить бесплатный SSL (Let's Encrypt).
4. Файловый менеджер, папка сайта `www/tennis3030.online`: загрузить `server/lead.php` и `server/.htaccess`.
5. На два уровня выше `lead.php` (рядом с папкой `www`) создать `lead-config.php` по образцу `server/lead-config.example.php`, вписать токен и ID чата. Этот файл не публикуется и не лежит в репозитории.
6. GitHub → Settings → Secrets and variables → Actions → Variables: `PUBLIC_LEAD_ENDPOINT` = `https://tennis3030.online/lead.php`, затем перезапустить публикацию.
7. Отправить тестовую заявку с сайта.

`.htaccess` перенаправляет всё остальное на tennis3030.online на основной домен tennis3030.ru.
