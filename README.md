# ኤፍታህ Lottery Platform

Full-stack lottery web & mobile platform with scheduled draw dates (`10,000,000 Birr`, `Home`, `Car` draws), multi-tier rewards, interactive ticket number picker + Quick Pick, direct Telebirr & CBE checkout, real-time SSE updates, JWT authentication, MySQL/PostgreSQL support, and an Admin Control Panel.

## Key Features
- **Website & User App (2 Main Pages)**:
  1. **Buy Tickets**: Browse open & completed lotteries, filter by category (`Home`, `Car`, `Cash Jackpot`), view live draw countdowns and multi-tier rewards, pick custom ticket numbers or Quick Pick, and submit Telebirr / CBE payment references.
  2. **My Tickets**: Track pending verification, confirmed tickets, rejected orders, winning prize tiers, and update account password.
- **Admin Control Panel (`/admin`)**:
  - **Verify Payments**: Telebirr & CBE split verification tables, daily/weekly/monthly/total revenue sums, CSV export, approve (confirm tickets) & reject (release ticket numbers).
  - **Post Lottery**: Quick templates (`10,000,000 Birr Draw`, `Home Draw`, `Car Draw`), scheduled draw date/time, ticket price, ticket count, multi-tier reward list, and prize banner uploads.
  - **Lotteries & Draws**: Manual or automatic scheduled draw execution (`crypto.randomInt`), reschedule dates, inspect winner contacts, or cancel draws.
  - **Users & Settings**: Manage user roles/status, Telebirr/CBE receiving accounts, and admin credentials.
- **Real Database & Authentication**:
  - **MySQL / MariaDB** (`backend/schema.mysql.sql`, ideal for **cPanel**) and **PostgreSQL** (`backend/schema.sql`), with zero-config JSON store fallback for local testing.
  - **JWT Bearer Authentication** (`jsonwebtoken`) + `bcryptjs` password hashing.

## ኤፍታህ ኦንላይን ዕፃ — ኣብ መቐለ
- **40 prizes** (G+2 house, villa, BYD Yuan Up, 2 BYD Seagull, 5 M J Motor work cars, 5 electric Bajaj, 5 RTR motorcycles, 20 Dodai electric motorbikes) with photos in `frontend/public/prizes/`. Admin → Post Lottery → **ኤፍታህ መቐለ — 40 ሽልማታት** fills them in; enter the ticket price, ticket count and draw date yourself.
- **Payment**: CBE account `1000823098597`, receiver **ኪሮስ ሀይለስላሴ**, app link `drawdrop-raffle.web.app/eftah-online-etsa.apk`, receipts on Telegram `0964242412` (all editable in Admin → Settings).
- **Languages**: ትግርኛ (default), አማርኛ, English.
- **Computerized draw**: at the draw time (or when every ticket is sold) the server picks one ticket per prize with `crypto.randomInt`; winners are announced live and on Telegram.

### Receipt auto-check
When a customer uploads a receipt screenshot (in the app or on Telegram) the server:
1. reads it (OCR, works offline) — reference number, amount, receiver;
2. rejects receipts whose reference number or image was already used;
3. opens the bank's own receipt page (CBE `apps.cbe.com.et`, Telebirr `transactioninfo.ethiotelecom.et`) to confirm receiver and amount;
4. answers the customer at once and, depending on Admin → Settings, confirms the tickets automatically.

| Result | Meaning | Default action |
|---|---|---|
| verified | bank page confirms receiver + amount | auto-confirm (on) |
| matched | screenshot shows right receiver + amount | admin confirms (auto-confirm off by default) |
| needs_review / mismatch / unreadable | details missing or wrong | admin decides |
| duplicate | receipt already used | auto-reject |

The Telebirr receipt page often blocks servers outside Ethiopia; then the result falls back to the screenshot check.

### Telegram bot
1. Create a bot with **@BotFather**, set `TELEGRAM_BOT_TOKEN` in `backend/.env`, restart.
2. Send `/myid` to the bot from the admin's Telegram and put that number in `TELEGRAM_ADMIN_CHAT_IDS`. Admins get every receipt that needs a decision with **Approve / Reject** buttons.
3. To have the bot answer messages sent to the **0964242412** Telegram account itself: on that account open *Settings → Telegram Business → Chatbots* and add the bot (needs Telegram Premium). Otherwise customers use the bot's own chat.
4. On cPanel (apps sleep when idle) set `TELEGRAM_WEBHOOK_URL=https://yourdomain.com` so Telegram wakes the app.

Customers who paid directly to the account can just send the screenshot: the bot reads the amount, gives them random ticket numbers in the open draw (amount ÷ ticket price) and replies with them.

## Local Development
1. Backend (`PORT=5000`):
   ```bash
   cd backend
   npm install
   npm start
   ```
2. Frontend (`PORT=5173`):
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

## Hosting on cPanel (MySQL + Node.js App)
See the complete step-by-step guide in [CPANEL_DEPLOYMENT_GUIDE.md](./CPANEL_DEPLOYMENT_GUIDE.md).

## Default Credentials (Testing)
- **Admin (`/admin`)**: `eftah_admin` / `admin` *(change in production via `ADMIN_DEFAULT_PASSWORD` or Admin Settings)*
- **Demo User**: `abebe_k` / `123456`
