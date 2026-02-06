# Round API (через Telegram)

Один endpoint для авто-сброса кнопки у игроков, когда админ нажимает «Start new round». При новом раунде бот отправляет сообщение в ваш Telegram-чат.

## Деплой на Vercel

1. Зарегистрируйтесь на [vercel.com](https://vercel.com), установите [Vercel CLI](https://vercel.com/docs/cli) или деплойте через GitHub.
2. В корне проекта выполните: `vercel` (или подключите репозиторий в панели Vercel).
3. В настройках проекта (Settings → Environment Variables) добавьте:
   - `ROUND_API_ADMIN_KEY` — тот же ключ, что и у админки (например 1234)
   - `TELEGRAM_BOT_TOKEN` — токен бота
   - `TELEGRAM_CHAT_ID` — ID чата или канала (например -1003606890826 или @hit_hunters)
4. После деплоя скопируйте URL, например: `https://ваш-проект.vercel.app`
5. В **app.js** и **admin.js** укажите:
   - `ROUND_API_URL = 'https://ваш-проект.vercel.app/api/round'`

## Поведение

- **GET /api/round** — возвращает `{ "roundId": number }`. Участники опрашивают раз в 3 сек; при смене roundId кнопка сбрасывается.
- **POST /api/round** — тело: `{ "key": "ваш_админ_ключ" }`. Устанавливает новый roundId и отправляет в Telegram сообщение: «New round started! / Новый раунд! / Yeni raund!».

Таким образом синхронизация идёт «через Telegram»: тот же бот и тот же чат; участники получают сигнал через общий API, а в чат приходит уведомление о новом раунде.
