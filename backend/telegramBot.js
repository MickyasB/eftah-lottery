// ─── ኤፍታህ Telegram Bot ──────────────────────────────────────────────────────
// Customers send their receipt screenshot on Telegram. The bot reads it, checks it,
// gives them ticket numbers and answers right away. Admins get every receipt that
// needs a decision with Approve / Reject buttons.
//
// Works in two ways (both can be on at once):
//  1. A normal bot chat (@YourEftahBot), created with @BotFather.
//  2. Telegram Business: connect the bot to the Telegram account of 0964242412
//     (Settings → Telegram Business → Chatbots). The bot then answers messages
//     that customers send to that phone number's Telegram. Needs Telegram Premium.
//
// Environment:
//   TELEGRAM_BOT_TOKEN       token from @BotFather (required to start the bot)
//   TELEGRAM_ADMIN_CHAT_IDS  comma-separated chat ids that receive receipts (send /myid to the bot)
//   TELEGRAM_WEBHOOK_URL     optional public https base URL; uses a webhook instead of polling
//   TELEGRAM_WEBHOOK_SECRET  optional secret for the webhook path

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('./db');
const payments = require('./payments');
const { checkReceipt, verdictMessage } = require('./receiptCheck');

const TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const API = `https://api.telegram.org/bot${TOKEN}`;
const ADMIN_IDS = new Set(String(process.env.TELEGRAM_ADMIN_CHAT_IDS || '').split(',').map(s => s.trim()).filter(Boolean));
const businessOwners = new Map(); // business_connection_id -> owner user id

let started = false;
let hooks = { approveOrder: null, rejectOrder: null, log: null };

function enabled() { return Boolean(TOKEN); }

