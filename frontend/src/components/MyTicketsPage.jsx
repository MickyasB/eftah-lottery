import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../services/api';
import { getTranslation } from '../utils/translations';
import { getCoverImage } from '../utils/imageHelper';
import { uploadMediaFiles } from '../services/api';
import { VerdictBadge } from './TicketCheckoutModal';

function SendReceiptButton({ order, t, onDone }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const inputRef = React.useRef();
  const pick = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const up = await uploadMediaFiles([file]);
      const res = await apiRequest(`/api/orders/${order.id}/receipt`, { method: 'POST', body: JSON.stringify({ proof_image: up.urls[0] }) });
      if (res.reply) setMsg(res.reply.ti);
      if (onDone) onDone();
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };
  return (
    <div className="flex flex-col gap-1">
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={pick} />
      <button type="button" disabled={busy} onClick={() => inputRef.current && inputRef.current.click()}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white text-xs font-bold w-fit">
        <span className={`material-symbols-outlined text-sm ${busy ? 'animate-spin' : ''}`}>{busy ? 'progress_activity' : 'receipt_long'}</span>
        {busy ? t('submittingLabel') : t('sendReceiptBtn')}
      </button>
      {msg && <p className="text-[11px] text-[#334155] whitespace-pre-line max-w-xs">{msg}</p>}
    </div>
  );
}

