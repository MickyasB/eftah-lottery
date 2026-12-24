const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');
const payments = require('./payments');
const telegramBot = require('./telegramBot');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config();

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 5000;

function resolveJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16) {
    return process.env.JWT_SECRET.trim();
  }
  const secretDir = path.join(__dirname, 'data');
  const secretFile = path.join(secretDir, '.jwt_secret');
  try {
    if (fs.existsSync(secretFile)) {
      const saved = fs.readFileSync(secretFile, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
    if (!fs.existsSync(secretDir)) fs.mkdirSync(secretDir, { recursive: true });
    const generated = crypto.randomBytes(48).toString('hex');
    fs.writeFileSync(secretFile, generated, 'utf8');
    return generated;
  } catch {
    return crypto.randomBytes(48).toString('hex');
  }
}

const JWT_SECRET = resolveJwtSecret();

function signAuthToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, username: user.username },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

app.use(cors({
  origin: function (origin, callback) {
    callback(null, true);
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-user-id'],
  credentials: true
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(uploadsDir));

// ─── Multer File Upload Config ───────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp|mp4|mov|avi/;
    cb(null, allowed.test(path.extname(file.originalname).toLowerCase()));
  }
});

// ─── SSE Real-time Event Stream ──────────────────────────────────────────────
const clients = new Set();

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  clients.add(res);
  res.write(`event: connected\ndata: ${JSON.stringify({ message: 'Connected to Eftah Lottery Live Stream' })}\n\n`);
  req.on('close', () => clients.delete(res));
});

function broadcastEvent(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of clients) {
    try { client.write(payload); } catch (e) { /* ignore disconnected client */ }
  }
}

// ─── Auth Middleware (JWT Bearer Verification) ──────────────────────────────
async function authenticateUser(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await db.findUserById(decoded.id);
    if (!user) return res.status(401).json({ error: 'User account not found. Please sign in again.' });
    if (user.status === 'banned') return res.status(403).json({ error: 'Your account has been suspended.' });
    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError' || err.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    }
    res.status(500).json({ error: 'Authentication error: ' + err.message });
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  next();
}