async function tg(method, body = {}) {
  const res = await fetch(`${API}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const json = await res.json().catch(() => ({ ok: false }));
  if (!json.ok) throw new Error(`Telegram ${method}: ${json.description || res.status}`);
  return json.result;
}

async function send(chatId, text, extra = {}, businessConnectionId) {
  if (!enabled() || !chatId) return null;
  const body = { chat_id: chatId, text, ...extra };
  if (businessConnectionId) body.business_connection_id = businessConnectionId;
  try { return await tg('sendMessage', body); } catch (err) { console.warn(err.message); return null; }
}

function bilingual(msg) { return `${msg.ti}\n\n${msg.en}`; }

async function downloadFile(fileId) {
  const file = await tg('getFile', { file_id: fileId });
  const res = await fetch(`https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`);
  if (!res.ok) throw new Error('Could not download the image from Telegram');
  const ext = path.extname(file.file_path || '').toLowerCase() || '.jpg';
  const name = `tg-${Date.now()}-${crypto.randomInt(1e9)}${['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg'}`;
  const dest = path.join(payments.uploadsDir, name);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  return { dest, url: `/uploads/${name}` };
}

// ─── Customers ───────────────────────────────────────────────────────────────
async function ensureTelegramUser(from, chatId, phone) {
  let user = await db.findUserByTelegramChat(chatId);
  if (user) return user;
  if (phone) {
    user = await db.findUserByPhone(phone);
    if (user) return db.setUserTelegramChat(user.id, chatId);
  }
  const base = (from?.username || `tg${from?.id || chatId}`).replace(/[^a-zA-Z0-9_]/g, '').slice(0, 24) || `tg${chatId}`;
  let username = base;
  for (let i = 0; i < 5; i++) {
    const exists = await db.findExistingUser(`${username}@telegram.eftah.local`, username, '');
    if (!exists) break;
    username = `${base}_${crypto.randomInt(1000, 9999)}`;
  }
  const passwordHash = await bcrypt.hash(crypto.randomBytes(12).toString('hex'), 10);
  const created = await db.createUser({
    username,
    email: `${username}@telegram.eftah.local`,
    passwordHash,
    phone_number: phone ? db.normalizePhone(phone) : ''
  });
  await db.setUserTelegramChat(created.id, chatId);
  hooks.log && hooks.log(created.id, created.username, 'user_registered', `Joined through Telegram (${from?.first_name || ''} ${from?.last_name || ''})`.trim());
  return db.findUserById(created.id);
}

async function currentOpenLottery() {
  const lots = (await db.getLotteries(false)).filter(l => l.status === 'open' && new Date(l.draw_date) > new Date());
  lots.sort((a, b) => new Date(a.draw_date) - new Date(b.draw_date));
  return lots[0] || null;
}

async function pickRandomNumbers(lotteryId, count) {
  const lot = await db.getLotteryById(lotteryId);
  const taken = new Set((lot.taken_numbers || []).map(t => t.number));
  const free = [];
  for (let n = 1; n <= lot.total_tickets; n++) if (!taken.has(n)) free.push(n);
  const picked = [];
  while (picked.length < count && free.length) picked.push(free.splice(crypto.randomInt(0, free.length), 1)[0]);
  return picked.sort((a, b) => a - b);
}

function welcomeText(settings) {
  return [
    'እንቋዕ ናብ ኤፍታህ ኦንላይን ዕፃ ብደሓን መፃእኩም! (ኣብ መቐለ)',
    '',
    'ዕፃ ንምቁራፅ፦',
    '1. ናይ ኤፍታህ ኣፕ ካብ ፕለይ ስቶር ብምውራድ',
    `2. ወይ ብቐጥታ ብናይ ኤፍታህ ኣካውንት (CBE) ${settings.cbe_account}`,
    `   ተቐባሊ፦ ${settings.cbe_holder}`,
    `3. ወይ ድማ ፕለይ ስቶር ንዝኣበዮም ብሊንክ፦ ${settings.apk_url}`,
    '',
    '📸 ድሕሪ ክፍሊት ስክሪንሾት ናይ ደረሰኝ ኣብዚ ስደዱ። ሲስተምና ኣንቢቡ ትኬትኩም ብቕፅበት ይህበኩም።',
    'ሰናይ ዕድል ንዝቖረፀ!',
    '',
    'Welcome to Eftah Online Draw (Mekelle). Pay to the account above, then send your receipt screenshot here — the system reads it and gives you your ticket numbers.'
  ].join('\n');
}

async function handleReceipt({ chatId, from, imageFileId, text, businessConnectionId }) {
  const reply = (t, extra) => send(chatId, t, extra, businessConnectionId);
  await reply('⏳ ደረሰኝኩም ይንበብ ኣሎ... / Reading your receipt...');

  const user = await ensureTelegramUser(from, chatId);
  let saved = null;
  if (imageFileId) {
    try { saved = await downloadFile(imageFileId); } catch (err) { return reply('📷 ' + err.message); }
  }
  const typedRef = (String(text || '').toUpperCase().match(/\bFT[0-9A-Z]{10}\b|\b[A-Z]{2,3}[0-9][0-9A-Z]{6,7}\b/) || [])[0] || '';

  // 1) A pending order already waiting for this receipt (same reference, or this user's latest)
  let order = typedRef ? await db.findPendingOrderByReference(typedRef) : null;
  if (!order) {
    // The customer's own pending order that is still waiting for a readable receipt
    const latest = await db.findLatestPendingOrderForUser(user.id);
    const v = latest?.verification?.verdict;
    if (latest && (!latest.proof_hash || v === 'unreadable' || !v)) order = latest;
  }

  if (order) {
    await db.updateOrderFields(order.id, {
      proof_image: saved ? saved.url : undefined,
      reference_number: typedRef && payments.isPlaceholderRef(order.reference_number) ? typedRef : undefined,
      telegram_chat_id: String(chatId),
      source: order.source || 'app'
    });
    const res = await payments.verifyOrderReceipt(order.id, { imagePath: saved?.dest, actor: 'Telegram Auto-Check' });
    return reply(bilingual(res.message));
  }

  // 2) Direct payment to the Eftah account without the app: read the amount and issue tickets
  const lottery = await currentOpenLottery();
  if (!lottery) return reply('ኣብዚ ግዜ ክፉት ዕፃ የለን። / There is no open draw right now.');
  const settings = await db.getSettings();
  const pre = await checkReceipt({
    imagePath: saved?.dest,
    reference: typedRef,
    expected: { amount: null, method: null, cbe_account: settings.cbe_account, telebirr_number: settings.telebirr_number, receiver_keywords: settings.receiver_keywords },
    findDuplicates: ({ reference, proofHash }) => db.findOrdersUsingProof({ reference, proofHash })
  });
  if (pre.verdict === 'duplicate') return reply(bilingual(verdictMessage('duplicate')));
  if (pre.verdict === 'unreadable' || !pre.amount_read) {
    hooks.notifyAdminsRaw && hooks.notifyAdminsRaw({ chatId, from, imagePath: saved?.dest, note: 'Receipt amount could not be read — please handle manually.' });
    return reply(bilingual(verdictMessage(pre.verdict === 'unreadable' ? 'unreadable' : 'needs_review')));
  }
  if (pre.receiver_ok === false) {
    hooks.notifyAdminsRaw && hooks.notifyAdminsRaw({ chatId, from, imagePath: saved?.dest, note: 'Receiver on this receipt is not the Eftah account.' });
    return reply(bilingual(verdictMessage('mismatch')));
  }

  const price = parseFloat(lottery.ticket_price);
  const count = Math.min(25, Math.floor((pre.amount_read + 0.009) / price));
  if (count < 1) {
    return reply(`⚠️ ዝኸፈልኩምዎ ETB ${pre.amount_read} ካብ ዋጋ ሓደ ትኬት (ETB ${price}) ይውሕድ።\nThe amount paid (ETB ${pre.amount_read}) is less than one ticket (ETB ${price}).`);
  }

  let created = null;
  for (let attempt = 0; attempt < 3 && !created; attempt++) {
    const nums = await pickRandomNumbers(lottery.id, count);
    if (nums.length < count) return reply('⚠️ ትኬት ተወዲኡ እዩ። / Not enough tickets left in this draw.');
    try {
      created = await db.createTicketOrderWithTickets({
        lotteryId: lottery.id,
        userId: user.id,
        ticketNumbers: nums,
        paymentMethod: pre.provider === 'telebirr' ? 'telebirr' : 'cbe',
        referenceNumber: pre.reference || payments.placeholderRef('TG'),
        proofImage: saved ? saved.url : null
      });
    } catch (err) {
      if (!/reserved|sold/i.test(err.message)) return reply('⚠️ ' + err.message);
    }
  }
  if (!created) return reply('⚠️ ትኬት ክሕዝ ኣይተኻእለን፣ ደጊምኩም ፈትኑ። / Could not reserve tickets, please try again.');
  await db.updateOrderFields(created.id, { source: 'telegram', telegram_chat_id: String(chatId) });
  hooks.log && hooks.log(user.id, user.username, 'order_submitted', `Telegram receipt: ${created.ticket_count} ticket(s) [${created.ticket_numbers.map(n => '#' + n).join(', ')}] (Ref: ${created.reference_number})`);

  const res = await payments.verifyOrderReceipt(created.id, { imagePath: saved?.dest, actor: 'Telegram Auto-Check' });
  const head = `🎟 ${lottery.title}\n`;
  return reply(head + bilingual(res.message));
}

async function listTickets(chatId, businessConnectionId) {
  const user = await db.findUserByTelegramChat(chatId);
  if (!user) return send(chatId, 'ገና ትኬት የብልኩምን። / You have no tickets yet.', {}, businessConnectionId);
  const orders = await db.getUserOrdersAndTickets(user.id);
  if (!orders.length) return send(chatId, 'ገና ትኬት የብልኩምን። / You have no tickets yet.', {}, businessConnectionId);
  const label = { approved: '✅ ተረጋጊፁ', pending: '⏳ ይርአ ኣሎ', rejected: '❌ ተነፂጉ', cancelled: '—' };
  const lines = orders.slice(0, 10).map(o => `${label[o.status] || o.status} · ${o.lottery?.title || ''}\n   ${o.ticket_numbers.map(n => '#' + String(n).padStart(3, '0')).join(', ')}`);
  return send(chatId, 'ትኬታትኩም / Your tickets:\n\n' + lines.join('\n\n'), {}, businessConnectionId);
}

// ─── Admins ──────────────────────────────────────────────────────────────────
function orderSummary(order, verification) {
  const v = verification || order.verification || {};
  const who = order.user ? `${order.user.username}${order.user.phone_number ? ' · ' + order.user.phone_number : ''}` : `user #${order.user_id}`;
  return [
    `🧾 Order #${order.id} — ${String(v.verdict || 'pending').toUpperCase()}`,
    `${order.lottery?.title || ''}`,
    `Customer: ${who}`,
    `Tickets: ${order.ticket_numbers.map(n => '#' + n).join(', ')}`,
    `Expected: ETB ${order.total_amount} · Read: ${v.amount_read != null ? 'ETB ' + v.amount_read : '—'}`,
    `Ref: ${order.reference_number} · ${String(order.payment_method).toUpperCase()}`,
    `Receiver OK: ${v.receiver_ok === true ? 'yes' : v.receiver_ok === false ? 'NO' : '?'} · Bank check: ${v.online?.found ? 'confirmed' : v.online?.checked ? 'not found' : 'not reached'}`,
    ...(v.notes || []).map(n => '• ' + n)
  ].join('\n');
}

async function notifyAdmins({ order, verification, imagePath }) {
  if (!enabled() || !ADMIN_IDS.size || order.status !== 'pending') return;
  const keyboard = { inline_keyboard: [[{ text: '✅ Approve', callback_data: `ap:${order.id}` }, { text: '❌ Reject', callback_data: `rj:${order.id}` }]] };
  const caption = orderSummary(order, verification).slice(0, 1000);
  for (const id of ADMIN_IDS) {
    try {
      if (imagePath && fs.existsSync(imagePath)) {
        const form = new FormData();
        form.append('chat_id', id);
        form.append('caption', caption);
        form.append('reply_markup', JSON.stringify(keyboard));
        form.append('photo', new Blob([fs.readFileSync(imagePath)]), path.basename(imagePath));
        const r = await fetch(`${API}/sendPhoto`, { method: 'POST', body: form });
        if (!(await r.json()).ok) throw new Error('sendPhoto failed');
      } else {
        await tg('sendMessage', { chat_id: id, text: caption, reply_markup: keyboard });
      }
    } catch (err) {
      await send(id, caption, { reply_markup: keyboard });
    }
  }
}

async function notifyAdminsRaw({ chatId, from, imagePath, note }) {
  if (!enabled() || !ADMIN_IDS.size) return;
  const text = `🧾 Receipt from Telegram ${from?.first_name || ''} ${from?.username ? '@' + from.username : ''} (chat ${chatId})\n${note}`;
  for (const id of ADMIN_IDS) {
    if (imagePath && fs.existsSync(imagePath)) {
      const form = new FormData();
      form.append('chat_id', id);
      form.append('caption', text);
      form.append('photo', new Blob([fs.readFileSync(imagePath)]), path.basename(imagePath));
      await fetch(`${API}/sendPhoto`, { method: 'POST', body: form }).catch(() => {});
    } else {
      await send(id, text);
    }
  }
}

/** Tell the customer on Telegram when their order is confirmed or rejected (from any place). */
async function notifyCustomer(order, kind) {
  if (!enabled()) return;
  const chatId = order.telegram_chat_id || order.user?.telegram_chat_id;
  if (!chatId) return;
  if (kind === 'approved') {
    await send(chatId, bilingual(verdictMessage('verified', { approved: true, tickets: order.ticket_numbers })));
  } else if (kind === 'rejected') {
    await send(chatId, `❌ ክፍሊትኩም ኣይተረጋገፀን።${order.admin_note ? ' (' + order.admin_note + ')' : ''}\nን ዝኾነ ሕቶ ብ 0964242412 ተወከሱና።\n\nYour payment was not confirmed. Questions: 0964242412.`);
  }
}

async function notifyWinners(lottery, winners) {
  if (!enabled()) return;
  for (const w of winners || []) {
    const user = await db.findUserById(w.user_id);
    if (user?.telegram_chat_id) {
      await send(user.telegram_chat_id, `🎉 እንቋዕ ሓጎሰኩም! ትኬት #${String(w.ticket_number).padStart(3, '0')} ${w.tier} ተዓዊቱ፦ ${w.title}\n(${lottery.title})\nብ 0964242412 ተወከሱና።\n\nCongratulations! Your ticket won ${w.tier}: ${w.title}.`);
    }
  }
  for (const id of ADMIN_IDS) {
    await send(id, `🏆 Draw completed: ${lottery.title}\n` + (winners || []).map(w => `${w.tier}: #${w.ticket_number} ${w.username}${w.phone_number ? ' · ' + w.phone_number : ''}`).join('\n'));
  }
}

// ─── Update handling ─────────────────────────────────────────────────────────
async function handleCallback(cb) {
  const chatId = String(cb.message?.chat?.id || cb.from?.id);
  if (!ADMIN_IDS.has(chatId) && !ADMIN_IDS.has(String(cb.from?.id))) {
    return tg('answerCallbackQuery', { callback_query_id: cb.id, text: 'Not allowed' }).catch(() => {});
  }
  const [action, id] = String(cb.data || '').split(':');
  try {
    let label;
    if (action === 'ap') {
      await hooks.approveOrder(id, `Approved on Telegram by ${cb.from?.first_name || 'admin'}`, `Telegram admin ${cb.from?.username || cb.from?.id}`);
      label = '✅ APPROVED';
    } else if (action === 'rj') {
      await hooks.rejectOrder(id, `Rejected on Telegram by ${cb.from?.first_name || 'admin'}`, `Telegram admin ${cb.from?.username || cb.from?.id}`);
      label = '❌ REJECTED';
    } else return;
    await tg('answerCallbackQuery', { callback_query_id: cb.id, text: label });
    const msg = cb.message;
    const edited = `${label}\n${msg.caption || msg.text || ''}`.slice(0, 1000);
    if (msg.photo) await tg('editMessageCaption', { chat_id: msg.chat.id, message_id: msg.message_id, caption: edited }).catch(() => {});
    else await tg('editMessageText', { chat_id: msg.chat.id, message_id: msg.message_id, text: edited }).catch(() => {});
  } catch (err) {
    await tg('answerCallbackQuery', { callback_query_id: cb.id, text: err.message.slice(0, 190), show_alert: true }).catch(() => {});
  }
}

async function handleMessage(msg, businessConnectionId) {
  const chatId = msg.chat.id;
  const from = msg.from || {};
  if (businessConnectionId) {
    // Ignore messages the account owner sends to customers
    let owner = businessOwners.get(businessConnectionId);
    if (owner === undefined) {
      try { const c = await tg('getBusinessConnection', { business_connection_id: businessConnectionId }); owner = c.user?.id; businessOwners.set(businessConnectionId, owner); } catch { owner = null; }
    }
    if (owner && from.id === owner) return;
  }
  const text = (msg.text || msg.caption || '').trim();
  const settings = await db.getSettings();

  if (/^\/myid\b/.test(text)) return send(chatId, `Chat id: ${chatId}`, {}, businessConnectionId);
  if (/^\/start\b/.test(text)) {
    const extra = businessConnectionId ? {} : {
      reply_markup: { keyboard: [[{ text: '📱 ስልኪ ቁፅሪ ኣካፍሉ / Share phone', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true }
    };
    return send(chatId, welcomeText(settings), extra, businessConnectionId);
  }
  if (/^\/(tickets|mytickets)\b/.test(text)) return listTickets(chatId, businessConnectionId);
  if (msg.contact && (!msg.contact.user_id || msg.contact.user_id === from.id)) {
    const user = await ensureTelegramUser(from, chatId, msg.contact.phone_number);
    if (user && !user.phone_number) {
      // linked through chat id only
    }
    return send(chatId, `✅ ተኣሳሲሩ (${db.normalizePhone(msg.contact.phone_number)})። ሕጂ ስክሪንሾት ደረሰኝ ስደዱ።\nLinked. Now send your receipt screenshot.`, { reply_markup: { remove_keyboard: true } }, businessConnectionId);
  }

  const photo = msg.photo && msg.photo.length ? msg.photo[msg.photo.length - 1].file_id : null;
  const docImage = msg.document && /^image\//.test(msg.document.mime_type || '') ? msg.document.file_id : null;
  const hasRef = /\bFT[0-9A-Z]{10}\b|\b[A-Z]{2,3}[0-9][0-9A-Z]{6,7}\b/.test(text.toUpperCase());
  if (photo || docImage || hasRef) {
    return handleReceipt({ chatId, from, imageFileId: photo || docImage, text, businessConnectionId });
  }
  if (msg.document && /pdf/.test(msg.document.mime_type || '')) {
    return send(chatId, 'ብኽብረትኩም ስክሪንሾት (ስእሊ) ናይ ደረሰኝ ስደዱ። / Please send the receipt as a screenshot image.', {}, businessConnectionId);
  }
  if (!businessConnectionId) return send(chatId, welcomeText(settings), {}, businessConnectionId);
}

async function handleUpdate(update) {
  try {
    if (update.callback_query) return await handleCallback(update.callback_query);
    if (update.business_connection) {
      businessOwners.set(update.business_connection.id, update.business_connection.user?.id);
      return;
    }
    if (update.business_message) return await handleMessage(update.business_message, update.business_message.business_connection_id);
    if (update.message) return await handleMessage(update.message);
  } catch (err) {
    console.error('Telegram update error:', err.message);
    const chatId = update.message?.chat?.id || update.business_message?.chat?.id;
    if (chatId) send(chatId, '⚠️ ጌጋ ተፈጢሩ፣ ደጊምኩም ፈትኑ ወይ ብ 0964242412 ተወከሱና። / Something went wrong, please try again.', {}, update.business_message?.business_connection_id);
  }
}

const ALLOWED = ['message', 'callback_query', 'business_connection', 'business_message'];

async function pollLoop() {
  let offset = 0;
  for (;;) {
    try {
      const updates = await tg('getUpdates', { offset, timeout: 50, allowed_updates: ALLOWED });
      for (const u of updates) {
        offset = u.update_id + 1;
        handleUpdate(u);
      }
    } catch (err) {
      console.warn('Telegram polling:', err.message);
      await new Promise(r => setTimeout(r, 5000));
    }
  }
}

function webhookPath() {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET || crypto.createHash('sha256').update(TOKEN).digest('hex').slice(0, 24);
  return `/api/telegram/webhook/${secret}`;
}

/** @param app express app, @param h { approveOrder, rejectOrder, log } */
function start(app, h) {
  hooks = { ...hooks, ...h, notifyAdminsRaw };
  if (!enabled() || started) return;
  started = true;
  const webhookBase = (process.env.TELEGRAM_WEBHOOK_URL || '').trim().replace(/\/$/, '');
  if (webhookBase) {
    app.post(webhookPath(), (req, res) => { res.sendStatus(200); handleUpdate(req.body || {}); });
    tg('setWebhook', { url: webhookBase + webhookPath(), allowed_updates: ALLOWED })
      .then(() => console.log('Telegram bot webhook set.'))
      .catch(err => console.warn('Telegram webhook:', err.message));
  } else {
    tg('deleteWebhook', {}).catch(() => {}).finally(() => { pollLoop(); console.log('Telegram bot polling started.'); });
  }
}

module.exports = { start, enabled, notifyAdmins, notifyCustomer, notifyWinners, handleUpdate, welcomeText };
