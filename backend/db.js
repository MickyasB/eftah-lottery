const { Pool } = require('pg');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config();

const DATA_DIR = path.join(__dirname, 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

let pgPool = null;
let mysqlPool = null;
let dbMode = 'json'; // 'mysql' | 'postgres' | 'json'

const dbTypeEnv = (process.env.DB_TYPE || '').trim().toLowerCase();
const mysqlHost = process.env.MYSQL_HOST || process.env.DB_HOST;
const mysqlUser = process.env.MYSQL_USER || process.env.DB_USER;
const mysqlDatabase = process.env.MYSQL_DATABASE || process.env.DB_NAME;

if (
  dbTypeEnv === 'mysql' ||
  dbTypeEnv === 'mariadb' ||
  process.env.MYSQL_URL ||
  (mysqlHost && mysqlDatabase && mysqlUser && !process.env.DATABASE_URL && dbTypeEnv !== 'postgres')
) {
  if (process.env.MYSQL_URL) {
    mysqlPool = mysql.createPool(process.env.MYSQL_URL);
  } else {
    mysqlPool = mysql.createPool({
      host: mysqlHost || '127.0.0.1',
      port: parseInt(process.env.MYSQL_PORT || process.env.DB_PORT || '3306', 10),
      user: mysqlUser || 'root',
      password: process.env.MYSQL_PASSWORD ?? process.env.DB_PASSWORD ?? '',
      database: mysqlDatabase || 'eftah_lottery_db',
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: 'utf8mb4'
    });
  }
} else if (process.env.DATABASE_URL) {
  pgPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
  });
} else if (dbTypeEnv === 'postgres' && (process.env.DB_HOST || process.env.DB_NAME)) {
  pgPool = new Pool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'eftah_lottery_db'
  });
}

// ─── Seed Data Definitions ───────────────────────────────────────────────────
function getSeedLotteriesTemplate(now, adminId = 1, demoUserId = 2) {
  return {
    lotteries: [
      {
        id: 1,
        created_by: adminId,
        title: 'ኤፍታህ 10,000,000 Birr Mega Draw',
        description: 'Flagship national lottery featuring a 10,000,000 Birr cash jackpot, luxury Addis Ababa villa home, and a brand new car.',
        category: 'cash_jackpot',
        ticket_price: 100,
        total_tickets: 200,
        draw_date: new Date(now + 7 * 86400000).toISOString(),
        rewards: [
          { rank: 1, tier: '1st Prize', title: 'Grand Cash Jackpot', reward_value: '10,000,000 Birr' },
          { rank: 2, tier: '2nd Prize', title: 'Modern Luxury Home', reward_value: 'Addis Villa Home' },
          { rank: 3, tier: '3rd Prize', title: 'Brand New 2026 SUV Car', reward_value: 'Luxury Car' }
        ],
        winners: [],
        status: 'open',
        drawn_at: null,
        image_url: 'https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?w=1000&auto=format&fit=crop&q=80',
        media_urls: ['https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?w=1000&auto=format&fit=crop&q=80'],
        created_at: new Date(now - 6 * 3600000).toISOString()
      },
      {
        id: 2,
        created_by: adminId,
        title: 'ኤፍታህ Modern Dream Home Draw',
        description: 'Win a fully finished modern residential home plus furnishing cash rewards. Choose your lucky numbers before the draw closes.',
        category: 'real_estate',
        ticket_price: 200,
        total_tickets: 250,
        draw_date: new Date(now + 10 * 86400000).toISOString(),
        rewards: [
          { rank: 1, tier: '1st Prize', title: 'Modern Family Villa Home', reward_value: 'Luxury Home' },
          { rank: 2, tier: '2nd Prize', title: 'Home Furnishing Cash Prize', reward_value: '1,000,000 Birr' },
          { rank: 3, tier: '3rd Prize', title: 'Cash Bonus Award', reward_value: '250,000 Birr' }
        ],
        winners: [],
        status: 'open',
        drawn_at: null,
        image_url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1000&auto=format&fit=crop&q=80',
        media_urls: ['https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1000&auto=format&fit=crop&q=80'],
        created_at: new Date(now - 1 * 86400000).toISOString()
      },
      {
        id: 3,
        created_by: adminId,
        title: 'ኤፍታህ Brand New Car Draw',
        description: 'Official automotive lottery draw with brand new vehicles and cash prizes. Instant Telebirr & CBE ticket verification.',
        category: 'vehicles',
        ticket_price: 150,
        total_tickets: 150,
        draw_date: new Date(now + 4 * 86400000).toISOString(),
        rewards: [
          { rank: 1, tier: '1st Prize', title: 'Brand New 2026 Electric SUV', reward_value: 'Luxury Car' },
          { rank: 2, tier: '2nd Prize', title: 'Brand New Compact Sedan', reward_value: 'City Car' },
          { rank: 3, tier: '3rd Prize', title: 'Cash & Fuel Bonus', reward_value: '200,000 Birr' }
        ],
        winners: [],
        status: 'open',
        drawn_at: null,
        image_url: 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=1000&auto=format&fit=crop&q=80',
        media_urls: ['https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=1000&auto=format&fit=crop&q=80'],
        created_at: new Date(now - 2 * 86400000).toISOString()
      },
      {
        id: 4,
        created_by: adminId,
        title: 'ኤፍታህ Heritage Car & Cash Series',
        description: 'Completed lottery draw showcasing transparent winning ticket publication and multi-tier prize distribution.',
        category: 'vehicles',
        ticket_price: 50,
        total_tickets: 60,
        draw_date: new Date(now - 1 * 86400000).toISOString(),
        rewards: [
          { rank: 1, tier: '1st Prize', title: 'Executive Family Sedan Car', reward_value: 'Family Car' },
          { rank: 2, tier: '2nd Prize', title: 'Cash Bonus Award', reward_value: '500,000 Birr' }
        ],
        winners: [
          { rank: 1, tier: '1st Prize', title: 'Executive Family Sedan Car', reward_value: 'Family Car', ticket_id: 2, ticket_number: 14, user_id: demoUserId, username: 'abebe_k' }
        ],
        status: 'completed',
        drawn_at: new Date(now - 23 * 3600000).toISOString(),
        image_url: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1000&auto=format&fit=crop&q=80',
        media_urls: ['https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1000&auto=format&fit=crop&q=80'],
        created_at: new Date(now - 5 * 86400000).toISOString()
      }
    ]
  };
}