// ─── Health Check ────────────────────────────────────────────────────────────
app.get('/api/health', async (req, res) => {
  try {
    await db.getSettings();
    res.json({
      ok: true,
      app: 'Eftah Lottery API',
      db: db.getDbInfo().mode,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── AUTH ENDPOINTS ──────────────────────────────────────────────────────────
app.post('/api/auth/register', async (req, res) => {
  const { username, email, password, phone_number } = req.body;
  if (!username || !email || !password) {
    return res.status(400).json({ error: 'Username, email, and password are required.' });
  }
  if (String(password).length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters.' });
  }

  try {
    const existing = await db.findExistingUser(email, username, phone_number);
    if (existing) {
      if (phone_number && existing.phone_number === phone_number.trim()) {
        return res.status(400).json({ error: 'An account with this phone number already exists.' });
      }
      if (existing.email?.toLowerCase() === email.trim().toLowerCase()) {
        return res.status(400).json({ error: 'An account with this email address already exists.' });
      }
      return res.status(400).json({ error: 'An account with this username already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const newUser = await db.createUser({
      username,
      email,
      passwordHash,
      phone_number: phone_number ? phone_number.trim() : ''
    });

    const token = signAuthToken(newUser);
    await db.logActivity(newUser.id, newUser.username, 'user_registered', `Registered new account (${newUser.email})`);
    broadcastEvent('user_registered', { user_id: newUser.id, username: newUser.username });

    res.status(201).json({
      success: true,
      message: 'Account created successfully! Welcome to ኤፍታህ Lottery.',
      token,
      user: newUser
    });
  } catch (err) {
    res.status(500).json({ error: 'Registration failed: ' + err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email/username and password are required.' });
  }

  try {
    const user = await db.findUserByIdentifier(email);
    if (!user) return res.status(401).json({ error: 'Invalid email/username or password.' });

    let matches = false;
    if (user.password && (user.password.startsWith('$2b$') || user.password.startsWith('$2a$'))) {
      matches = await bcrypt.compare(password, user.password);
    } else if (user.password) {
      matches = (password === user.password);
    }

    if (!matches) return res.status(401).json({ error: 'Invalid email/username or password.' });
    if (user.status === 'banned') return res.status(403).json({ error: 'Your account has been suspended.' });

    const safeUser = {
      id: user.id,
      username: user.username,
      email: user.email,
      phone_number: user.phone_number,
      role: user.role,
      status: user.status
    };
    const token = signAuthToken(safeUser);

    res.json({
      success: true,
      token,
      user: safeUser
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/auth/me', authenticateUser, async (req, res) => {
  res.json({
    success: true,
    user: {
      id: req.user.id,
      username: req.user.username,
      email: req.user.email,
      phone_number: req.user.phone_number,
      role: req.user.role,
      status: req.user.status
    }
  });
});

app.put('/api/auth/change-password', authenticateUser, async (req, res) => {
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password || String(new_password).length < 4) {
    return res.status(400).json({ error: 'Current password and new password (min 4 chars) are required.' });
  }
  try {
    const matches = await bcrypt.compare(current_password, req.user.password || '');
    if (!matches) return res.status(401).json({ error: 'Current password is incorrect.' });
    const passwordHash = await bcrypt.hash(new_password, 10);
    await db.updateAdminCreds(req.user.id, { passwordHash });
    res.json({ success: true, message: 'Password updated successfully!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── UPLOAD ENDPOINT ─────────────────────────────────────────────────────────
app.post('/api/upload', authenticateUser, upload.array('files', 10), (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: 'No files uploaded.' });
  }
  const urls = req.files.map(f => `/uploads/${f.filename}`);
  res.json({ success: true, urls });
});

// ─── PUBLIC LOTTERY & SETTINGS ENDPOINTS ─────────────────────────────────────
app.get('/api/settings', async (req, res) => {
  try {
    const settings = await db.getSettings();
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Public Lottery Sanitizer (Hides participant counts from non-admin players) ─
function sanitizeLotteryForPublic(lottery) {
  if (!lottery) return lottery;
  const {
    confirmed_count,
    pending_count,
    reserved_count,
    available_count,
    revenue,
    ...publicFields
  } = lottery;
  return {
    ...publicFields,
    all_sold: (confirmed_count || 0) >= (lottery.total_tickets || 0) && (lottery.total_tickets || 0) > 0
  };
}

function isRequestAdmin(req) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) return false;
    const decoded = jwt.verify(token, JWT_SECRET);
    return decoded && decoded.role === 'admin';
  } catch {
    return false;
  }
}

app.get('/api/lotteries', async (req, res) => {
  try {
    const lotteries = await db.getLotteries(false);
    const adminView = isRequestAdmin(req);
    res.json(adminView ? lotteries : lotteries.map(sanitizeLotteryForPublic));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/lotteries/:id', async (req, res) => {
  try {
    const lottery = await db.getLotteryById(req.params.id);
    if (!lottery) return res.status(404).json({ error: 'Lottery not found.' });
    const adminView = isRequestAdmin(req);
    res.json(adminView ? lottery : sanitizeLotteryForPublic(lottery));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── USER CHECKOUT & MY TICKETS ENDPOINTS ────────────────────────────────────
app.post('/api/orders/checkout', authenticateUser, async (req, res) => {
  if (req.user.role === 'admin') {
    return res.status(403).json({ error: 'Admin accounts cannot purchase lottery tickets.' });
  }

  const { lottery_id, ticket_numbers, payment_method, reference_number, proof_image } = req.body;
  if (!lottery_id || !Array.isArray(ticket_numbers) || ticket_numbers.length === 0) {
    return res.status(400).json({ error: 'Please select at least one lottery ticket number.' });
  }
  if (ticket_numbers.length > 25) {
    return res.status(400).json({ error: 'Maximum 25 tickets per checkout order.' });
  }
  const typedRef = (reference_number || '').toString().trim();
  if (!typedRef && !proof_image) {
    return res.status(400).json({ error: 'Enter the transaction reference number or upload the receipt screenshot.' });
  }

  const cleanMethod = (payment_method || 'cbe').toLowerCase();
  if (!['telebirr', 'cbe'].includes(cleanMethod)) {
    return res.status(400).json({ error: 'Payment method must be Telebirr or CBE.' });
  }

  try {
    if (typedRef) {
      const used = await db.findOrdersUsingProof({ reference: typedRef });
      if (used.length) return res.status(409).json({ error: 'This transaction reference was already used for another ticket order.' });
    }
    let order = await db.createTicketOrderWithTickets({
      lotteryId: lottery_id,
      userId: req.user.id,
      ticketNumbers: ticket_numbers,
      paymentMethod: cleanMethod,
      referenceNumber: typedRef || payments.placeholderRef('RCPT'),
      proofImage: proof_image || null
    });

    await db.logActivity(
      req.user.id,
      req.user.username,
      'order_submitted',
      `Submitted ${order.ticket_count} ticket(s) [${order.ticket_numbers.map(n => '#' + n).join(', ')}] via ${cleanMethod.toUpperCase()} (Ref: ${order.reference_number})`
    );
    broadcastEvent('order_submitted', {
      order_id: order.id,
      lottery_id: order.lottery_id,
      user_id: req.user.id,
      username: req.user.username,
      ticket_numbers: order.ticket_numbers,
      total_amount: order.total_amount
    });

    // Read the receipt right away and answer the customer
    const check = await payments.verifyWithTimeout(order.id);
    if (check) order = check.order;

    res.status(201).json({
      success: true,
      message: check?.approved
        ? 'Payment confirmed automatically. Your tickets are confirmed!'
        : 'Tickets reserved and payment submitted for verification.',
      order,
      verification: check?.verification || null,
      approved: Boolean(check?.approved),
      rejected: Boolean(check?.rejected),
      reply: check?.message || null
    });
  } catch (err) {
    const status = err.message.includes('reserved') || err.message.includes('sold') ? 409 : 400;
    res.status(status).json({ error: err.message });
  }
});

// Attach / replace the receipt of a pending order and check it again
app.post('/api/orders/:id/receipt', authenticateUser, async (req, res) => {
  try {
    const order = await db.getOrderById(req.params.id);
    if (!order || order.user_id !== req.user.id) return res.status(404).json({ error: 'Order not found.' });
    if (order.status !== 'pending') return res.status(400).json({ error: `Order is already ${order.status}.` });
    const { proof_image, reference_number } = req.body || {};
    if (!proof_image && !reference_number) return res.status(400).json({ error: 'Upload the receipt screenshot or enter the reference number.' });
    await db.updateOrderFields(order.id, {
      proof_image: proof_image || undefined,
      reference_number: reference_number ? String(reference_number).trim() : undefined
    });
    const check = await payments.verifyWithTimeout(order.id);
    res.json({
      success: true,
      order: check ? check.order : await db.getOrderById(order.id),
      verification: check?.verification || null,
      approved: Boolean(check?.approved),
      rejected: Boolean(check?.rejected),
      reply: check?.message || null
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/my-tickets', authenticateUser, async (req, res) => {
  try {
    const orders = await db.getUserOrdersAndTickets(req.user.id);
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── CRYPTOGRAPHIC DRAW HELPER ───────────────────────────────────────────────
const drawingLocks = new Set();

async function executeLotteryDraw(lotteryId) {
  const lid = parseInt(lotteryId, 10);
  if (drawingLocks.has(lid)) return null;
  drawingLocks.add(lid);

  try {
    const lottery = await db.getLotteryById(lid);
    if (!lottery || lottery.status !== 'open') return null;

    const confirmedTickets = await db.getConfirmedTicketsForLottery(lid);
    const rewards = Array.isArray(lottery.rewards) && lottery.rewards.length > 0
      ? lottery.rewards
      : [{ rank: 1, tier: '1st Prize', title: 'Grand Lottery Reward', reward_value: 'Official Prize' }];

    const poolTickets = [...confirmedTickets];
    const winners = [];

    for (const reward of rewards) {
      if (poolTickets.length === 0) break;
      const idx = crypto.randomInt(0, poolTickets.length);
      const picked = poolTickets.splice(idx, 1)[0];
      winners.push({
        rank: reward.rank || winners.length + 1,
        tier: reward.tier || `${winners.length + 1} Prize`,
        title: reward.title || 'Lottery Reward',
        reward_value: reward.reward_value || '',
        ticket_id: picked.ticket_id,
        ticket_number: picked.ticket_number,
        user_id: picked.user_id,
        username: picked.username,
        email: picked.email,
        phone_number: picked.phone_number
      });
    }

    const updatedLottery = await db.completeLotteryDraw(lid, winners);
    await db.logActivity(
      null,
      'Draw Engine',
      'winner_announced',
      winners.length > 0
        ? `Draw completed for "${lottery.title}": ${winners.map(w => `${w.tier} Ticket #${w.ticket_number} (${w.username})`).join(' | ')}`
        : `Draw closed for "${lottery.title}" with 0 confirmed tickets.`
    );

    broadcastEvent('winner_announced', {
      lottery_id: lid,
      title: lottery.title,
      total_tickets: lottery.total_tickets,
      winners
    });
    telegramBot.notifyWinners(lottery, winners).catch(() => {});

    return updatedLottery;
  } finally {
    drawingLocks.delete(lid);
  }
}

// ─── ADMIN ENDPOINTS ─────────────────────────────────────────────────────────
app.get('/api/admin/overview', authenticateUser, requireAdmin, async (req, res) => {
  try {
    const [lotteries, orders, users, logs] = await Promise.all([
      db.getLotteries(true),
      db.getAllOrders(),
      db.getUsers(),
      db.getActivityLogs()
    ]);

    const pendingOrders = orders.filter(o => o.status === 'pending').length;
    const approvedOrders = orders.filter(o => o.status === 'approved');
    const totalRevenue = approvedOrders.reduce((s, o) => s + parseFloat(o.total_amount || 0), 0);
    const totalTicketsSold = lotteries.reduce((s, l) => s + (l.confirmed_count || 0), 0);

    res.json({
      stats: {
        total_lotteries: lotteries.length,
        open_lotteries: lotteries.filter(l => l.status === 'open').length,
        completed_lotteries: lotteries.filter(l => l.status === 'completed').length,
        pending_orders: pendingOrders,
        total_tickets_sold: totalTicketsSold,
        total_users: users.filter(u => u.role === 'user').length,
        total_revenue: totalRevenue
      },
      lotteries,
      users,
      logs
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/lotteries', authenticateUser, requireAdmin, async (req, res) => {
  const { title, description, category, ticket_price, total_tickets, draw_date, rewards, image_url, media_urls } = req.body;
  if (!title || !description || !ticket_price || !total_tickets || !draw_date) {
    return res.status(400).json({ error: 'Title, description, ticket price, total tickets, and draw date are required.' });
  }
  if (!Array.isArray(rewards) || rewards.length === 0) {
    return res.status(400).json({ error: 'At least one lottery reward prize tier is required.' });
  }
  const parsedDate = new Date(draw_date);
  if (isNaN(parsedDate.getTime())) {
    return res.status(400).json({ error: 'Invalid draw date provided.' });
  }

  try {
    const lottery = await db.createLottery({
      created_by: req.user.id,
      title,
      description,
      category,
      ticket_price,
      total_tickets,
      draw_date: parsedDate,
      rewards,
      image_url,
      media_urls
    });

    await db.logActivity(req.user.id, req.user.username, 'lottery_created', `Posted new lottery "${lottery.title}" (Draw: ${parsedDate.toLocaleString()})`);
    broadcastEvent('lottery_created', { lottery_id: lottery.id, title: lottery.title });

    res.status(201).json({ success: true, message: 'Lottery posted and open for ticket sales!', lottery });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/lotteries/:id', authenticateUser, requireAdmin, async (req, res) => {
  try {
    const updated = await db.updateLottery(req.params.id, req.body);
    if (!updated) return res.status(404).json({ error: 'Lottery not found.' });
    broadcastEvent('lottery_updated', { lottery_id: updated.id });
    res.json({ success: true, lottery: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/lotteries/:id/draw', authenticateUser, requireAdmin, async (req, res) => {
  try {
    const lid = parseInt(req.params.id, 10);
    const lottery = await db.getLotteryById(lid);
    if (!lottery) return res.status(404).json({ error: 'Lottery not found.' });
    if (lottery.status !== 'open') return res.status(400).json({ error: `Cannot draw lottery with status "${lottery.status}".` });

    const confirmed = await db.getConfirmedTicketsForLottery(lid);
    if (confirmed.length === 0) {
      return res.status(400).json({ error: 'No confirmed paid tickets yet. Approve at least 1 ticket order before drawing winners.' });
    }

    const updated = await executeLotteryDraw(lid);
    res.json({ success: true, message: 'Official lottery winners drawn!', lottery: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/lotteries/:id', authenticateUser, requireAdmin, async (req, res) => {
  try {
    await db.cancelLottery(req.params.id);
    await db.logActivity(req.user.id, req.user.username, 'lottery_cancelled', `Cancelled lottery #${req.params.id}`);
    broadcastEvent('lottery_updated', { lottery_id: parseInt(req.params.id, 10) });
    res.json({ success: true, message: 'Lottery cancelled.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/orders', authenticateUser, requireAdmin, async (req, res) => {
  try {
    const orders = await db.getAllOrders();
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Shared approve / reject flows (admin panel, receipt auto-check, Telegram) ─
async function approveOrderFlow(orderId, adminNote, actor = 'Admin') {
  const order = await db.approveOrder(orderId, adminNote);
  await db.logActivity(null, actor, 'order_approved', `Approved order #${order.id} (ETB ${order.total_amount}, Ref: ${order.reference_number})`);
  broadcastEvent('order_approved', { order_id: order.id, lottery_id: order.lottery_id, user_id: order.user_id });

  db.getOrderById(order.id).then(full => full && telegramBot.notifyCustomer(full, 'approved')).catch(() => {});

  // Auto-trigger computerized winning spin draw if all tickets in the lottery are now confirmed sold
  let autoDrawnLottery = null;
  const updatedLot = await db.getLotteryById(order.lottery_id);
  if (updatedLot && updatedLot.status === 'open' && updatedLot.confirmed_count >= updatedLot.total_tickets && updatedLot.total_tickets > 0) {
    autoDrawnLottery = await executeLotteryDraw(updatedLot.id);
  }
  return { order, autoDrawnLottery };
}

async function rejectOrderFlow(orderId, adminNote, actor = 'Admin') {
  const order = await db.rejectOrder(orderId, adminNote);
  await db.logActivity(null, actor, 'order_rejected', `Rejected order #${order.id} and released tickets (Ref: ${order.reference_number})`);
  broadcastEvent('order_rejected', { order_id: order.id, lottery_id: order.lottery_id, user_id: order.user_id });
  db.getOrderById(order.id).then(full => full && telegramBot.notifyCustomer(full, 'rejected')).catch(() => {});
  return order;
}

payments.hooks.approveOrder = approveOrderFlow;
payments.hooks.rejectOrder = rejectOrderFlow;
payments.hooks.notifyAdmins = (info) => telegramBot.notifyAdmins(info);

app.put('/api/admin/orders/:id/approve', authenticateUser, requireAdmin, async (req, res) => {
  const { admin_note } = req.body;
  try {
    const { autoDrawnLottery } = await approveOrderFlow(req.params.id, admin_note, req.user.username);
    res.json({
      success: true,
      auto_drawn: Boolean(autoDrawnLottery),
      lottery: autoDrawnLottery,
      message: autoDrawnLottery
        ? 'Payment approved! All tickets are now sold — computerized draw completed and winner announced!'
        : 'Payment approved and lottery tickets confirmed!'
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/admin/orders/:id/reject', authenticateUser, requireAdmin, async (req, res) => {
  const { admin_note } = req.body;
  try {
    await rejectOrderFlow(req.params.id, admin_note, req.user.username);
    res.json({ success: true, message: 'Payment rejected and ticket numbers released back to available pool.' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Run the receipt auto-check again for an order
app.post('/api/admin/orders/:id/recheck', authenticateUser, requireAdmin, async (req, res) => {
  try {
    const result = await payments.verifyOrderReceipt(req.params.id, { actor: req.user.username });
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/admin/users', authenticateUser, requireAdmin, async (req, res) => {
  try {
    const users = await db.getUsers();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/users/:id/role', authenticateUser, requireAdmin, async (req, res) => {
  const { role } = req.body;
  if (!['user', 'admin'].includes(role)) return res.status(400).json({ error: 'Invalid role.' });
  try {
    await db.updateUserRole(req.params.id, role);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/users/:id/status', authenticateUser, requireAdmin, async (req, res) => {
  const { status } = req.body;
  if (!['active', 'banned'].includes(status)) return res.status(400).json({ error: 'Invalid status.' });
  try {
    await db.updateUserStatus(req.params.id, status);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/settings', authenticateUser, requireAdmin, async (req, res) => {
  try {
    const updated = await db.updateSettings(req.body);
    broadcastEvent('settings_updated', updated);
    res.json({ success: true, message: 'Payment account settings updated!', settings: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/change-password', authenticateUser, requireAdmin, async (req, res) => {
  const { username, email, new_password } = req.body;
  try {
    const passwordHash = new_password ? await bcrypt.hash(new_password, 10) : null;
    const updatedUser = await db.updateAdminCreds(req.user.id, { username, email, passwordHash });
    const token = signAuthToken(updatedUser);
    res.json({
      success: true,
      message: 'Admin credentials updated successfully!',
      token,
      user: updatedUser
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Background Scheduled & Sold-Out Lottery Draw Worker ─────────────────────
async function runScheduledDrawWorker() {
  try {
    const lotteries = await db.getLotteries(false);
    const now = Date.now();
    for (const lottery of lotteries) {
      const timeReached = new Date(lottery.draw_date).getTime() <= now;
      const allTicketsSold = lottery.total_tickets > 0 && (lottery.confirmed_count || 0) >= lottery.total_tickets;
      if (lottery.status === 'open' && (timeReached || allTicketsSold)) {
        await executeLotteryDraw(lottery.id);
      }
    }
  } catch (err) {
    console.error('Draw worker error:', err.message);
  }
}
setInterval(runScheduledDrawWorker, 3000);
setTimeout(runScheduledDrawWorker, 2000);

// ─── Telegram Bot (receipt screenshots → instant replies) ────────────────────
telegramBot.start(app, {
  approveOrder: approveOrderFlow,
  rejectOrder: rejectOrderFlow,
  log: (userId, username, type, details) => db.logActivity(userId, username, type, details).catch(() => {})
});

app.get('/api/telegram/status', async (req, res) => {
  const settings = await db.getSettings().catch(() => ({}));
  res.json({ enabled: telegramBot.enabled(), bot_username: settings.telegram_bot_username || '', phone: settings.telegram_phone || '' });
});

// ─── SPA Fallback ────────────────────────────────────────────────────────────
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
  const indexFile = path.join(__dirname, 'public', 'index.html');
  res.sendFile(indexFile, (err) => {
    if (err) res.status(404).send('Eftah Lottery API running. Start frontend dev server or build frontend into public/.');
  });
});

app.use((err, req, res, next) => {
  res.status(500).json({ error: err.message || 'Internal server error.' });
});

app.listen(PORT, () => {
  console.log(`Eftah Lottery backend server listening on port ${PORT}`);
});
