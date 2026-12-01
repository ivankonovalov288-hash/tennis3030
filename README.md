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

## Заявки (Yandex Cloud)
Функция Node.js 22, вход `index.handler`, файл `functions/index.mjs`, таймаут 10 с, публичный вызов.
Переменные: `ALLOWED_ORIGINS` (`https://tennis3030.ru,https://www.tennis3030.ru`), `CHAT_ID`, секрет `BOT_TOKEN` из Lockbox. Токен не хранить в репозитории.
Заявка целиком (телефон, имя, ответы квиза) приходит в чат `CHAT_ID`. Копии нет: если бот недоступен, посетитель увидит ошибку и предложение позвонить.
