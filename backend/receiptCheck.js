// ─── ኤፍታህ Receipt Auto-Check ───────────────────────────────────────────────
// Reads a payment receipt screenshot (CBE / Telebirr), compares it with what the
// customer should have paid, and — when the bank's public receipt page can be
// reached — confirms the transaction with the bank itself.
//
// Verdicts:
//   verified     the bank's own receipt page confirms receiver + amount
//   matched      the screenshot shows the right receiver, amount and a reference
//   needs_review some details are missing or unreadable (an admin decides)
//   mismatch     receiver or amount on the receipt is wrong
//   duplicate    this reference number or this exact image was already used
//   unreadable   no receipt details could be read from the image

const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');

let workerPromise = null;

function getOcrWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = require('tesseract.js');
      const eng = require('@tesseract.js-data/eng');
      const cachePath = path.join(__dirname, 'data', 'ocr-cache');
      fs.mkdirSync(cachePath, { recursive: true });
      const worker = await createWorker('eng', 1, { langPath: eng.langPath, gzip: true, cachePath });
      await worker.setParameters({ tessedit_pageseg_mode: '3' });
      return worker;
    })().catch(err => { workerPromise = null; throw err; });
  }
  return workerPromise;
}

let ocrQueue = Promise.resolve();

async function ocrImage(filePath) {
  // One OCR job at a time keeps memory low on small hosting plans
  const job = ocrQueue.then(async () => {
    const worker = await getOcrWorker();
    await worker.setParameters({ tessedit_pageseg_mode: '3' });
    let { data } = await worker.recognize(filePath);
    let text = data.text || '';
    if (!extractAmounts(text).length || !extractReferences(text).length) {
      // Screenshots with very large or scattered text read better in sparse mode
      await worker.setParameters({ tessedit_pageseg_mode: '11' });
      ({ data } = await worker.recognize(filePath));
      text += '\n' + (data.text || '');
    }
    return text;
  });
  ocrQueue = job.catch(() => {});
  return job;
}

function fileHash(filePath) {
  try {
    return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
  } catch {
    return null;
  }
}

// ─── Text parsing ────────────────────────────────────────────────────────────
const AMOUNT_RE = /(?:ETB|BIRR|BR\.?)?\s*([0-9]{1,3}(?:[,\s][0-9]{3})+(?:\.[0-9]{1,2})?|[0-9]+\.[0-9]{2}|[0-9]{2,7})\s*(ETB|BIRR|BR\b)?/gi;
const SKIP_AMOUNT_LINE = /balance|charge|fee|vat|commission|discount|phone|mobile|account|acc\.?|a\/c|date|time|\bid\b|number|no\.|ref/i;
const AMOUNT_LINE = /amount|etb|birr|total|paid|debited|transferred|sent|\bbr\b/i;

