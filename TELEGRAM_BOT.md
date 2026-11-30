# Telegram-бот MasterDirect

Бот: https://t.me/master_direct_bot
Код: папка `worker/` — Cloudflare Worker (бесплатный тариф, не засыпает).

## Что умеет

Меню после `/start` (при первом запуске — выбор языка: русский, ქართული, English):

1. **📋 Разместить заказ** (`/job`) — город → вид работ → описание → имя → телефон → бюджет → до 3 фото и 2 видео → заказ в `/jobs`.
2. **🧮 Калькулятор материалов** (`/calc`) — плитка, ламинат, краска, обои, штукатурка, стяжка по размерам комнаты; кнопки «Полный калькулятор» и «Заказать эту работу».
3. **👷 Я мастер — в каталог** (`/master`) — имя → телефон → виды работ → город → район → 1–5 фото и до 3 видео → карточка в `/masters`. После публикации мастер автоматически получает заказы по своим видам работ.
4. **🔔 Получать заказы** (`/notify`) — подписка на новые заказы по видам работ и городу; изменить или отключить там же.
5. **⭐ Отзыв** (`/review`) — на модерацию в `site_reviews`.
6. `/lang` — сменить язык, `/cancel` — отменить, `/myid` — узнать свой chat id.

## Уведомления о заказах

Каждые 5 минут воркер проверяет таблицу `order` в Supabase и рассылает новые заказы — и созданные на сайте, и из бота (из бота — сразу). Получают:
- мастера с подпиской, если совпадает вид работ и город (заказы с сайта с другим видом работ — всем подписчикам города);
- администраторы из переменной `ADMIN_CHAT_IDS` (плюс новые анкеты мастеров и отзывы).

Телефон заказчика в уведомление не попадает — кнопка ведёт на `/jobs`.

## Как устроено

- Webhook: `https://masterdirect-bot.<поддомен>.workers.dev/telegram/webhook` с секретным заголовком.
- Диалоги, язык, подписки и фото в процессе — в базе Cloudflare D1 `masterdirect-bot`: не теряются при перезапусках, альбомы фото принимаются целиком, повторные доставки от Telegram отбрасываются.
- Заказы, мастера, отзывы и файлы — в Supabase, как раньше (таблицы `order`, `order_files`, `specialist`, `portfolio_works`, `work_videos`, `site_reviews`; бакеты `orders-files`, `portfolio`).
- Тот же воркер обслуживает удаление с сайта: `DELETE /api/orders/:id`, `DELETE /api/portfolio-works/:id`.
- Проверка: `GET /health` → `"build":"cf-worker-v1"`.

## Выкладка

Автоматически при изменениях в `worker/` на `main` — workflow `.github/workflows/deploy-bot.yml`: тесты → деплой → секреты → регистрация webhook и меню команд на трёх языках.

Секреты в GitHub (Settings → Secrets and variables → Actions → **Secrets**):

| Имя | Где взять |
|-----|-----------|
| `CLOUDFLARE_API_TOKEN` | Cloudflare → My Profile → API Tokens → Create Token → шаблон «Edit Cloudflare Workers» + право **D1: Edit** |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare → Workers & Pages → справа «Account ID» |
| `TELEGRAM_BOT_TOKEN` | @BotFather → /mybots → бот → API Token |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → `service_role` (начинается с `eyJ`) |

Необязательно, во вкладке **Variables**: `ADMIN_CHAT_IDS` — chat id через запятую (узнать: написать боту `/myid`).

Ручной запуск: Actions → «Deploy Telegram bot (Cloudflare)» → Run workflow.

## Локальная проверка

```bash
cd worker
npm ci
npm test        # сценарии на имитации Telegram и Supabase
npx tsc --noEmit
```

Старый вариант на Railway (`src/bot`, `Dockerfile`, `RAILWAY.md`) больше не используется. Не запускайте его с тем же токеном — Telegram отдаёт сообщения только одному получателю.
