# ኤፍታህ Lottery — cPanel Hosting & Real MySQL Setup Guide

This guide walks through every step to host the **ኤፍታህ Lottery** website, backend API, real MySQL database, and real JWT authentication on **cPanel**.

---

## Architecture on cPanel

- **Frontend Website**: Built React + Tailwind CSS app bundled inside `backend/public/` (or deployable separately to `public_html/`).
- **Backend Server**: Node.js + Express (`backend/server.js`) using `JWT` authentication (`Authorization: Bearer <token>`) and `bcryptjs` password hashing.
- **Database**: **MySQL / MariaDB** via `mysql2` (`backend/schema.mysql.sql`), with automatic table creation and row-level transaction locking (`FOR UPDATE`) when buyers reserve ticket numbers.

---

## Step 1 — Create the Real MySQL Database in cPanel

1. Log in to your **cPanel Dashboard**.
2. Open **MySQL® Databases** (or **Manage My Databases**).
3. Under **Create New Database**, enter a name (e.g. `eftah_db`) and click **Create Database**.
   - Note the full database name cPanel creates, e.g. `cpaneluser_eftah_db`.
4. Scroll to **MySQL Users -> Add New User**:
   - Enter a username (e.g. `eftah_user`) and generate a strong password.
   - Click **Create User**.
   - Note the full username, e.g. `cpaneluser_eftah_user`.
5. Scroll to **Add User To Database**:
   - Select your user (`cpaneluser_eftah_user`) and your database (`cpaneluser_eftah_db`).
   - Click **Add**, check **ALL PRIVILEGES**, and click **Make Changes**.

### Import the SQL Schema (Optional — also auto-runs on boot)
1. In cPanel, open **phpMyAdmin**.
2. Click your new database (`cpaneluser_eftah_db`) on the left.
3. Click the **Import** tab -> choose `backend/schema.mysql.sql` -> click **Go**.
   *(Even if you skip phpMyAdmin import, `backend/db.js` automatically runs `schema.mysql.sql` on first startup and seeds the admin account and payment settings.)*

---

## Step 2 — Deploy Code from GitHub to cPanel

### Method A: Using cPanel "Git™ Version Control" (Recommended)
1. In cPanel, open **Git™ Version Control**.
2. Click **Create**.
3. Paste your GitHub Repository URL: `https://github.com/MickyasB/eftah-lottery.git`
4. Set **Repository Path** to `/home/cpaneluser/eftah-lottery`.
5. Click **Create**. The repo (including pre-built `backend/public/` website files) is now cloned to your server.

### Method B: Upload ZIP via File Manager
1. Download the repo as a `.zip` from GitHub.
2. Open cPanel **File Manager**, upload to `/home/cpaneluser/eftah-lottery`, and extract.

---

## Step 3 — Configure the "Deploy a Node.js app" Screen in cPanel

On the cPanel **"Deploy a Node.js app"** screen:

- **Application path from root**: Leave **blank** (or enter `backend` — both work now because root `package.json` and `server.js` are configured as an Express app).
- **Framework**: Will detect **Express** (or if it shows *Not detected*, that's also fine as long as the commands below are set).
- **Node.js version**: `22` (or `20` — `>=18.0.0` is supported).
- **Package manager**: `npm`
- **Build command**: Leave **blank** *(because the built website is already committed inside `backend/public/` — leaving it blank makes deployment instant and avoids cPanel memory limits)*, **OR** enter `npm run build` if you want cPanel to rebuild `frontend/` from source.
- **Startup command**: `npm run start`

Click **Deploy**, then open **Environment Variables** in the app settings and add:
- `NODE_ENV` = `production`
- `JWT_SECRET` = *(enter a random 64-character secret string)*
- `DB_TYPE` = `mysql`
- `DB_HOST` = `localhost`
- `DB_PORT` = `3306`
- `DB_NAME` = `cpaneluser_eftah_db`
- `DB_USER` = `cpaneluser_eftah_user`
- `DB_PASSWORD` = `your_mysql_user_password`
- `ADMIN_DEFAULT_PASSWORD` = `ChooseAStrongAdminPassword`
- `SEED_SAMPLE_DATA` = `true`

Restart the app once environment variables are saved!

---

## Step 4 — Enable HTTPS (SSL) & Verify Database Connection

1. In cPanel, open **SSL/TLS Status** and run **AutoSSL** on your domain so `https://yourdomain.com` is secured.
2. Open `https://yourdomain.com/api/health` in your browser.
   You should see:
   ```json
   {
     "ok": true,
     "app": "Eftah Lottery API",
     "db": "mysql"
   }
   ```
   Confirming `"db": "mysql"` proves your website is connected to your real cPanel MySQL database.

---

## Step 5 — Secure Admin Login & Payment Accounts

1. Visit `https://yourdomain.com/admin`.
2. Sign in with:
   - Username: `eftah_admin`
   - Password: the `ADMIN_DEFAULT_PASSWORD` you set (or `admin` if unchanged).
3. Go to **Settings** tab:
   - Update your live **Telebirr** and **CBE Bank** receiving account details.
   - Change the admin username/email/password immediately if using the default.

---

## Optional — Alternative Split Hosting (`public_html` Static + API Subdomain)

If your hosting plan prefers serving static files from `public_html`:
1. Set your Node.js App URL to `api.yourdomain.com` (`Application root: eftah-lottery/backend`, startup `server.js`).
2. Locally build the frontend pointing to the API subdomain:
   ```bash
   cd frontend
   VITE_API_URL=https://api.yourdomain.com npm run build
   ```
3. Upload everything inside `frontend/dist/` (including `.htaccess` for React SPA routes) into `public_html/`.

---

## Connecting the Android APK to Your Live cPanel Domain

In `frontend/src/services/api.js`, or at runtime in the app's connection banner (**Server URL** button), point the app to `https://yourdomain.com`, or rebuild the APK after setting `VITE_API_URL=https://yourdomain.com` in `frontend/.env.production`.