// ─── JSON File Store (Zero-config persistent local mode) ─────────────────────
function createInitialStore() {
  const now = Date.now();
  const adminHash = bcrypt.hashSync(process.env.ADMIN_DEFAULT_PASSWORD || 'admin', 10);
  const userHash = bcrypt.hashSync('123456', 10);
  const { lotteries } = getSeedLotteriesTemplate(now, 1, 2);

  return {
    users: [
      {
        id: 1,
        username: 'eftah_admin',
        email: 'admin@eftahlottery.com',
        password: adminHash,
        phone_number: '+251964242412',
        role: 'admin',
        status: 'active',
        created_at: new Date(now - 30 * 86400000).toISOString()
      },
      {
        id: 2,
        username: 'abebe_k',
        email: 'abebe@example.com',
        password: userHash,
        phone_number: '+251911223344',
        role: 'user',
        status: 'active',
        created_at: new Date(now - 10 * 86400000).toISOString()
      },
      {
        id: 3,
        username: 'sara_t',
        email: 'sara@example.com',
        password: userHash,
        phone_number: '+251922334455',
        role: 'user',
        status: 'active',
        created_at: new Date(now - 7 * 86400000).toISOString()
      }
    ],
    lotteries,
    ticketOrders: [
      {
        id: 1,
        lottery_id: 1,
        user_id: 2,
        ticket_numbers: [7, 19],
        ticket_count: 2,
        total_amount: 200,
        payment_method: 'telebirr',
        reference_number: 'TRX8844221100',
        proof_image: null,
        status: 'approved',
        admin_note: 'Verified Telebirr SMS transfer',
        reviewed_at: new Date(now - 12 * 3600000).toISOString(),
        created_at: new Date(now - 14 * 3600000).toISOString()
      },
      {
        id: 2,
        lottery_id: 2,
        user_id: 3,
        ticket_numbers: [25],
        ticket_count: 1,
        total_amount: 200,
        payment_method: 'cbe',
        reference_number: 'CBE9911002233',
        proof_image: null,
        status: 'pending',
        admin_note: null,
        reviewed_at: null,
        created_at: new Date(now - 2 * 3600000).toISOString()
      },
      {
        id: 3,
        lottery_id: 4,
        user_id: 2,
        ticket_numbers: [5, 14],
        ticket_count: 2,
        total_amount: 100,
        payment_method: 'telebirr',
        reference_number: 'TRX7733110099',
        proof_image: null,
        status: 'approved',
        admin_note: 'Verified and settled',
        reviewed_at: new Date(now - 48 * 3600000).toISOString(),
        created_at: new Date(now - 49 * 3600000).toISOString()
      },
      {
        id: 4,
        lottery_id: 4,
        user_id: 3,
        ticket_numbers: [21, 35],
        ticket_count: 2,
        total_amount: 100,
        payment_method: 'cbe',
        reference_number: 'CBE5511993322',
        proof_image: null,
        status: 'approved',
        admin_note: 'Verified',
        reviewed_at: new Date(now - 45 * 3600000).toISOString(),
        created_at: new Date(now - 46 * 3600000).toISOString()
      }
    ],
    lotteryTickets: [
      { id: 1, lottery_id: 4, order_id: 3, user_id: 2, ticket_number: 5, status: 'confirmed', created_at: new Date(now - 49 * 3600000).toISOString() },
      { id: 2, lottery_id: 4, order_id: 3, user_id: 2, ticket_number: 14, status: 'confirmed', created_at: new Date(now - 49 * 3600000).toISOString() },
      { id: 3, lottery_id: 4, order_id: 4, user_id: 3, ticket_number: 21, status: 'confirmed', created_at: new Date(now - 46 * 3600000).toISOString() },
      { id: 4, lottery_id: 4, order_id: 4, user_id: 3, ticket_number: 35, status: 'confirmed', created_at: new Date(now - 46 * 3600000).toISOString() },
      { id: 5, lottery_id: 1, order_id: 1, user_id: 2, ticket_number: 7, status: 'confirmed', created_at: new Date(now - 14 * 3600000).toISOString() },
      { id: 6, lottery_id: 1, order_id: 1, user_id: 2, ticket_number: 19, status: 'confirmed', created_at: new Date(now - 14 * 3600000).toISOString() },
      { id: 7, lottery_id: 2, order_id: 2, user_id: 3, ticket_number: 25, status: 'pending_payment', created_at: new Date(now - 2 * 3600000).toISOString() }
    ],
    appSettings: {
      cbe_account: '1000324769769',
      cbe_holder: 'ኪሮስ ሀይለስላሴ',
      telebirr_number: '0964242412',
      telebirr_holder: 'ኪሮስ ሀይለስላሴ'
    },
    activityLogs: [
      { id: 1, user_id: 1, username: 'eftah_admin', type: 'system_initialized', details: 'Eftah Lottery platform initialized', created_at: new Date(now - 2 * 86400000).toISOString() }
    ],
    counters: {
      users: 4,
      lotteries: 5,
      ticketOrders: 5,
      lotteryTickets: 8,
      activityLogs: 2
    }
  };
}

let store = null;

function ensureStoreLoaded() {
  if (store) return store;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(STORE_FILE)) {
      store = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
    } else {
      store = createInitialStore();
      saveStore();
    }
  } catch (err) {
    console.warn('Warning loading store.json, using fresh memory store:', err.message);
    store = createInitialStore();
  }
  return store;
}

function saveStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed saving store.json:', err.message);
  }
}

function safeJsonParse(val, fallback = []) {
  if (Array.isArray(val)) return val;
  if (!val || typeof val !== 'string') return fallback;
  try { return JSON.parse(val); } catch { return fallback; }
}

function stripPassword(user) {
  if (!user) return null;
  const { password, ...rest } = user;
  return rest;
}

// ─── Initialization ──────────────────────────────────────────────────────────
const pgSchemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
const mysqlSchemaSql = fs.readFileSync(path.join(__dirname, 'schema.mysql.sql'), 'utf8');

