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
