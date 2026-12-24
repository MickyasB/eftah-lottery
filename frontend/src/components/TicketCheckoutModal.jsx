import React, { useState, useEffect } from 'react';
import MediaUpload from './MediaUpload';
import { apiRequest } from '../services/api';
import { getTranslation } from '../utils/translations';
import { telegramLink } from './HowToBuyCard';

function CopyButton({ text, label, copiedLabel }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all border shrink-0 ${
        copied
          ? 'bg-[#DCFCE7] text-[#15803D] border-[#86EFAC]'
          : 'bg-white text-[#0284C7] border-[#BAE6FD] hover:bg-[#E0F2FE]'
      }`}
    >
      <span className="material-symbols-outlined text-sm">
        {copied ? 'check_circle' : 'content_copy'}
      </span>
      {copied ? copiedLabel : label}
    </button>
  );
}

const VERDICT_STYLE = {
  verified: ['vVerified', 'verified', 'text-[#15803D] bg-[#DCFCE7] border-[#86EFAC]'],
  matched: ['vMatched', 'task_alt', 'text-[#15803D] bg-[#DCFCE7] border-[#86EFAC]'],
  needs_review: ['vNeedsReview', 'hourglass_top', 'text-[#B45309] bg-[#FEF3C7] border-[#FCD34D]'],
  mismatch: ['vMismatch', 'report', 'text-[#B91C1C] bg-red-50 border-red-200'],
  duplicate: ['vDuplicate', 'content_copy', 'text-[#B91C1C] bg-red-50 border-red-200'],
  unreadable: ['vUnreadable', 'image_not_supported', 'text-[#B45309] bg-[#FEF3C7] border-[#FCD34D]']
};

export function VerdictBadge({ verdict, t }) {
  const v = VERDICT_STYLE[verdict] || VERDICT_STYLE.needs_review;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-black ${v[2]}`}>
      <span className="material-symbols-outlined text-[12px]">{v[1]}</span>
      {t(v[0])}
    </span>
  );
}