async function seedRelationalData(execFn, isMysql) {
  const settingsRows = await execFn('SELECT COUNT(*) AS cnt FROM app_settings');
  const settingsCount = parseInt(settingsRows[0]?.cnt || '0', 10);
  if (settingsCount === 0) {
    await execFn(
      `INSERT INTO app_settings (cbe_account, cbe_holder, telebirr_number, telebirr_holder)
       VALUES (?, ?, ?, ?)`,
      ['1000324769769', 'ኪሮስ ሀይለስላሴ', '0964242412', 'ኪሮስ ሀይለስላሴ']
    );
  }

  let adminId = null;
  const adminRows = await execFn("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  if (adminRows.length === 0) {
    const adminHash = await bcrypt.hash(process.env.ADMIN_DEFAULT_PASSWORD || 'admin', 10);
    await execFn(
      `INSERT INTO users (username, email, password, phone_number, role, status)
       VALUES (?, ?, ?, ?, 'admin', 'active')`,
      ['eftah_admin', 'admin@eftahlottery.com', adminHash, '+251964242412']
    );
    const insertedAdmin = await execFn("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    adminId = insertedAdmin[0]?.id || 1;
  } else {
    adminId = adminRows[0].id;
  }

  if (process.env.SEED_SAMPLE_DATA !== 'false') {
    const lotCountRows = await execFn('SELECT COUNT(*) AS cnt FROM lotteries');
    const lotCount = parseInt(lotCountRows[0]?.cnt || '0', 10);
    if (lotCount === 0) {
      let demoUserId = adminId;
      const demoRows = await execFn("SELECT id FROM users WHERE username = 'abebe_k' LIMIT 1");
      if (demoRows.length === 0) {
        const userHash = await bcrypt.hash('123456', 10);
        await execFn(
          `INSERT INTO users (username, email, password, phone_number, role, status)
           VALUES (?, ?, ?, ?, 'user', 'active')`,
          ['abebe_k', 'abebe@example.com', userHash, '+251911223344']
        );
        const insertedDemo = await execFn("SELECT id FROM users WHERE username = 'abebe_k' LIMIT 1");
        demoUserId = insertedDemo[0]?.id || adminId;
      } else {
        demoUserId = demoRows[0].id;
      }

      const { lotteries } = getSeedLotteriesTemplate(Date.now(), adminId, demoUserId);
      for (const l of lotteries) {
        await execFn(
          `INSERT INTO lotteries (created_by, title, description, category, ticket_price, total_tickets, draw_date, rewards, winners, status, drawn_at, image_url, media_urls)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            adminId,
            l.title,
            l.description,
            l.category,
            l.ticket_price,
            l.total_tickets,
            isMysql ? new Date(l.draw_date) : new Date(l.draw_date),
            JSON.stringify(l.rewards),
            JSON.stringify(l.winners),
            l.status,
            l.drawn_at ? new Date(l.drawn_at) : null,
            l.image_url,
            JSON.stringify(l.media_urls)
          ]
        );
      }
    }
  }
}

async function init() {
  if (mysqlPool) {
    try {
      const conn = await mysqlPool.getConnection();
      try {
        const statements = mysqlSchemaSql
          .split(';')
          .map(s => s.replace(/^\s*--.*$/gm, '').trim())
          .filter(Boolean);
        for (const stmt of statements) {
          await conn.query(stmt);
        }
        await seedRelationalData(async (sql, params = []) => {
          const [rows] = await conn.query(sql, params);
          return rows;
        }, true);
        dbMode = 'mysql';
        console.log('Connected to MySQL/MariaDB and initialized Eftah Lottery schema.');
        return;
      } finally {
        conn.release();
      }
    } catch (err) {
      console.warn('MySQL unavailable, checking fallback:', err.message);
      mysqlPool = null;
    }
  }

  if (pgPool) {
    try {
      const client = await pgPool.connect();
      try {
        await client.query(pgSchemaSql);
        await seedRelationalData(async (sql, params = []) => {
          let i = 0;
          const pgSql = sql.replace(/\?/g, () => `$${++i}`);
          const res = await client.query(pgSql, params);
          return res.rows;
        }, false);
        dbMode = 'postgres';
        console.log('Connected to PostgreSQL and initialized Eftah Lottery schema.');
        return;
      } finally {
        client.release();
      }
    } catch (err) {
      console.warn('PostgreSQL unavailable, using persistent JSON file store:', err.message);
      pgPool = null;
    }
  }

  dbMode = 'json';
  ensureStoreLoaded();
  console.log('Initialized persistent JSON store for Eftah Lottery.');
}

const initPromise = init();

function getDbInfo() {
  return { mode: dbMode };
}

// ─── Users ───────────────────────────────────────────────────────────────────
async function getUsers() {
  await initPromise;
  if (dbMode === 'mysql') {
    const [rows] = await mysqlPool.query(
      'SELECT id, username, email, phone_number, role, status, created_at FROM users ORDER BY created_at DESC'
    );
    return rows;
  }
  if (dbMode === 'postgres') {
    const { rows } = await pgPool.query(
      'SELECT id, username, email, phone_number, role, status, created_at FROM users ORDER BY created_at DESC'
    );
    return rows;
  }
  const s = ensureStoreLoaded();
  return s.users.map(stripPassword).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

async function findUserById(id) {
  await initPromise;
  const uid = parseInt(id, 10);
  if (isNaN(uid)) return null;
  if (dbMode === 'mysql') {
    const [rows] = await mysqlPool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [uid]);
    return rows[0] || null;
  }
  if (dbMode === 'postgres') {
    const { rows } = await pgPool.query('SELECT * FROM users WHERE id = $1', [uid]);
    return rows[0] || null;
  }
  return ensureStoreLoaded().users.find(u => u.id === uid) || null;
}

async function findUserByIdentifier(identifier) {
  await initPromise;
  const clean = (identifier || '').toString().trim().toLowerCase();
  if (dbMode === 'mysql') {
    const [rows] = await mysqlPool.query(
      'SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1',
      [clean, clean]
    );
    return rows[0] || null;
  }
  if (dbMode === 'postgres') {
    const { rows } = await pgPool.query(
      'SELECT * FROM users WHERE LOWER(email) = $1 OR LOWER(username) = $1 LIMIT 1',
      [clean]
    );
    return rows[0] || null;
  }
  return ensureStoreLoaded().users.find(
    u => u.email?.toLowerCase() === clean || u.username?.toLowerCase() === clean
  ) || null;
}

async function findExistingUser(email, username, phone) {
  await initPromise;
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanUsername = (username || '').trim().toLowerCase();
  const cleanPhone = (phone || '').trim();
  if (dbMode === 'mysql') {
    const [rows] = await mysqlPool.query(
      `SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ? OR (? != '' AND phone_number = ?) LIMIT 1`,
      [cleanEmail, cleanUsername, cleanPhone, cleanPhone]
    );
    return rows[0] || null;
  }
  if (dbMode === 'postgres') {
    const { rows } = await pgPool.query(
      `SELECT * FROM users WHERE LOWER(email) = $1 OR LOWER(username) = $2 OR ($3 != '' AND phone_number = $3) LIMIT 1`,
      [cleanEmail, cleanUsername, cleanPhone]
    );
    return rows[0] || null;
  }
  return ensureStoreLoaded().users.find(
    u => u.email?.toLowerCase() === cleanEmail ||
         u.username?.toLowerCase() === cleanUsername ||
         (cleanPhone && u.phone_number === cleanPhone)
  ) || null;
}

async function createUser({ username, email, passwordHash, phone_number }) {
  await initPromise;
  if (dbMode === 'mysql') {
    const [res] = await mysqlPool.query(
      `INSERT INTO users (username, email, password, phone_number, role, status)
       VALUES (?, ?, ?, ?, 'user', 'active')`,
      [username.trim(), email.trim().toLowerCase(), passwordHash, phone_number || '']
    );
    const created = await findUserById(res.insertId);
    return stripPassword(created);
  }
  if (dbMode === 'postgres') {
    const { rows } = await pgPool.query(
      `INSERT INTO users (username, email, password, phone_number, role, status)
       VALUES ($1, $2, $3, $4, 'user', 'active')
       RETURNING id, username, email, phone_number, role, status, created_at`,
      [username.trim(), email.trim().toLowerCase(), passwordHash, phone_number || '']
    );
    return rows[0];
  }
  const s = ensureStoreLoaded();
  const newUser = {
    id: s.counters.users++,
    username: username.trim(),
    email: email.trim().toLowerCase(),
    password: passwordHash,
    phone_number: phone_number || '',
    role: 'user',
    status: 'active',
    created_at: new Date().toISOString()
  };
  s.users.push(newUser);
  saveStore();
  return stripPassword(newUser);
}

async function updateUserRole(userId, role) {
  await initPromise;
  const uid = parseInt(userId, 10);
  if (dbMode === 'mysql') {
    await mysqlPool.query('UPDATE users SET role = ? WHERE id = ?', [role, uid]);
    return stripPassword(await findUserById(uid));
  }
  if (dbMode === 'postgres') {
    await pgPool.query('UPDATE users SET role = $1 WHERE id = $2', [role, uid]);
    return stripPassword(await findUserById(uid));
  }
  const s = ensureStoreLoaded();
  const u = s.users.find(x => x.id === uid);
  if (u) { u.role = role; saveStore(); }
  return stripPassword(u);
}

async function updateUserStatus(userId, status) {
  await initPromise;
  const uid = parseInt(userId, 10);
  if (dbMode === 'mysql') {
    await mysqlPool.query('UPDATE users SET status = ? WHERE id = ?', [status, uid]);
    return stripPassword(await findUserById(uid));
  }
  if (dbMode === 'postgres') {
    await pgPool.query('UPDATE users SET status = $1 WHERE id = $2', [status, uid]);
    return stripPassword(await findUserById(uid));
  }
  const s = ensureStoreLoaded();
  const u = s.users.find(x => x.id === uid);
  if (u) { u.status = status; saveStore(); }
  return stripPassword(u);
}

async function updateAdminCreds(userId, { username, email, passwordHash }) {
  await initPromise;
  const uid = parseInt(userId, 10);
  if (dbMode === 'mysql') {
    if (passwordHash) await mysqlPool.query('UPDATE users SET password = ? WHERE id = ?', [passwordHash, uid]);
    if (email) await mysqlPool.query('UPDATE users SET email = ? WHERE id = ?', [email.trim().toLowerCase(), uid]);
    if (username) await mysqlPool.query('UPDATE users SET username = ? WHERE id = ?', [username.trim(), uid]);
    return stripPassword(await findUserById(uid));
  }
  if (dbMode === 'postgres') {
    if (passwordHash) await pgPool.query('UPDATE users SET password = $1 WHERE id = $2', [passwordHash, uid]);
    if (email) await pgPool.query('UPDATE users SET email = $1 WHERE id = $2', [email.trim().toLowerCase(), uid]);
    if (username) await pgPool.query('UPDATE users SET username = $1 WHERE id = $2', [username.trim(), uid]);
    return stripPassword(await findUserById(uid));
  }
  const s = ensureStoreLoaded();
  const u = s.users.find(x => x.id === uid);
  if (u) {
    if (passwordHash) u.password = passwordHash;
    if (email) u.email = email.trim().toLowerCase();
    if (username) u.username = username.trim();
    saveStore();
  }
  return stripPassword(u);
}

// ─── Lotteries ───────────────────────────────────────────────────────────────
function formatLottery(row, allTickets = []) {
  const lt = allTickets.filter(t => t.lottery_id === row.id);
  const confirmedCount = lt.filter(t => t.status === 'confirmed').length;
  const pendingCount = lt.filter(t => t.status === 'pending_payment').length;
  const totalTickets = parseInt(row.total_tickets || 0, 10);

  return {
    ...row,
    ticket_price: parseFloat(row.ticket_price || 0),
    total_tickets: totalTickets,
    rewards: safeJsonParse(row.rewards, []),
    winners: safeJsonParse(row.winners, []),
    media_urls: safeJsonParse(row.media_urls, []),
    confirmed_count: confirmedCount,
    pending_count: pendingCount,
    reserved_count: confirmedCount + pendingCount,
    available_count: Math.max(0, totalTickets - confirmedCount - pendingCount),
    revenue: confirmedCount * parseFloat(row.ticket_price || 0)
  };
}

async function getLotteries(includeCancelled = false) {
  await initPromise;
  if (dbMode === 'mysql') {
    const whereClause = includeCancelled ? '' : "WHERE status != 'cancelled'";
    const [lotRows] = await mysqlPool.query(`SELECT * FROM lotteries ${whereClause} ORDER BY created_at DESC`);
    const [tixRows] = await mysqlPool.query('SELECT lottery_id, status FROM lottery_tickets');
    return lotRows.map(r => formatLottery(r, tixRows));
  }
  if (dbMode === 'postgres') {
    const whereClause = includeCancelled ? '' : "WHERE status != 'cancelled'";
    const { rows: lotRows } = await pgPool.query(`SELECT * FROM lotteries ${whereClause} ORDER BY created_at DESC`);
    const { rows: tixRows } = await pgPool.query('SELECT lottery_id, status FROM lottery_tickets');
    return lotRows.map(r => formatLottery(r, tixRows));
  }
  const s = ensureStoreLoaded();
  return s.lotteries
    .filter(l => includeCancelled || l.status !== 'cancelled')
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .map(l => formatLottery(l, s.lotteryTickets));
}

async function getLotteryById(id) {
  await initPromise;
  const lid = parseInt(id, 10);
  if (isNaN(lid)) return null;
  if (dbMode === 'mysql') {
    const [lotRows] = await mysqlPool.query('SELECT * FROM lotteries WHERE id = ? LIMIT 1', [lid]);
    if (!lotRows.length) return null;
    const [tixRows] = await mysqlPool.query(
      'SELECT id, lottery_id, ticket_number, status, user_id FROM lottery_tickets WHERE lottery_id = ?',
      [lid]
    );
    const formatted = formatLottery(lotRows[0], tixRows);
    formatted.taken_numbers = tixRows.map(t => ({ number: t.ticket_number, status: t.status }));
    return formatted;
  }
  if (dbMode === 'postgres') {
    const { rows: lotRows } = await pgPool.query('SELECT * FROM lotteries WHERE id = $1', [lid]);
    if (!lotRows.length) return null;
    const { rows: tixRows } = await pgPool.query(
      'SELECT id, lottery_id, ticket_number, status, user_id FROM lottery_tickets WHERE lottery_id = $1',
      [lid]
    );
    const formatted = formatLottery(lotRows[0], tixRows);
    formatted.taken_numbers = tixRows.map(t => ({ number: t.ticket_number, status: t.status }));
    return formatted;
  }
  const s = ensureStoreLoaded();
  const lottery = s.lotteries.find(l => l.id === lid);
  if (!lottery) return null;
  const tixRows = s.lotteryTickets.filter(t => t.lottery_id === lid);
  const formatted = formatLottery(lottery, tixRows);
  formatted.taken_numbers = tixRows.map(t => ({ number: t.ticket_number, status: t.status }));
  return formatted;
}

async function createLottery({ created_by, title, description, category, ticket_price, total_tickets, draw_date, rewards, image_url, media_urls }) {
  await initPromise;
  const cleanRewards = Array.isArray(rewards) ? rewards : [];
  const cleanMedia = Array.isArray(media_urls) ? media_urls : [];
  const categoryCovers = {
    real_estate: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1000&auto=format&fit=crop&q=80',
    vehicles: 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=1000&auto=format&fit=crop&q=80',
    cash_jackpot: 'https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?w=1000&auto=format&fit=crop&q=80',
    electronics: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=1000&auto=format&fit=crop&q=80',
    gold_luxury: 'https://images.unsplash.com/photo-1610375461246-83df859d849d?w=1000&auto=format&fit=crop&q=80'
  };
  const cover = image_url || cleanMedia[0] || categoryCovers[category] || categoryCovers.cash_jackpot;

  if (dbMode === 'mysql') {
    const [res] = await mysqlPool.query(
      `INSERT INTO lotteries (created_by, title, description, category, ticket_price, total_tickets, draw_date, rewards, winners, status, image_url, media_urls)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', 'open', ?, ?)`,
      [
        created_by,
        title.trim(),
        description.trim(),
        category || 'cash_jackpot',
        parseFloat(ticket_price),
        parseInt(total_tickets, 10),
        new Date(draw_date),
        JSON.stringify(cleanRewards),
        cover,
        JSON.stringify(cleanMedia)
      ]
    );
    return getLotteryById(res.insertId);
  }

  if (dbMode === 'postgres') {
    const { rows } = await pgPool.query(
      `INSERT INTO lotteries (created_by, title, description, category, ticket_price, total_tickets, draw_date, rewards, winners, status, image_url, media_urls)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, '[]', 'open', $9, $10) RETURNING *`,
      [
        created_by,
        title.trim(),
        description.trim(),
        category || 'cash_jackpot',
        parseFloat(ticket_price),
        parseInt(total_tickets, 10),
        new Date(draw_date),
        JSON.stringify(cleanRewards),
        cover,
        JSON.stringify(cleanMedia)
      ]
    );
    return formatLottery(rows[0], []);
  }

  const s = ensureStoreLoaded();
  const newLot = {
    id: s.counters.lotteries++,
    created_by,
    title: title.trim(),
    description: description.trim(),
    category: category || 'cash_jackpot',
    ticket_price: parseFloat(ticket_price),
    total_tickets: parseInt(total_tickets, 10),
    draw_date: new Date(draw_date).toISOString(),
    rewards: cleanRewards,
    winners: [],
    status: 'open',
    drawn_at: null,
    image_url: cover,
    media_urls: cleanMedia,
    created_at: new Date().toISOString()
  };
  s.lotteries.unshift(newLot);
  saveStore();
  return formatLottery(newLot, []);
}

async function updateLottery(id, updates) {
  await initPromise;
  const lid = parseInt(id, 10);
  if (dbMode === 'mysql' || dbMode === 'postgres') {
    const existing = await getLotteryById(lid);
    if (!existing) return null;
    const vals = [
      updates.title ?? existing.title,
      updates.description ?? existing.description,
      updates.draw_date ? new Date(updates.draw_date) : new Date(existing.draw_date),
      updates.rewards ? JSON.stringify(updates.rewards) : JSON.stringify(existing.rewards),
      updates.ticket_price !== undefined ? parseFloat(updates.ticket_price) : existing.ticket_price,
      lid
    ];
    if (dbMode === 'mysql') {
      await mysqlPool.query(
        'UPDATE lotteries SET title = ?, description = ?, draw_date = ?, rewards = ?, ticket_price = ? WHERE id = ?',
        vals
      );
    } else {
      await pgPool.query(
        'UPDATE lotteries SET title = $1, description = $2, draw_date = $3, rewards = $4, ticket_price = $5 WHERE id = $6',
        vals
      );
    }
    return getLotteryById(lid);
  }
  const s = ensureStoreLoaded();
  const l = s.lotteries.find(x => x.id === lid);
  if (!l) return null;
  if (updates.title !== undefined) l.title = updates.title;
  if (updates.description !== undefined) l.description = updates.description;
  if (updates.draw_date !== undefined) l.draw_date = new Date(updates.draw_date).toISOString();
  if (updates.rewards !== undefined) l.rewards = updates.rewards;
  if (updates.ticket_price !== undefined) l.ticket_price = parseFloat(updates.ticket_price);
  saveStore();
  return getLotteryById(lid);
}

async function completeLotteryDraw(lotteryId, winners) {
  await initPromise;
  const lid = parseInt(lotteryId, 10);
  const drawnAt = new Date();
  if (dbMode === 'mysql') {
    await mysqlPool.query(
      "UPDATE lotteries SET status = 'completed', winners = ?, drawn_at = ? WHERE id = ?",
      [JSON.stringify(winners), drawnAt, lid]
    );
    return getLotteryById(lid);
  }
  if (dbMode === 'postgres') {
    await pgPool.query(
      "UPDATE lotteries SET status = 'completed', winners = $1, drawn_at = $2 WHERE id = $3",
      [JSON.stringify(winners), drawnAt, lid]
    );
    return getLotteryById(lid);
  }
  const s = ensureStoreLoaded();
  const l = s.lotteries.find(x => x.id === lid);
  if (l) {
    l.status = 'completed';
    l.winners = winners;
    l.drawn_at = drawnAt.toISOString();
    saveStore();
  }
  return getLotteryById(lid);
}

async function cancelLottery(lotteryId) {
  await initPromise;
  const lid = parseInt(lotteryId, 10);
  if (dbMode === 'mysql') {
    await mysqlPool.query("UPDATE lotteries SET status = 'cancelled' WHERE id = ?", [lid]);
    await mysqlPool.query("UPDATE lottery_tickets SET status = 'cancelled' WHERE lottery_id = ?", [lid]);
    await mysqlPool.query("UPDATE ticket_orders SET status = 'cancelled', admin_note = 'Lottery cancelled by admin' WHERE lottery_id = ? AND status IN ('pending', 'approved')", [lid]);
    return true;
  }
  if (dbMode === 'postgres') {
    await pgPool.query("UPDATE lotteries SET status = 'cancelled' WHERE id = $1", [lid]);
    await pgPool.query("UPDATE lottery_tickets SET status = 'cancelled' WHERE lottery_id = $1", [lid]);
    await pgPool.query("UPDATE ticket_orders SET status = 'cancelled', admin_note = 'Lottery cancelled by admin' WHERE lottery_id = $1 AND status IN ('pending', 'approved')", [lid]);
    return true;
  }
  const s = ensureStoreLoaded();
  const l = s.lotteries.find(x => x.id === lid);
  if (l) l.status = 'cancelled';
  s.lotteryTickets.forEach(t => { if (t.lottery_id === lid) t.status = 'cancelled'; });
  s.ticketOrders.forEach(o => {
    if (o.lottery_id === lid && (o.status === 'pending' || o.status === 'approved')) {
      o.status = 'cancelled';
      o.admin_note = 'Lottery cancelled by admin';
    }
  });
  saveStore();
  return true;
}

// ─── Orders & Ticket Purchases ───────────────────────────────────────────────
async function createTicketOrderWithTickets({ lotteryId, userId, ticketNumbers, paymentMethod, referenceNumber, proofImage }) {
  await initPromise;
  const lid = parseInt(lotteryId, 10);
  const uid = parseInt(userId, 10);
  const uniqueNums = [...new Set(ticketNumbers.map(n => parseInt(n, 10)))].sort((a, b) => a - b);

  if (dbMode === 'mysql') {
    const conn = await mysqlPool.getConnection();
    try {
      await conn.beginTransaction();
      const [lotRows] = await conn.query('SELECT * FROM lotteries WHERE id = ? FOR UPDATE', [lid]);
      if (!lotRows.length) throw new Error('Lottery not found.');
      const lottery = lotRows[0];
      if (lottery.status !== 'open') throw new Error('This lottery is no longer open for ticket sales.');
      if (new Date(lottery.draw_date) <= new Date()) throw new Error('Ticket sales closed because draw time has arrived.');

      for (const n of uniqueNums) {
        if (isNaN(n) || n < 1 || n > lottery.total_tickets) {
          throw new Error(`Invalid ticket number #${n}. Must be between 1 and ${lottery.total_tickets}.`);
        }
      }

      const placeholders = uniqueNums.map(() => '?').join(',');
      const [takenRows] = await conn.query(
        `SELECT ticket_number FROM lottery_tickets WHERE lottery_id = ? AND ticket_number IN (${placeholders}) FOR UPDATE`,
        [lid, ...uniqueNums]
      );
      if (takenRows.length > 0) {
        const conflictList = takenRows.map(r => `#${r.ticket_number}`).join(', ');
        throw new Error(`Ticket number(s) ${conflictList} were just reserved or sold. Please pick different numbers.`);
      }

      const totalAmount = parseFloat((uniqueNums.length * parseFloat(lottery.ticket_price)).toFixed(2));
      const [orderRes] = await conn.query(
        `INSERT INTO ticket_orders (lottery_id, user_id, ticket_numbers, ticket_count, total_amount, payment_method, reference_number, proof_image, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
        [lid, uid, JSON.stringify(uniqueNums), uniqueNums.length, totalAmount, paymentMethod, referenceNumber.trim(), proofImage || null]
      );
      const orderId = orderRes.insertId;

      for (const num of uniqueNums) {
        await conn.query(
          `INSERT INTO lottery_tickets (lottery_id, order_id, user_id, ticket_number, status)
           VALUES (?, ?, ?, ?, 'pending_payment')`,
          [lid, orderId, uid, num]
        );
      }

      const [orderRows] = await conn.query('SELECT * FROM ticket_orders WHERE id = ? LIMIT 1', [orderId]);
      await conn.commit();
      const order = orderRows[0];
      return {
        ...order,
        total_amount: parseFloat(order.total_amount),
        ticket_numbers: safeJsonParse(order.ticket_numbers, uniqueNums)
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  if (dbMode === 'postgres') {
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      const { rows: lotRows } = await client.query('SELECT * FROM lotteries WHERE id = $1 FOR UPDATE', [lid]);
      if (!lotRows.length) throw new Error('Lottery not found.');
      const lottery = lotRows[0];
      if (lottery.status !== 'open') throw new Error('This lottery is no longer open for ticket sales.');
      if (new Date(lottery.draw_date) <= new Date()) throw new Error('Ticket sales closed because draw time has arrived.');

      for (const n of uniqueNums) {
        if (isNaN(n) || n < 1 || n > lottery.total_tickets) {
          throw new Error(`Invalid ticket number #${n}. Must be between 1 and ${lottery.total_tickets}.`);
        }
      }

      const { rows: takenRows } = await client.query(
        'SELECT ticket_number FROM lottery_tickets WHERE lottery_id = $1 AND ticket_number = ANY($2::int[])',
        [lid, uniqueNums]
      );
      if (takenRows.length > 0) {
        const conflictList = takenRows.map(r => `#${r.ticket_number}`).join(', ');
        throw new Error(`Ticket number(s) ${conflictList} were just reserved or sold. Please pick different numbers.`);
      }

      const totalAmount = parseFloat((uniqueNums.length * parseFloat(lottery.ticket_price)).toFixed(2));
      const { rows: orderRows } = await client.query(
        `INSERT INTO ticket_orders (lottery_id, user_id, ticket_numbers, ticket_count, total_amount, payment_method, reference_number, proof_image, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending') RETURNING *`,
        [lid, uid, JSON.stringify(uniqueNums), uniqueNums.length, totalAmount, paymentMethod, referenceNumber.trim(), proofImage || null]
      );
      const order = orderRows[0];

      for (const num of uniqueNums) {
        await client.query(
          `INSERT INTO lottery_tickets (lottery_id, order_id, user_id, ticket_number, status)
           VALUES ($1, $2, $3, $4, 'pending_payment')`,
          [lid, order.id, uid, num]
        );
      }

      await client.query('COMMIT');
      return {
        ...order,
        total_amount: parseFloat(order.total_amount),
        ticket_numbers: safeJsonParse(order.ticket_numbers, uniqueNums)
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // JSON Store atomic operation
  const s = ensureStoreLoaded();
  const lottery = s.lotteries.find(l => l.id === lid);
  if (!lottery) throw new Error('Lottery not found.');
  if (lottery.status !== 'open') throw new Error('This lottery is no longer open for ticket sales.');
  if (new Date(lottery.draw_date) <= new Date()) throw new Error('Ticket sales closed because draw time has arrived.');

  for (const n of uniqueNums) {
    if (isNaN(n) || n < 1 || n > lottery.total_tickets) {
      throw new Error(`Invalid ticket number #${n}. Must be between 1 and ${lottery.total_tickets}.`);
    }
  }

  const takenSet = new Set(s.lotteryTickets.filter(t => t.lottery_id === lid).map(t => t.ticket_number));
  const conflicts = uniqueNums.filter(n => takenSet.has(n));
  if (conflicts.length > 0) {
    throw new Error(`Ticket number(s) ${conflicts.map(c => '#' + c).join(', ')} were just reserved or sold. Please pick different numbers.`);
  }

  const totalAmount = parseFloat((uniqueNums.length * parseFloat(lottery.ticket_price)).toFixed(2));
  const order = {
    id: s.counters.ticketOrders++,
    lottery_id: lid,
    user_id: uid,
    ticket_numbers: uniqueNums,
    ticket_count: uniqueNums.length,
    total_amount: totalAmount,
    payment_method: paymentMethod,
    reference_number: referenceNumber.trim(),
    proof_image: proofImage || null,
    status: 'pending',
    admin_note: null,
    reviewed_at: null,
    created_at: new Date().toISOString()
  };
  s.ticketOrders.unshift(order);

  for (const num of uniqueNums) {
    s.lotteryTickets.push({
      id: s.counters.lotteryTickets++,
      lottery_id: lid,
      order_id: order.id,
      user_id: uid,
      ticket_number: num,
      status: 'pending_payment',
      created_at: new Date().toISOString()
    });
  }

  saveStore();
  return order;
}

async function getConfirmedTicketsForLottery(lotteryId) {
  await initPromise;
  const lid = parseInt(lotteryId, 10);
  if (dbMode === 'mysql') {
    const [rows] = await mysqlPool.query(
      `SELECT t.id as ticket_id, t.ticket_number, t.user_id, u.username, u.email, u.phone_number
       FROM lottery_tickets t JOIN users u ON t.user_id = u.id
       WHERE t.lottery_id = ? AND t.status = 'confirmed'`,
      [lid]
    );
    return rows;
  }
  if (dbMode === 'postgres') {
    const { rows } = await pgPool.query(
      `SELECT t.id as ticket_id, t.ticket_number, t.user_id, u.username, u.email, u.phone_number
       FROM lottery_tickets t JOIN users u ON t.user_id = u.id
       WHERE t.lottery_id = $1 AND t.status = 'confirmed'`,
      [lid]
    );
    return rows;
  }
  const s = ensureStoreLoaded();
  return s.lotteryTickets
    .filter(t => t.lottery_id === lid && t.status === 'confirmed')
    .map(t => {
      const u = s.users.find(x => x.id === t.user_id);
      return {
        ticket_id: t.id,
        ticket_number: t.ticket_number,
        user_id: t.user_id,
        username: u?.username || 'User',
        email: u?.email || '',
        phone_number: u?.phone_number || ''
      };
    });
}

async function getUserOrdersAndTickets(userId) {
  await initPromise;
  const uid = parseInt(userId, 10);
  if (dbMode === 'mysql' || dbMode === 'postgres') {
    const [orders, lotRows, tixRows] = dbMode === 'mysql'
      ? await Promise.all([
          mysqlPool.query('SELECT * FROM ticket_orders WHERE user_id = ? ORDER BY created_at DESC', [uid]).then(r => r[0]),
          mysqlPool.query('SELECT * FROM lotteries').then(r => r[0]),
          mysqlPool.query('SELECT * FROM lottery_tickets WHERE user_id = ?', [uid]).then(r => r[0])
        ])
      : await Promise.all([
          pgPool.query('SELECT * FROM ticket_orders WHERE user_id = $1 ORDER BY created_at DESC', [uid]).then(r => r.rows),
          pgPool.query('SELECT * FROM lotteries').then(r => r.rows),
          pgPool.query('SELECT * FROM lottery_tickets WHERE user_id = $1', [uid]).then(r => r.rows)
        ]);

    return orders.map(o => {
      const lot = lotRows.find(l => l.id === o.lottery_id);
      const formattedLot = lot ? formatLottery(lot, []) : null;
      const ticketNums = safeJsonParse(o.ticket_numbers, []);
      const orderTickets = tixRows.filter(t => t.order_id === o.id);
      return {
        ...o,
        total_amount: parseFloat(o.total_amount || 0),
        ticket_numbers: ticketNums,
        tickets: orderTickets,
        lottery: formattedLot
      };
    });
  }

  const s = ensureStoreLoaded();
  return s.ticketOrders
    .filter(o => o.user_id === uid)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .map(o => {
      const lot = s.lotteries.find(l => l.id === o.lottery_id);
      const formattedLot = lot ? formatLottery(lot, s.lotteryTickets) : null;
      const orderTickets = s.lotteryTickets.filter(t => t.order_id === o.id);
      return {
        ...o,
        total_amount: parseFloat(o.total_amount || 0),
        ticket_numbers: safeJsonParse(o.ticket_numbers, []),
        tickets: orderTickets,
        lottery: formattedLot
      };
    });
}

async function getAllOrders() {
  await initPromise;
  if (dbMode === 'mysql' || dbMode === 'postgres') {
    const [orders, allUsers, allLotteries] = dbMode === 'mysql'
      ? await Promise.all([
          mysqlPool.query('SELECT * FROM ticket_orders ORDER BY created_at DESC').then(r => r[0]),
          mysqlPool.query('SELECT id, username, email, phone_number FROM users').then(r => r[0]),
          mysqlPool.query('SELECT id, title, draw_date, ticket_price, status FROM lotteries').then(r => r[0])
        ])
      : await Promise.all([
          pgPool.query('SELECT * FROM ticket_orders ORDER BY created_at DESC').then(r => r.rows),
          pgPool.query('SELECT id, username, email, phone_number FROM users').then(r => r.rows),
          pgPool.query('SELECT id, title, draw_date, ticket_price, status FROM lotteries').then(r => r.rows)
        ]);

    return orders.map(o => {
      const u = allUsers.find(x => x.id === o.user_id);
      const l = allLotteries.find(x => x.id === o.lottery_id);
      return {
        ...o,
        total_amount: parseFloat(o.total_amount || 0),
        ticket_numbers: safeJsonParse(o.ticket_numbers, []),
        user: u || null,
        lottery: l ? { ...l, ticket_price: parseFloat(l.ticket_price || 0) } : null
      };
    });
  }

  const s = ensureStoreLoaded();
  return s.ticketOrders
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .map(o => {
      const u = s.users.find(x => x.id === o.user_id);
      const l = s.lotteries.find(x => x.id === o.lottery_id);
      return {
        ...o,
        total_amount: parseFloat(o.total_amount || 0),
        ticket_numbers: safeJsonParse(o.ticket_numbers, []),
        user: u ? { id: u.id, username: u.username, email: u.email, phone_number: u.phone_number } : null,
        lottery: l ? { id: l.id, title: l.title, draw_date: l.draw_date, ticket_price: l.ticket_price, status: l.status } : null
      };
    });
}

async function approveOrder(orderId, adminNote) {
  await initPromise;
  const oid = parseInt(orderId, 10);
  if (dbMode === 'mysql') {
    const [rows] = await mysqlPool.query('SELECT * FROM ticket_orders WHERE id = ? LIMIT 1', [oid]);
    if (!rows.length) throw new Error('Order not found.');
    const order = rows[0];
    if (order.status !== 'pending') throw new Error(`Order is already ${order.status}.`);

    await mysqlPool.query(
      "UPDATE ticket_orders SET status = 'approved', reviewed_at = NOW(), admin_note = ? WHERE id = ?",
      [adminNote || 'Verified and confirmed', oid]
    );
    await mysqlPool.query("UPDATE lottery_tickets SET status = 'confirmed' WHERE order_id = ?", [oid]);
    return { ...order, ticket_numbers: safeJsonParse(order.ticket_numbers, []) };
  }
  if (dbMode === 'postgres') {
    const { rows } = await pgPool.query('SELECT * FROM ticket_orders WHERE id = $1', [oid]);
    if (!rows.length) throw new Error('Order not found.');
    const order = rows[0];
    if (order.status !== 'pending') throw new Error(`Order is already ${order.status}.`);

    await pgPool.query(
      "UPDATE ticket_orders SET status = 'approved', reviewed_at = NOW(), admin_note = $1 WHERE id = $2",
      [adminNote || 'Verified and confirmed', oid]
    );
    await pgPool.query("UPDATE lottery_tickets SET status = 'confirmed' WHERE order_id = $1", [oid]);
    return { ...order, ticket_numbers: safeJsonParse(order.ticket_numbers, []) };
  }

  const s = ensureStoreLoaded();
  const order = s.ticketOrders.find(o => o.id === oid);
  if (!order) throw new Error('Order not found.');
  if (order.status !== 'pending') throw new Error(`Order is already ${order.status}.`);

  order.status = 'approved';
  order.reviewed_at = new Date().toISOString();
  order.admin_note = adminNote || 'Verified and confirmed';

  s.lotteryTickets.forEach(t => {
    if (t.order_id === oid) t.status = 'confirmed';
  });
  saveStore();
  return order;
}

async function rejectOrder(orderId, adminNote) {
  await initPromise;
  const oid = parseInt(orderId, 10);
  if (dbMode === 'mysql') {
    const [rows] = await mysqlPool.query('SELECT * FROM ticket_orders WHERE id = ? LIMIT 1', [oid]);
    if (!rows.length) throw new Error('Order not found.');
    const order = rows[0];
    if (order.status !== 'pending') throw new Error(`Order is already ${order.status}.`);

    await mysqlPool.query(
      "UPDATE ticket_orders SET status = 'rejected', reviewed_at = NOW(), admin_note = ? WHERE id = ?",
      [adminNote || 'Payment reference could not be verified', oid]
    );
    await mysqlPool.query('DELETE FROM lottery_tickets WHERE order_id = ?', [oid]);
    return { ...order, ticket_numbers: safeJsonParse(order.ticket_numbers, []) };
  }
  if (dbMode === 'postgres') {
    const { rows } = await pgPool.query('SELECT * FROM ticket_orders WHERE id = $1', [oid]);
    if (!rows.length) throw new Error('Order not found.');
    const order = rows[0];
    if (order.status !== 'pending') throw new Error(`Order is already ${order.status}.`);

    await pgPool.query(
      "UPDATE ticket_orders SET status = 'rejected', reviewed_at = NOW(), admin_note = $1 WHERE id = $2",
      [adminNote || 'Payment reference could not be verified', oid]
    );
    await pgPool.query('DELETE FROM lottery_tickets WHERE order_id = $1', [oid]);
    return { ...order, ticket_numbers: safeJsonParse(order.ticket_numbers, []) };
  }

  const s = ensureStoreLoaded();
  const order = s.ticketOrders.find(o => o.id === oid);
  if (!order) throw new Error('Order not found.');
  if (order.status !== 'pending') throw new Error(`Order is already ${order.status}.`);

  order.status = 'rejected';
  order.reviewed_at = new Date().toISOString();
  order.admin_note = adminNote || 'Payment reference could not be verified';
  s.lotteryTickets = s.lotteryTickets.filter(t => t.order_id !== oid);
  saveStore();
  return order;
}

// ─── Settings & Logs ─────────────────────────────────────────────────────────
async function getSettings() {
  await initPromise;
  if (dbMode === 'mysql') {
    const [rows] = await mysqlPool.query('SELECT * FROM app_settings LIMIT 1');
    if (rows.length) return rows[0];
  }
  if (dbMode === 'postgres') {
    const { rows } = await pgPool.query('SELECT * FROM app_settings LIMIT 1');
    if (rows.length) return rows[0];
  }
  return ensureStoreLoaded().appSettings;
}

async function updateSettings({ cbe_account, cbe_holder, telebirr_number, telebirr_holder }) {
  await initPromise;
  if (dbMode === 'mysql') {
    await mysqlPool.query(
      'UPDATE app_settings SET cbe_account = ?, cbe_holder = ?, telebirr_number = ?, telebirr_holder = ?',
      [cbe_account, cbe_holder, telebirr_number, telebirr_holder]
    );
    return getSettings();
  }
  if (dbMode === 'postgres') {
    await pgPool.query(
      'UPDATE app_settings SET cbe_account = $1, cbe_holder = $2, telebirr_number = $3, telebirr_holder = $4',
      [cbe_account, cbe_holder, telebirr_number, telebirr_holder]
    );
    return getSettings();
  }
  const s = ensureStoreLoaded();
  s.appSettings = {
    cbe_account: cbe_account || s.appSettings.cbe_account,
    cbe_holder: cbe_holder || s.appSettings.cbe_holder,
    telebirr_number: telebirr_number || s.appSettings.telebirr_number,
    telebirr_holder: telebirr_holder || s.appSettings.telebirr_holder
  };
  saveStore();
  return s.appSettings;
}

async function logActivity(userId, username, type, details) {
  await initPromise;
  if (dbMode === 'mysql') {
    await mysqlPool.query(
      'INSERT INTO activity_logs (user_id, username, type, details) VALUES (?, ?, ?, ?)',
      [userId || null, username || 'System', type, details]
    );
    return;
  }
  if (dbMode === 'postgres') {
    await pgPool.query(
      'INSERT INTO activity_logs (user_id, username, type, details) VALUES ($1, $2, $3, $4)',
      [userId || null, username || 'System', type, details]
    );
    return;
  }
  const s = ensureStoreLoaded();
  s.activityLogs.unshift({
    id: s.counters.activityLogs++,
    user_id: userId || null,
    username: username || 'System',
    type,
    details,
    created_at: new Date().toISOString()
  });
  if (s.activityLogs.length > 200) s.activityLogs.length = 200;
  saveStore();
}

async function getActivityLogs() {
  await initPromise;
  if (dbMode === 'mysql') {
    const [rows] = await mysqlPool.query('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 100');
    return rows;
  }
  if (dbMode === 'postgres') {
    const { rows } = await pgPool.query('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 100');
    return rows;
  }
  return ensureStoreLoaded().activityLogs.slice(0, 100);
}

module.exports = {
  getDbInfo,
  getUsers,
  findUserById,
  findUserByIdentifier,
  findExistingUser,
  createUser,
  updateUserRole,
  updateUserStatus,
  updateAdminCreds,
  getLotteries,
  getLotteryById,
  createLottery,
  updateLottery,
  completeLotteryDraw,
  cancelLottery,
  createTicketOrderWithTickets,
  getConfirmedTicketsForLottery,
  getUserOrdersAndTickets,
  getAllOrders,
  approveOrder,
  rejectOrder,
  getSettings,
  updateSettings,
  logActivity,
  getActivityLogs
};
