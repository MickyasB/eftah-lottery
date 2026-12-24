// ─── Payment verification flow (shared by the app checkout and the Telegram bot) ─
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const db = require('./db');
const { checkReceipt, verdictMessage } = require('./receiptCheck');

const uploadsDir = path.join(__dirname, 'uploads');

// Hooks filled in by server.js (approve/reject flows, Telegram notifications)
const hooks = {
  approveOrder: null,   // async (orderId, note, actor) => { order, autoDrawnLottery }
  rejectOrder: null,    // async (orderId, note, actor) => order
  notifyAdmins: null    // async ({ order, verification, imagePath }) => void
};

function localUploadPath(proofUrl) {
  if (!proofUrl || typeof proofUrl !== 'string') return null;
  const m = proofUrl.match(/\/uploads\/([^/?#]+)$/);
  if (!m) return null;
  const p = path.join(uploadsDir, path.basename(m[1]));
  return fs.existsSync(p) ? p : null;
}

function isPlaceholderRef(ref) {
  return !ref || /^(RCPT|TG)-/i.test(String(ref));
}

function placeholderRef(prefix = 'RCPT') {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${crypto.randomInt(100, 999)}`;
}

async function expectedFor(order) {
  const settings = await db.getSettings();
  return {
    settings,
    expected: {
      amount: parseFloat(order.total_amount || 0) || null,
      method: order.payment_method,
      cbe_account: settings.cbe_account,
      telebirr_number: settings.telebirr_number,
      receiver_keywords: settings.receiver_keywords
    }
  };
}

/**
 * Reads the order's receipt, stores the result and, when the settings allow it,
 * confirms or rejects the order straight away.
 */
async function verifyOrderReceipt(orderId, { imagePath, actor = 'Receipt Auto-Check' } = {}) {
  let order = await db.getOrderById(orderId);
  if (!order) throw new Error('Order not found.');
  let img = imagePath || localUploadPath(order.proof_image);
  if (!img && typeof order.proof_image === 'string' && /^data:image\/(png|jpe?g|webp);base64,/.test(order.proof_image)) {
    // Receipt sent inline (upload fallback) — save it so it can be read
    const ext = order.proof_image.slice(11, 15).startsWith('png') ? '.png' : order.proof_image.slice(11, 15).startsWith('webp') ? '.webp' : '.jpg';
    const name = `receipt-${order.id}-${Date.now()}${ext}`;
    fs.writeFileSync(path.join(uploadsDir, name), Buffer.from(order.proof_image.split(',')[1], 'base64'));
    img = path.join(uploadsDir, name);
    await db.updateOrderFields(order.id, { proof_image: `/uploads/${name}` });
  }
  const { settings, expected } = await expectedFor(order);

  const verification = await checkReceipt({
    imagePath: img,
    reference: isPlaceholderRef(order.reference_number) ? '' : order.reference_number,
    expected,
    findDuplicates: ({ reference, proofHash }) => db.findOrdersUsingProof({ reference, proofHash, excludeOrderId: order.id })
  });

  const updates = { verification, proof_hash: verification.proof_hash || undefined };
  if (isPlaceholderRef(order.reference_number) && verification.reference) updates.reference_number = verification.reference;
  if (verification.provider && ['cbe', 'telebirr'].includes(verification.provider) && verification.provider !== order.payment_method && verification.verdict !== 'unreadable') {
    updates.payment_method = verification.provider;
  }
  order = await db.updateOrderFields(order.id, updates);

  let approved = false;
  let rejected = false;
  let autoDrawnLottery = null;
  if (order.status === 'pending') {
    const canApprove = (verification.verdict === 'verified' && settings.auto_approve_verified) ||
      (verification.verdict === 'matched' && settings.auto_approve_matched);
    if (canApprove && hooks.approveOrder) {
      const note = verification.verdict === 'verified'
        ? `Auto-confirmed: bank receipt ${verification.reference} checked online`
        : `Auto-confirmed: receipt ${verification.reference} matches receiver and amount`;
      const res = await hooks.approveOrder(order.id, note, actor);
      approved = true;
      autoDrawnLottery = res?.autoDrawnLottery || null;
    } else if (verification.verdict === 'duplicate' && hooks.rejectOrder) {
      await hooks.rejectOrder(order.id, `Auto-rejected: receipt already used on order #${(verification.duplicate_of || []).join(', #')}`, actor);
      rejected = true;
    }
  }
  order = await db.getOrderById(order.id);

  if (!approved && !rejected && hooks.notifyAdmins) {
    hooks.notifyAdmins({ order, verification, imagePath: img }).catch(() => {});
  }

  return {
    order,
    verification,
    approved,
    rejected,
    autoDrawnLottery,
    message: verdictMessage(verification.verdict, { approved, tickets: order.ticket_numbers, amount: order.total_amount })
  };
}

/** Runs the check but gives up waiting after `ms` (the check keeps running in the background). */
async function verifyWithTimeout(orderId, opts = {}, ms = 25000) {
  const job = verifyOrderReceipt(orderId, opts);
  job.catch(err => console.error('Receipt check failed:', err.message));
  const timeout = new Promise(resolve => setTimeout(() => resolve(null), ms));
  return Promise.race([job, timeout]);
}

module.exports = { hooks, verifyOrderReceipt, verifyWithTimeout, localUploadPath, placeholderRef, isPlaceholderRef, uploadsDir };