function CheckoutResult({ result, t, lang, settings, onDone }) {
  const order = result.order || {};
  const verdict = result.verification?.verdict;
  const approved = result.approved || order.status === 'approved';
  const problem = result.rejected || ['mismatch', 'duplicate', 'unreadable'].includes(verdict);
  const reply = result.reply ? (lang === 'en' ? result.reply.en : result.reply.ti) : null;
  return (
    <div className="p-6 flex flex-col items-center text-center gap-4 overflow-y-auto">
      <div className={`w-16 h-16 rounded-full flex items-center justify-center ${approved ? 'bg-[#DCFCE7] text-[#15803D]' : problem ? 'bg-red-50 text-red-600' : 'bg-[#E0F2FE] text-[#0284C7]'}`}>
        <span className="material-symbols-outlined text-4xl">{approved ? 'verified' : problem ? 'error' : 'schedule'}</span>
      </div>
      <h3 className="text-xl font-black text-[#0F172A]">
        {approved ? t('resultApproved') : problem ? t('resultProblem') : t('resultPending')}
      </h3>
      {verdict && <VerdictBadge verdict={verdict} t={t} />}
      {reply && <p className="text-sm text-[#334155] whitespace-pre-line leading-relaxed">{reply}</p>}
      <div className="flex flex-wrap justify-center gap-1.5">
        {(order.ticket_numbers || []).map(num => (
          <span key={num} className={`px-2.5 py-1 rounded-lg font-mono font-extrabold text-sm border ${approved ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]' : 'bg-white border-[#7DD3FC] text-[#0369A1]'}`}>
            #{String(num).padStart(3, '0')}
          </span>
        ))}
      </div>
      {!approved && (
        <a href={telegramLink(settings)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#229ED9] text-white text-xs font-black">
          <span className="material-symbols-outlined text-base">send</span>
          {t('openTelegram')} · {settings.telegram_phone || '0964242412'}
        </a>
      )}
      <p className="text-base font-black text-[#0284C7]">{t('goodLuck')}</p>
      <button type="button" onClick={onDone} className="w-full py-3 bg-[#0284C7] hover:bg-[#0369A1] text-white font-black rounded-xl text-sm">
        {t('doneBtn')}
      </button>
    </div>
  );
}

export default function TicketCheckoutModal({
  isOpen,
  onClose,
  lottery,
  selectedNumbers,
  currentUser,
  lang = 'en',
  onSuccess
}) {
  const t = (key) => getTranslation(lang, key);
  const [paymentMethod, setPaymentMethod] = useState('cbe');
  const [refNumber, setRefNumber] = useState('');
  const [proofUrls, setProofUrls] = useState([]);
  const [settings, setSettings] = useState({
    cbe_account: '1000823098597',
    cbe_holder: 'ኪሮስ ሀይለስላሴ',
    telebirr_number: '0964242412',
    telebirr_holder: 'ኪሮስ ሀይለስላሴ',
    telegram_phone: '0964242412',
    telegram_bot_username: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    apiRequest('/api/settings')
      .then(res => { if (res && res.cbe_account) setSettings(res); })
      .catch(() => {});
  }, [isOpen]);

  if (!isOpen || !lottery) return null;

  const totalAmount = selectedNumbers.length * parseFloat(lottery.ticket_price || 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!currentUser) {
      setError('Please sign in first.');
      return;
    }
    if (!refNumber.trim() && !proofUrls[0]) {
      setError(t('refOrReceiptHint'));
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest('/api/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({
          lottery_id: lottery.id,
          ticket_numbers: selectedNumbers,
          payment_method: paymentMethod,
          reference_number: refNumber.trim(),
          proof_image: proofUrls[0] || null
        })
      });
      setRefNumber('');
      setProofUrls([]);
      setResult(res);
    } catch (err) {
      setError(err.message || 'Could not submit ticket order.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[420] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-in fade-in">
      <div className="bg-white rounded-3xl shadow-2xl border border-[#BAE6FD] w-full max-w-lg overflow-hidden my-auto max-h-[94vh] flex flex-col">

        {/* Header */}
        <div className="bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#2563EB] px-6 py-5 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center border border-white/30">
              <span className="material-symbols-outlined text-white text-xl">payments</span>
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight">{t('checkoutTitle')}</h2>
              <p className="text-[11px] text-sky-100">{lottery.title}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-all"
          >
            <span className="material-symbols-outlined text-base">close</span>
          </button>
        </div>

        {result ? (
          <CheckoutResult result={result} t={t} lang={lang} settings={settings} onDone={() => {
            const r = result;
            setResult(null);
            if (onSuccess) onSuccess(r);
            onClose();
          }} />
        ) : (
        /* Scrollable Body */
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 flex flex-col gap-4 overflow-y-auto">
          {/* Summary Box */}
          <div className="bg-[#F0F7FF] border border-[#BAE6FD] rounded-2xl p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#475569]">{t('selectedCountLabel')} ({selectedNumbers.length})</span>
              <span className="text-lg font-black text-[#0284C7]">ETB {totalAmount.toLocaleString()}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {selectedNumbers.map(num => (
                <span key={num} className="px-2 py-0.5 bg-white border border-[#7DD3FC] text-[#0369A1] rounded-lg font-mono font-extrabold text-xs">
                  #{String(num).padStart(3, '0')}
                </span>
              ))}
            </div>
          </div>

          {/* Method Selector */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-extrabold uppercase tracking-wider text-[#475569]">{t('choosePaymentMethod')}</label>
            <div className="grid grid-cols-1 xs:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentMethod('telebirr')}
                className={`p-3 rounded-2xl border-2 flex items-center gap-2.5 text-left transition-all ${
                  paymentMethod === 'telebirr'
                    ? 'border-[#0EA5E9] bg-[#E0F2FE]/70'
                    : 'border-[#DBEAFE] bg-white hover:border-[#7DD3FC]'
                }`}
              >
                <div className="w-9 h-9 rounded-xl bg-[#0EA5E9] text-white flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-lg">phone_iphone</span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#0F172A] truncate">Telebirr</p>
                  <p className="text-[10px] text-[#475569] truncate">{settings.telebirr_number}</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('cbe')}
                className={`p-3 rounded-2xl border-2 flex items-center gap-2.5 text-left transition-all ${
                  paymentMethod === 'cbe'
                    ? 'border-[#0EA5E9] bg-[#E0F2FE]/70'
                    : 'border-[#DBEAFE] bg-white hover:border-[#7DD3FC]'
                }`}
              >
                <div className="w-9 h-9 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-lg">account_balance</span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#0F172A] truncate">CBE Bank</p>
                  <p className="text-[10px] text-[#475569] truncate">{settings.cbe_account}</p>
                </div>
              </button>
            </div>
          </div>

          {/* Account Card with Copy */}
          <div className="bg-[#F8FBFF] border border-[#BAE6FD] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#64748B]">
                {paymentMethod === 'telebirr' ? 'TELEBIRR PHONE NUMBER' : 'CBE ACCOUNT NUMBER'}
              </p>
              <p className="text-lg sm:text-xl font-black text-[#0C4A6E] font-mono tracking-wider mt-0.5 break-all">
                {paymentMethod === 'telebirr' ? settings.telebirr_number : settings.cbe_account}
              </p>
              <p className="text-xs text-[#475569] mt-0.5">
                {t('accountHolder')}: <strong>{paymentMethod === 'telebirr' ? settings.telebirr_holder : settings.cbe_holder}</strong>
              </p>
            </div>
            <CopyButton
              text={paymentMethod === 'telebirr' ? settings.telebirr_number : settings.cbe_account}
              label={paymentMethod === 'telebirr' ? t('copyNumber') : t('copyAccount')}
              copiedLabel={t('copied')}
            />
          </div>

          {/* Info Notice */}
          <div className="flex items-start gap-2 bg-[#E0F2FE] border border-[#7DD3FC] text-[#0369A1] rounded-xl px-3.5 py-2.5 text-xs font-semibold">
            <span className="material-symbols-outlined text-base shrink-0 mt-0.5">info</span>
            <span>{t('reserveNotice')}</span>
          </div>

          {error && (
            <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-600 rounded-xl px-4 py-3 text-xs font-bold">
              <span className="material-symbols-outlined text-base shrink-0">error</span>
              <span>{error}</span>
            </div>
          )}

          <p className="text-[11px] font-semibold text-[#475569] -mb-2">{t('refOrReceiptHint')}</p>
          <MediaUpload
            label={t('uploadReceiptLabel')}
            maxFiles={1}
            onUploadComplete={setProofUrls}
          />

          {/* Reference Number */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-[#0F172A]">{t('txRefOptionalLabel')}</label>
            <input
              type="text"
              value={refNumber}
              onChange={e => setRefNumber(e.target.value)}
              placeholder={t('txRefPlaceholder')}
              className="w-full px-4 py-3 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-[#0F172A] font-mono text-sm focus:outline-none focus:border-[#0284C7]"
            />
          </div>

          {/* Optional Receipt Upload */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] hover:opacity-95 disabled:opacity-50 text-white font-black rounded-xl shadow-lg shadow-sky-500/25 flex items-center justify-center gap-2 text-sm uppercase tracking-wider transition-all active:scale-95"
          >
            {loading
              ? <span className="material-symbols-outlined animate-spin text-base">progress_activity</span>
              : <span className="material-symbols-outlined text-base">verified</span>}
            {loading ? t('submittingLabel') : t('submitOrderBtn')}
          </button>

          <a
            href={telegramLink(settings)}
            target="_blank"
            rel="noreferrer"
            className="w-full py-2.5 bg-[#229ED9] hover:bg-[#1B8BC0] text-white font-bold rounded-xl flex items-center justify-center gap-2 text-xs"
          >
            <span className="material-symbols-outlined text-base">send</span>
            {t('openTelegram')} · {settings.telegram_phone || '0964242412'}
          </a>
        </form>
        )}
      </div>
    </div>
  );
}
