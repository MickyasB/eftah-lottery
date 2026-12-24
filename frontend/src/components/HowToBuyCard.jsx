import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { getTranslation } from '../utils/translations';

const DEFAULTS = {
  cbe_account: '1000823098597',
  cbe_holder: 'ኪሮስ ሀይለስላሴ',
  telegram_phone: '0964242412',
  telegram_bot_username: '',
  apk_url: 'https://drawdrop-raffle.web.app/eftah-online-etsa.apk',
  play_store_url: ''
};

let cached = null;
export function usePublicSettings() {
  const [settings, setSettings] = useState(cached || DEFAULTS);
  useEffect(() => {
    if (cached) return;
    apiRequest('/api/settings')
      .then(res => { if (res && res.cbe_account) { cached = { ...DEFAULTS, ...res }; setSettings(cached); } })
      .catch(() => {});
  }, []);
  return settings;
}

export function telegramLink(settings) {
  const bot = (settings.telegram_bot_username || '').replace(/^@/, '').trim();
  if (bot) return `https://t.me/${bot}`;
  const digits = String(settings.telegram_phone || '').replace(/\D/g, '');
  const intl = digits.startsWith('0') ? '251' + digits.slice(1) : digits;
  return `https://t.me/+${intl}`;
}

/** "ዕፃ ንምቁራፅ" — the same how-to-buy steps as the promo videos. */
export default function HowToBuyCard({ lang = 'ti', compact = false }) {
  const t = (key) => getTranslation(lang, key);
  const s = usePublicSettings();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try { await navigator.clipboard.writeText(s.cbe_account); } catch { /* ignore */ }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const Step = ({ n, children }) => (
    <div className="flex gap-3 items-start">
      <span className="w-7 h-7 rounded-full bg-[#0284C7] text-white text-xs font-black flex items-center justify-center shrink-0">{n}</span>
      <div className="min-w-0 flex-1 pt-0.5">{children}</div>
    </div>
  );

  return (
    <section className={`bg-white border border-[#BAE6FD] rounded-3xl shadow-sm ${compact ? 'p-4' : 'p-5 sm:p-6'} flex flex-col gap-3.5`}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-lg font-black text-[#0C4A6E] flex items-center gap-2">
          <span className="material-symbols-outlined text-[#0284C7]">confirmation_number</span>
          {t('howToBuyTitle')}
        </h2>
        <span className="text-[11px] font-extrabold text-[#0369A1] bg-[#E0F2FE] px-2.5 py-1 rounded-full">{t('inMekelle')}</span>
      </div>

      <Step n="1">
        <p className="text-sm font-bold text-[#0F172A]">{t('howToStep1')}</p>
        {s.play_store_url && (
          <a href={s.play_store_url} target="_blank" rel="noreferrer" className="text-xs font-bold text-[#0284C7] hover:underline">Google Play</a>
        )}
      </Step>

      <Step n="2">
        <p className="text-sm font-bold text-[#0F172A]">{t('howToStep2')}</p>
        <div className="mt-1.5 bg-[#F0F7FF] border border-[#BAE6FD] rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#64748B]">CBE</p>
            <p className="text-lg font-black font-mono tracking-wider text-[#0C4A6E] break-all">{s.cbe_account}</p>
            <p className="text-xs text-[#475569]">{t('receiverLabel')}: <strong>{s.cbe_holder}</strong></p>
          </div>
          <button type="button" onClick={copy} className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold border border-[#BAE6FD] bg-white text-[#0284C7] hover:bg-[#E0F2FE] inline-flex items-center gap-1">
            <span className="material-symbols-outlined text-sm">{copied ? 'check_circle' : 'content_copy'}</span>
            {copied ? t('copied') : t('copyAccount')}
          </button>
        </div>
      </Step>

      <Step n="3">
        <p className="text-sm font-bold text-[#0F172A]">{t('howToStep3')}</p>
        <a href={s.apk_url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-[#059669] bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-1.5 rounded-xl break-all hover:bg-[#D1FAE5]">
          <span className="material-symbols-outlined text-sm">download</span>
          {s.apk_url.replace(/^https?:\/\//, '')}
        </a>
      </Step>

      <Step n="4">
        <p className="text-sm font-bold text-[#0F172A]">{t('howToReceipt')}</p>
        <a href={telegramLink(s)} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#229ED9] hover:bg-[#1B8BC0] text-white text-sm font-black shadow-sm">
          <span className="material-symbols-outlined text-base">send</span>
          {t('openTelegram')} · {s.telegram_phone}
        </a>
      </Step>

      <div className="flex items-center justify-between gap-2 flex-wrap border-t border-[#E0F2FE] pt-3">
        <p className="text-base font-black text-[#0284C7]">{t('goodLuck')}</p>
        <p className="text-[11px] font-bold text-[#475569] inline-flex items-center gap-1">
          <span className="material-symbols-outlined text-sm text-[#0284C7]">casino</span>
          {t('computerizedDraw')}
        </p>
      </div>
    </section>
  );
}