function formatDrawDate(iso) {
  if (!iso) return 'TBA';
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export default function MyTicketsPage({
  currentUser,
  onRequireAuth,
  onBrowseLotteries,
  onSelectLottery,
  onWatchDrawSpin,
  refreshSignal,
  lang = 'en'
}) {
  const t = (key) => getTranslation(lang, key);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('all'); // 'all' | 'approved' | 'pending' | 'won' | 'rejected'
  const [pwdOpen, setPwdOpen] = useState(false);
  const [pwdForm, setPwdForm] = useState({ current_password: '', new_password: '' });
  const [pwdMsg, setPwdMsg] = useState(null);
  const [pwdErr, setPwdErr] = useState(null);
  const [pwdLoading, setPwdLoading] = useState(false);

  const fetchMyTickets = useCallback(async () => {
    if (!currentUser) {
      setOrders([]);
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest('/api/my-tickets');
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error loading my tickets:', err.message);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdErr(null);
    setPwdMsg(null);
    setPwdLoading(true);
    try {
      const res = await apiRequest('/api/auth/change-password', {
        method: 'PUT',
        body: JSON.stringify(pwdForm)
      });
      setPwdMsg(res.message || 'Password updated!');
      setPwdForm({ current_password: '', new_password: '' });
      setTimeout(() => { setPwdOpen(false); setPwdMsg(null); }, 1500);
    } catch (err) {
      setPwdErr(err.message || 'Could not change password.');
    } finally {
      setPwdLoading(false);
    }
  };

  useEffect(() => {
    fetchMyTickets();
  }, [fetchMyTickets, refreshSignal]);

  if (!currentUser) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center py-12">
        <div className="bg-white rounded-3xl border border-[#BAE6FD] shadow-lg p-8 sm:p-10 max-w-md w-full text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-4xl">confirmation_number</span>
          </div>
          <div>
            <h2 className="text-2xl font-black text-[#0F172A]">{t('signInPromptTitle')}</h2>
            <p className="text-xs sm:text-sm text-[#64748B] mt-2 leading-relaxed">{t('signInPromptSub')}</p>
          </div>
          <button
            onClick={onRequireAuth}
            className="w-full py-3.5 bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] hover:opacity-95 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-lg shadow-sky-500/25 flex items-center justify-center gap-2 transition-all active:scale-95"
          >
            <span className="material-symbols-outlined text-base">login</span>
            {t('signInRegister')}
          </button>
        </div>
      </div>
    );
  }

  // Enrich orders with win status
  const enrichedOrders = orders.map(order => {
    const lottery = order.lottery;
    const winners = lottery?.winners || [];
    const ticketNums = order.ticket_numbers || [];
    const matchedWins = lottery?.status === 'completed'
      ? winners.filter(w => ticketNums.includes(w.ticket_number) && (order.status === 'approved'))
      : [];
    const hasWon = matchedWins.length > 0;
    return { ...order, matchedWins, hasWon };
  });

  const totalTicketCount = enrichedOrders
    .filter(o => o.status !== 'rejected' && o.status !== 'cancelled')
    .reduce((s, o) => s + (o.ticket_count || o.ticket_numbers?.length || 0), 0);
  const confirmedTicketCount = enrichedOrders
    .filter(o => o.status === 'approved')
    .reduce((s, o) => s + (o.ticket_count || o.ticket_numbers?.length || 0), 0);
  const pendingTicketCount = enrichedOrders
    .filter(o => o.status === 'pending')
    .reduce((s, o) => s + (o.ticket_count || o.ticket_numbers?.length || 0), 0);
  const wonCount = enrichedOrders.reduce((s, o) => s + o.matchedWins.length, 0);

  const filteredOrders = enrichedOrders.filter(o => {
    if (filter === 'all') return true;
    if (filter === 'won') return o.hasWon;
    return o.status === filter;
  });

  return (
    <div className="space-y-7 pb-10 animate-in fade-in">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#0F172A] tracking-tight flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[#0EA5E9] text-3xl">receipt_long</span>
            {t('myTicketsTitle')}
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">{t('myTicketsSubtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => { setPwdOpen(true); setPwdErr(null); setPwdMsg(null); }}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-white border border-[#BAE6FD] text-[#0369A1] font-bold text-xs rounded-xl hover:bg-[#E0F2FE] transition-all"
          >
            <span className="material-symbols-outlined text-sm">lock</span>
            {lang === 'am' ? 'የይለፍ ቃል' : 'Password'}
          </button>
          <button
            onClick={fetchMyTickets}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-[#BAE6FD] text-[#0369A1] font-bold text-xs rounded-xl hover:bg-[#E0F2FE] transition-all"
          >
            <span className="material-symbols-outlined text-sm">refresh</span>
            Refresh
          </button>
          <button
            onClick={onBrowseLotteries}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] text-white font-extrabold text-xs rounded-xl shadow-md shadow-sky-500/20 hover:opacity-95 transition-all"
          >
            <span className="material-symbols-outlined text-sm">confirmation_number</span>
            {t('buyTicketsTab')}
          </button>
        </div>
      </header>

      {pwdOpen && (
        <div className="fixed inset-0 z-[410] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl border border-[#BAE6FD] shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] px-6 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined">lock_reset</span>
                <h3 className="font-black text-base">Change Account Password</h3>
              </div>
              <button onClick={() => setPwdOpen(false)} className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
                <span className="material-symbols-outlined text-sm">close</span>
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="p-6 space-y-4">
              {pwdErr && <p className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">{pwdErr}</p>}
              {pwdMsg && <p className="text-xs font-bold text-[#059669] bg-[#DCFCE7] border border-[#86EFAC] px-3 py-2 rounded-xl">{pwdMsg}</p>}
              <div>
                <label className="text-xs font-bold text-[#334155]">Current Password *</label>
                <input
                  type="password"
                  required
                  value={pwdForm.current_password}
                  onChange={e => setPwdForm(p => ({ ...p, current_password: e.target.value }))}
                  className="mt-1 w-full px-4 py-2.5 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-[#334155]">New Password (min 4 chars) *</label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={pwdForm.new_password}
                  onChange={e => setPwdForm(p => ({ ...p, new_password: e.target.value }))}
                  className="mt-1 w-full px-4 py-2.5 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={pwdLoading}
                className="w-full py-3 bg-[#0284C7] hover:bg-[#0369A1] text-white font-black text-xs uppercase tracking-wider rounded-xl"
              >
                {pwdLoading ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: t('statTotalTickets'), val: totalTicketCount, icon: 'confirmation_number', bg: 'bg-[#E0F2FE] text-[#0284C7]' },
          { label: t('statConfirmed'), val: confirmedTicketCount, icon: 'verified', bg: 'bg-[#DCFCE7] text-[#059669]' },
          { label: t('statPending'), val: pendingTicketCount, icon: 'schedule', bg: 'bg-[#FEF3C7] text-[#D97706]' },
          { label: t('statWon'), val: wonCount, icon: 'emoji_events', bg: 'bg-[#DBEAFE] text-[#1D4ED8]' }
        ].map((st, idx) => (
          <div key={idx} className="bg-white border border-[#DBEAFE] rounded-2xl p-4 shadow-sm flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${st.bg}`}>
              <span className="material-symbols-outlined text-xl">{st.icon}</span>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#64748B] truncate">{st.label}</p>
              <p className="text-xl sm:text-2xl font-black text-[#0F172A]">{st.val}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filter Pills */}
      <div className="flex gap-2 overflow-x-auto hide-scrollbar pb-1">
        {[
          { id: 'all', label: t('filterAllOrders') },
          { id: 'approved', label: t('filterConfirmed') },
          { id: 'pending', label: t('filterPending') },
          { id: 'won', label: t('filterWon') },
          { id: 'rejected', label: t('filterRejected') }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setFilter(tab.id)}
            className={`px-4 py-2 rounded-full text-xs font-extrabold uppercase tracking-wider whitespace-nowrap transition-all ${
              filter === tab.id
                ? 'bg-[#0284C7] text-white shadow-sm'
                : 'bg-white border border-[#BAE6FD] text-[#475569] hover:border-[#0EA5E9]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Orders & Tickets List */}
      {loading ? (
        <div className="py-16 text-center">
          <span className="material-symbols-outlined text-4xl text-[#0EA5E9] animate-spin">progress_activity</span>
          <p className="text-xs font-bold text-[#64748B] mt-2">Loading your lottery tickets...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-3xl border border-[#DBEAFE] p-6 space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-[#F0F7FF] text-[#0EA5E9] flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-4xl">confirmation_number</span>
          </div>
          <p className="text-sm font-bold text-[#475569]">{t('noTicketsYet')}</p>
          <button
            onClick={onBrowseLotteries}
            className="px-5 py-2.5 bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] text-white font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-md"
          >
            {t('browseLotteriesBtn')}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map(order => {
            const lottery = order.lottery;
            const isLotteryCompleted = lottery?.status === 'completed';
            const winningNumsSet = new Set(order.matchedWins.map(w => w.ticket_number));

            let badgeCfg = { label: t('statusPending'), cls: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]', icon: 'schedule' };
            if (order.hasWon) {
              badgeCfg = { label: t('statusWinner'), cls: 'bg-[#0284C7] text-white border-[#0284C7]', icon: 'emoji_events' };
            } else if (order.status === 'approved' && isLotteryCompleted) {
              badgeCfg = { label: t('statusEnded'), cls: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]', icon: 'event_busy' };
            } else if (order.status === 'approved') {
              badgeCfg = { label: t('statusConfirmed'), cls: 'bg-[#DCFCE7] text-[#15803D] border-[#86EFAC]', icon: 'verified' };
            } else if (order.status === 'rejected') {
              badgeCfg = { label: t('statusRejected'), cls: 'bg-[#FEE2E2] text-[#DC2626] border-[#FECACA]', icon: 'cancel' };
            } else if (order.status === 'cancelled') {
              badgeCfg = { label: t('statusCancelled'), cls: 'bg-[#F1F5F9] text-[#64748B] border-[#E2E8F0]', icon: 'block' };
            }

            return (
              <div
                key={order.id}
                className={`bg-white rounded-3xl border overflow-hidden shadow-sm transition-all ${
                  order.hasWon ? 'border-2 border-[#0EA5E9] shadow-lg shadow-sky-500/15' : 'border-[#DBEAFE]'
                }`}
              >
                {/* Winner Celebration Strip */}
                {order.hasWon && (
                  <div className="bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] px-5 py-3 text-white flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-xl">emoji_events</span>
                      <span className="text-xs sm:text-sm font-black">{t('winnerCongratText')}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {order.matchedWins.map((w, idx) => (
                        <span key={idx} className="bg-white text-[#0C4A6E] text-[11px] font-black px-2.5 py-0.5 rounded-full">
                          {w.tier}: #{String(w.ticket_number).padStart(3, '0')} ({w.reward_value})
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="p-4 sm:p-5 flex flex-col md:flex-row gap-4 sm:gap-5 justify-between">
                  {/* Left: Lottery Preview + Info */}
                  <div className="flex flex-col xs:flex-row gap-3 sm:gap-4 items-start flex-1 min-w-0">
                    <img
                      src={getCoverImage(lottery)}
                      alt={lottery?.title || 'Lottery'}
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-[#BAE6FD] shrink-0 bg-[#E0F2FE]"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5 w-full">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${badgeCfg.cls}`}>
                          <span className="material-symbols-outlined text-xs">{badgeCfg.icon}</span>
                          {badgeCfg.label}
                        </span>
                        <span className="text-[11px] font-bold text-[#64748B] flex items-center gap-1">
                          <span className="material-symbols-outlined text-xs text-[#0EA5E9]">calendar_month</span>
                          {formatDrawDate(lottery?.draw_date)}
                        </span>
                      </div>

                      <h3 className="text-base sm:text-lg font-black text-[#0F172A] line-clamp-2 break-words">
                        {lottery?.title || `Lottery #${order.lottery_id}`}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475569]">
                        <span className="font-bold">
                          Method: <strong className="text-[#0C4A6E]">{order.payment_method?.toUpperCase()}</strong>
                        </span>
                        <span className="font-mono font-bold text-[#0284C7]">
                          {t('paymentRef')}: {order.reference_number}
                        </span>
                        <span className="font-black text-[#0F172A]">
                          ETB {parseFloat(order.total_amount || 0).toLocaleString()}
                        </span>
                      </div>

                      {order.verification?.verdict && order.status === 'pending' && (
                        <div className="pt-1"><VerdictBadge verdict={order.verification.verdict} t={t} /></div>
                      )}
                      {order.status === 'pending' && (!order.verification || ['unreadable', 'needs_review', 'mismatch'].includes(order.verification.verdict)) && (
                        <SendReceiptButton order={order} t={t} onDone={fetchMyTickets} />
                      )}

                      {order.admin_note && order.status !== 'pending' && (
                        <p className="text-[11px] text-[#475569] bg-[#F8FBFF] border border-[#DBEAFE] rounded-lg px-2.5 py-1.5 inline-block mt-1">
                          <strong>{t('adminNoteLabel')}:</strong> {order.admin_note}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: Ticket Numbers Chips & Action */}
                  <div className="flex flex-col justify-between items-start md:items-end gap-3 border-t md:border-t-0 md:border-l border-[#DBEAFE] pt-4 md:pt-0 md:pl-5 shrink-0 md:min-w-[230px]">
                    <div className="w-full md:text-right">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#64748B] mb-1.5">
                        Your Ticket Numbers ({order.ticket_numbers?.length || 0})
                      </p>
                      <div className="flex flex-wrap md:justify-end gap-1.5">
                        {(order.ticket_numbers || []).map(num => {
                          const isWinningTicket = winningNumsSet.has(num);
                          return (
                            <span
                              key={num}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl font-mono font-black text-xs border ${
                                isWinningTicket
                                  ? 'bg-[#0284C7] text-white border-[#0284C7] shadow'
                                  : order.status === 'rejected'
                                  ? 'bg-[#FEE2E2] text-[#DC2626] border-[#FECACA] line-through'
                                  : order.status === 'approved'
                                  ? 'bg-[#E0F2FE] text-[#0369A1] border-[#7DD3FC]'
                                  : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                              }`}
                            >
                              {isWinningTicket && <span className="material-symbols-outlined text-xs">emoji_events</span>}
                              #{String(num).padStart(3, '0')}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {lottery && (
                      <div className="flex flex-wrap items-center gap-3">
                        {isLotteryCompleted && onWatchDrawSpin && (
                          <button
                            type="button"
                            onClick={() => onWatchDrawSpin({
                              lottery_id: lottery.id,
                              title: lottery.title,
                              total_tickets: lottery.total_tickets,
                              winners: lottery.winners || []
                            })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-extrabold shadow-sm"
                          >
                            <span className="material-symbols-outlined text-xs">casino</span>
                            Draw Spin
                          </button>
                        )}
                        <button
                          onClick={() => onSelectLottery(lottery.id)}
                          className="inline-flex items-center gap-1 text-xs font-extrabold text-[#0284C7] hover:underline"
                        >
                          <span className="material-symbols-outlined text-sm">visibility</span>
                          View Lottery &amp; Rewards
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