function cleanRef(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function extractReferences(text) {
  const up = text.toUpperCase();
  const refs = new Set();
  // CBE: 12 characters starting with FT (OCR sometimes reads 0 for O inside)
  for (const m of up.matchAll(/\bF\s?T\s?([0-9A-Z]{10})\b/g)) refs.add('FT' + m[1]);
  // Telebirr: 10-character alphanumeric transaction number, usually on a "Transaction" line
  const lines = up.split(/\r?\n/);
  lines.forEach((line, i) => {
    if (/TRANSACTION|REFERENCE|RECEIPT|TXN|INVOICE/.test(line)) {
      const scope = line + ' ' + (lines[i + 1] || '');
      for (const m of scope.matchAll(/\b([A-Z]{2,3}[0-9][0-9A-Z]{6,7})\b/g)) {
        if (m[1].length === 10 && /[0-9]/.test(m[1]) && /[A-Z]/.test(m[1])) refs.add(m[1]);
      }
    }
  });
  return [...refs];
}

function extractAmounts(text) {
  const out = [];
  text.split(/\r?\n/).forEach(line => {
    if (!AMOUNT_LINE.test(line) || /balance|charge|fee|vat|commission/i.test(line)) return;
    for (const m of line.matchAll(AMOUNT_RE)) {
      const hasCurrency = /ETB|BIRR|BR/i.test(m[0]) || /amount|total|transferred|paid|debited/i.test(line);
      const val = parseFloat(m[1].replace(/[,\s]/g, ''));
      if (!isFinite(val) || val <= 0 || val > 50000000) continue;
      if (!hasCurrency && SKIP_AMOUNT_LINE.test(line)) continue;
      if (!/\./.test(m[1]) && !hasCurrency) continue;
      out.push(val);
    }
  });
  return out;
}

function detectProvider(text) {
  if (/telebirr|ethio\s*telecom|ethiotelecom/i.test(text)) return 'telebirr';
  if (/commercial\s*bank|\bcbe\b|cbe\s*birr|\bFT[0-9A-Z]{10}\b/i.test(text)) return 'cbe';
  return null;
}

function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

function receiverMatches(text, expected) {
  const up = text.toUpperCase();
  const words = up.split(/[^A-Z0-9\u1200-\u137F]+/).filter(Boolean);
  const keywords = String(expected.receiver_keywords || 'KIROS')
    .split(',').map(k => k.trim().toUpperCase()).filter(Boolean);
  const nameHit = keywords.some(k => up.includes(k) || (/^[A-Z]+$/.test(k) && k.length >= 4 && words.some(w => w.length >= 4 && levenshtein(w, k) <= 1)));

  const compact = up.replace(/\s+/g, '');
  const acc = String(expected.cbe_account || '').replace(/\D/g, '');
  const phone = String(expected.telebirr_number || '').replace(/\D/g, '');
  // Masked numbers look like 1****8597 or 2519****2412 (OCR turns the stars into random symbols)
  const masked = (last4) => new RegExp(`[0-9][^0-9A-Z]{2,8}${last4}(?![0-9])`).test(compact);
  const accountHit = (acc && (compact.includes(acc) || compact.includes(acc.slice(-8)) || masked(acc.slice(-4)))) ||
    (phone && (compact.includes(phone.slice(-9)) || masked(phone.slice(-4))));
  return { nameHit, accountHit: Boolean(accountHit), ok: nameHit || Boolean(accountHit) };
}

function parseReceiptText(text) {
  return {
    provider: detectProvider(text),
    references: extractReferences(text),
    amounts: extractAmounts(text),
    looks_like_receipt: /transaction|transfer|successful|success|receipt|paid|etb|birr|amount/i.test(text)
  };
}

// ─── Online confirmation with the bank's own receipt pages ───────────────────
function httpGet(url, { timeoutMs = 12000, binary = false } = {}) {
  return new Promise((resolve, reject) => {
    const insecure = process.env.RECEIPT_ALLOW_INSECURE_TLS === 'true';
    const req = https.get(url, { timeout: timeoutMs, rejectUnauthorized: !insecure, headers: { 'User-Agent': 'Mozilla/5.0 EftahReceiptCheck' } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return resolve(httpGet(new URL(res.headers.location, url).toString(), { timeoutMs, binary }));
      }
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        resolve({ status: res.statusCode, type: res.headers['content-type'] || '', body: binary ? buf : buf.toString('utf8') });
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

function textHasAmountAtLeast(text, amount) {
  if (!amount) return null;
  const vals = extractAmounts(text);
  if (!vals.length) return null;
  return vals.some(v => v + 0.009 >= amount);
}

async function confirmOnline(provider, reference, expected) {
  if (process.env.RECEIPT_ONLINE_CHECK === 'false' || !reference) return { checked: false };
  try {
    if (provider === 'cbe' && /^FT[0-9A-Z]{10}$/.test(reference)) {
      const acc = String(expected.cbe_account || '').replace(/\D/g, '');
      if (acc.length < 8) return { checked: false };
      const url = `https://apps.cbe.com.et:100/?id=${reference}${acc.slice(-8)}`;
      const res = await httpGet(url, { binary: true });
      if (res.status !== 200 || !/pdf/i.test(res.type)) return { checked: true, found: false, source: 'cbe', note: `CBE receipt not found (HTTP ${res.status})` };
      const pdfParse = require('pdf-parse');
      const { text } = await pdfParse(res.body);
      const recv = receiverMatches(text, expected);
      return {
        checked: true, found: true, source: 'cbe',
        receiver_ok: recv.ok, amount_ok: textHasAmountAtLeast(text, expected.amount),
        amounts: extractAmounts(text)
      };
    }
    if (provider === 'telebirr' && /^[A-Z0-9]{10}$/.test(reference)) {
      const res = await httpGet(`https://transactioninfo.ethiotelecom.et/receipt/${reference}`);
      if (res.status !== 200) return { checked: true, found: false, source: 'telebirr', note: `Telebirr receipt not found (HTTP ${res.status})` };
      const text = res.body.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, '\n').replace(/&nbsp;/g, ' ').replace(/\n\s*\n+/g, '\n');
      if (!/completed|success/i.test(text) && !/settled/i.test(text)) return { checked: true, found: false, source: 'telebirr', note: 'Telebirr page did not show a completed transaction' };
      const recv = receiverMatches(text, expected);
      return {
        checked: true, found: true, source: 'telebirr',
        receiver_ok: recv.ok, amount_ok: textHasAmountAtLeast(text, expected.amount),
        amounts: extractAmounts(text)
      };
    }
  } catch (err) {
    return { checked: false, note: `Bank page unreachable: ${err.message}` };
  }
  return { checked: false };
}

// ─── Main entry ──────────────────────────────────────────────────────────────
/**
 * @param {object} opts
 * @param {string} [opts.imagePath]  absolute path of the receipt screenshot
 * @param {string} [opts.reference]  reference typed by the customer
 * @param {object}  opts.expected    { amount, method, cbe_account, telebirr_number, receiver_keywords }
 * @param {function} opts.findDuplicates async ({reference, proofHash}) => orders already using them
 */
async function checkReceipt({ imagePath, reference, expected, findDuplicates }) {
  const result = {
    checked_at: new Date().toISOString(),
    verdict: 'needs_review',
    provider: null,
    reference: cleanRef(reference) || null,
    amount_read: null,
    amount_expected: expected.amount || null,
    receiver_ok: null,
    amount_ok: null,
    online: { checked: false },
    proof_hash: null,
    notes: []
  };

  let parsed = { provider: null, references: [], amounts: [], looks_like_receipt: false };
  let text = '';
  if (imagePath && fs.existsSync(imagePath)) {
    result.proof_hash = fileHash(imagePath);
    try {
      text = await ocrImage(imagePath);
      parsed = parseReceiptText(text);
    } catch (err) {
      result.notes.push('Could not read the image: ' + err.message);
    }
  }

  result.provider = parsed.provider || (expected.method === 'cbe' ? 'cbe' : expected.method === 'telebirr' ? 'telebirr' : null);
  const typed = cleanRef(reference);
  if (typed && parsed.references.length && !parsed.references.includes(typed)) {
    result.notes.push(`Typed reference ${typed} is not on the receipt (receipt shows ${parsed.references.join(', ')})`);
  }
  result.reference = typed || parsed.references[0] || null;
  if (!typed && parsed.references.length > 1) result.notes.push('Several reference numbers found on the receipt');
  if (!result.provider && result.reference) result.provider = result.reference.startsWith('FT') ? 'cbe' : 'telebirr';

  if (parsed.amounts.length) {
    const atLeast = parsed.amounts.filter(v => !expected.amount || v + 0.009 >= expected.amount);
    result.amount_read = atLeast.length ? Math.min(...atLeast) : Math.max(...parsed.amounts);
    result.amount_ok = expected.amount ? atLeast.length > 0 : null;
  }
  if (text) result.receiver_ok = receiverMatches(text, expected).ok;

  // Duplicate check: the same reference or the very same image used on another order
  if (findDuplicates) {
    const dups = await findDuplicates({ reference: result.reference, proofHash: result.proof_hash });
    if (dups && dups.length) {
      result.verdict = 'duplicate';
      result.duplicate_of = dups.map(d => d.id);
      result.notes.push(`Already used on order #${dups.map(d => d.id).join(', #')}`);
      return result;
    }
  }

  if (imagePath && !text.trim()) {
    result.verdict = 'unreadable';
    return result;
  }
  if (imagePath && !parsed.looks_like_receipt && !result.reference) {
    result.verdict = 'unreadable';
    result.notes.push('The image does not look like a payment receipt');
    return result;
  }

  // Ask the bank itself
  result.online = await confirmOnline(result.provider, result.reference, expected);
  if (result.online.checked && result.online.found) {
    if (result.online.receiver_ok && result.online.amount_ok !== false) {
      result.verdict = 'verified';
      if (result.online.amount_ok === null) result.notes.push('Bank page confirmed the receiver; amount could not be read');
      return result;
    }
    result.verdict = 'mismatch';
    if (!result.online.receiver_ok) result.notes.push('Bank receipt shows a different receiver');
    if (result.online.amount_ok === false) result.notes.push('Bank receipt shows a smaller amount');
    return result;
  }
  if (result.online.checked && !result.online.found && result.online.note) result.notes.push(result.online.note);
  if (!result.online.checked && result.online.note) result.notes.push(result.online.note);

  // Screenshot only
  if (result.receiver_ok === false && result.amount_ok === false) {
    result.verdict = 'mismatch';
    result.notes.push('Receiver on the receipt is not the Eftah account', `Amount on the receipt is less than ETB ${expected.amount}`);
  } else if (result.receiver_ok === false) { result.verdict = 'mismatch'; result.notes.push('Receiver on the receipt is not the Eftah account'); }
  else if (result.amount_ok === false) { result.verdict = 'mismatch'; result.notes.push(`Amount on the receipt is less than ETB ${expected.amount}`); }
  else if (result.receiver_ok && result.amount_ok && result.reference) result.verdict = 'matched';
  else result.verdict = 'needs_review';
  return result;
}

// Customer-facing replies (Tigrinya first, then English)
function verdictMessage(v, { approved = false, tickets = [], amount } = {}) {
  const nums = tickets.length ? tickets.map(n => '#' + String(n).padStart(3, '0')).join(', ') : '';
  if (approved) {
    return {
      ti: `✅ ክፍሊትኩም ተረጋጊፁ! ትኬትኩም፦ ${nums}\nሰናይ ዕድል ንዝቖረፀ!`,
      en: `Payment confirmed! Your ticket(s): ${nums}. Good luck!`
    };
  }
  switch (v) {
    case 'verified':
    case 'matched':
      return {
        ti: `ደረሰኝኩም ተቐቢሉ፣ ሓበሬታኡ ልክዕ እዩ። ኣብ ቀረባ ግዜ ይረጋገፅ።${nums ? `\nዝተሓዘልኩም ትኬት፦ ${nums}` : ''}`,
        en: `Receipt received and it matches. It will be confirmed shortly.${nums ? ` Reserved ticket(s): ${nums}` : ''}`
      };
    case 'duplicate':
      return {
        ti: '⚠️ እዚ ደረሰኝ ቅድሚ ሕዚ ተጠቒሙሉ እዩ። ሓድሽ ደረሰኝ ስደዱ ወይ ብ 0964242412 ተወከሱና።',
        en: 'This receipt was already used. Please send a new receipt or contact us on 0964242412.'
      };
    case 'mismatch':
      return {
        ti: `⚠️ ኣብቲ ደረሰኝ ዘሎ ሓበሬታ ምስቲ ክፍሊት ኣይሰማማዕን${amount ? ` (ዝድለ፦ ETB ${amount})` : ''}። ተቐባሊ ኪሮስ ሀይለስላሴ ምዃኑ ኣረጋግፁ። ሰራሕተኛና ክርእዮ እዩ።`,
        en: `The receipt details do not match the payment${amount ? ` (expected ETB ${amount})` : ''}. Please check the receiver is Kiros Hailesilassie. Our team will review it.`
      };
    case 'unreadable':
      return {
        ti: '📷 እቲ ስእሊ ብንፁር ኣይንበብን። ብኽብረትኩም ንፁር ስክሪንሾት ናይ ደረሰኝ ስደዱ።',
        en: 'We could not read the image. Please send a clear screenshot of the receipt.'
      };
    default:
      return {
        ti: `ደረሰኝኩም ተቐቢሉ። ሰራሕተኛና ኣረጋጊፁ ክምልሰልኩም እዩ።${nums ? `\nዝተሓዘልኩም ትኬት፦ ${nums}` : ''}`,
        en: `Receipt received. Our team will confirm it and reply to you.${nums ? ` Reserved ticket(s): ${nums}` : ''}`
      };
  }
}

module.exports = { checkReceipt, parseReceiptText, receiverMatches, verdictMessage, fileHash, extractReferences, extractAmounts };
