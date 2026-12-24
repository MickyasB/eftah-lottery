import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { apiRequest } from '../services/api';
import { getTranslation } from '../utils/translations';
import { getMediaList, isVideoUrl } from '../utils/imageHelper';
import { LotteryMediaDisplay } from './ComputerizedDrawGraphic';
import HowToBuyCard from './HowToBuyCard';
import TicketCheckoutModal from './TicketCheckoutModal';

function formatDrawDate(iso) {
  if (!iso) return 'TBA';
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function DrawCountdown({ drawDate, status, compact = false, lang = 'en' }) {
  const [diffMs, setDiffMs] = useState(() => Math.max(0, new Date(drawDate).getTime() - Date.now()));

  useEffect(() => {
    const update = () => setDiffMs(Math.max(0, new Date(drawDate).getTime() - Date.now()));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [drawDate]);

  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0369A1] bg-[#E0F2FE] px-2.5 py-1 rounded-lg border border-[#BAE6FD]">
        <span className="material-symbols-outlined text-xs">verified</span>
        {lang === 'am' ? 'ዕጣው ተጠናቋል' : 'Draw Completed'}
      </span>
    );
  }

  if (diffMs <= 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#D97706] bg-[#FEF3C7] px-2.5 py-1 rounded-lg border border-[#FDE68A] animate-pulse">
        <span className="material-symbols-outlined text-xs">hourglass_top</span>
        {lang === 'am' ? 'ዕጣ በመውጣት ላይ' : 'Drawing Pending'}
      </span>
    );
  }

  const days = Math.floor(diffMs / 86400000);
  const hours = Math.floor((diffMs % 86400000) / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  const secs = Math.floor((diffMs % 60000) / 1000);
  const pad = (n) => String(n).padStart(2, '0');

  if (compact) {
    return (
      <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-extrabold text-[#0369A1] bg-[#E0F2FE] px-2.5 py-1 rounded-lg border border-[#BAE6FD]">
        <span className="material-symbols-outlined text-xs text-[#0284C7]">timer</span>
        <span>{days > 0 ? `${days}d ` : ''}{pad(hours)}:{pad(mins)}:{pad(secs)}</span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
      {[
        { val: days, label: 'Days' },
        { val: pad(hours), label: 'Hours' },
        { val: pad(mins), label: 'Mins' },
        { val: pad(secs), label: 'Secs' },
      ].map((b, i) => (
        <div key={i} className="bg-[#F0F7FF] border border-[#BAE6FD] rounded-xl py-2 px-1 text-center">
          <p className="text-base sm:text-lg font-black font-mono text-[#0C4A6E] leading-none">{b.val}</p>
          <p className="text-[9px] font-bold uppercase text-[#64748B] mt-1">{b.label}</p>
        </div>
      ))}
    </div>
  );
}

// Groups consecutive prizes with the same title (e.g. 6th–10th: M J Motor work car)
function groupRewards(rewards) {
  const groups = [];
  (rewards || []).forEach((r, idx) => {
    const rank = r.rank || idx + 1;
    const last = groups[groups.length - 1];
    if (last && last.title === r.title && last.reward_value === r.reward_value && last.to === rank - 1) {
      last.to = rank;
      last.ranks.push(rank);
      last.tiers.push(r.tier);
    } else {
      groups.push({ ...r, from: rank, to: rank, ranks: [rank], tiers: [r.tier] });
    }
  });
  return groups;
}

function groupLabel(g) {
  if (g.from === g.to) return g.tier;
  const ti = /ይ/.test(g.tier || '');
  return ti ? `${g.from}ይ - ${g.to}ይ ሽልማት` : `${g.from} – ${g.to}`;
}

function getTierIcon(rank) {
  if (rank === 1) return 'emoji_events';
  if (rank === 2) return 'workspace_premium';
  return 'card_giftcard';
}

function getCategoryMeta(category, t) {
  switch (category) {
    case 'real_estate':
      return { label: t('catHome'), icon: 'home' };
    case 'vehicles':
      return { label: t('catCar'), icon: 'directions_car' };
    case 'cash_jackpot':
      return { label: t('catCash'), icon: 'payments' };
    case 'electronics':
      return { label: 'Tech', icon: 'devices' };
    case 'gold_luxury':
      return { label: 'Gold', icon: 'diamond' };
    default:
      return { label: t('catSpecial'), icon: 'celebration' };
  }
}

export default function BuyTicketsPage({
  lotteries,
  selectedLotteryId,
  onSelectLottery,
  currentUser,
  onRequireAuth,
  onOrderSubmitted,
  onWatchDrawSpin,
  showToast,
  refreshSignal,
  lang = 'en'
}) {
  const t = (key) => getTranslation(lang, key);
  const [filter, setFilter] = useState('all'); // 'all' | 'open' | 'completed'
  const [searchQuery, setSearchQuery] = useState('');

  // Detail & Interactive Picker state
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedNumbers, setSelectedNumbers] = useState([]);
  const [rangeStart, setRangeStart] = useState(1);
  const [numberSearch, setNumberSearch] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const loadDetail = useCallback(async (id) => {
    if (!id) { setDetail(null); return; }
    setDetailLoading(true);
    try {
      const data = await apiRequest(`/api/lotteries/${id}`);
      setDetail(data);
    } catch (err) {
      if (showToast) showToast('error', err.message);
    } finally {
      setDetailLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (selectedLotteryId) {
      setSelectedNumbers([]);
      setRangeStart(1);
      setNumberSearch('');
      loadDetail(selectedLotteryId);
    } else {
      setDetail(null);
    }
  }, [selectedLotteryId, loadDetail]);

  // Refresh active detail silently when real-time refreshSignal changes
  useEffect(() => {
    if (selectedLotteryId && refreshSignal > 0) {
      apiRequest(`/api/lotteries/${selectedLotteryId}`)
        .then(data => {
          setDetail(data);
          // Deselect any numbers that just got reserved/confirmed by another buyer
          const takenSet = new Set((data.taken_numbers || []).map(x => x.number));
          setSelectedNumbers(prev => prev.filter(n => !takenSet.has(n)));
        })
        .catch(() => {});
    }
  }, [selectedLotteryId, refreshSignal]);

  const filteredLotteries = useMemo(() => {
    return (lotteries || []).filter(lot => {
      const matchesStatus =
        filter === 'all' ||
        ((filter === 'open' || filter === 'completed') ? lot.status === filter : lot.category === filter);
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch = !q ||
        lot.title?.toLowerCase().includes(q) ||
        lot.description?.toLowerCase().includes(q) ||
        (lot.rewards || []).some(r => r.title?.toLowerCase().includes(q) || r.reward_value?.toLowerCase().includes(q));
      return matchesStatus && matchesSearch;
    });
  }, [lotteries, filter, searchQuery]);

  // Ticket Picker helpers
  const takenMap = useMemo(() => {
    const map = new Map();
    if (detail?.taken_numbers) {
      for (const tInfo of detail.taken_numbers) {
        map.set(tInfo.number, tInfo.status);
      }
    }
    return map;
  }, [detail]);

  const totalTickets = detail?.total_tickets || 0;
  const CHUNK_SIZE = 100;
  const ranges = useMemo(() => {
    const list = [];
    for (let start = 1; start <= totalTickets; start += CHUNK_SIZE) {
      list.push({ start, end: Math.min(totalTickets, start + CHUNK_SIZE - 1) });
    }
    return list;
  }, [totalTickets]);

  const displayedNumbers = useMemo(() => {
    if (!detail) return [];
    const rangeEnd = Math.min(totalTickets, rangeStart + CHUNK_SIZE - 1);
    const searchNum = numberSearch.trim() ? parseInt(numberSearch.trim(), 10) : null;
    const nums = [];

    if (searchNum && !isNaN(searchNum)) {
      if (searchNum >= 1 && searchNum <= totalTickets) nums.push(searchNum);
    } else {
      for (let i = rangeStart; i <= rangeEnd; i++) {
        if (availableOnly && takenMap.has(i)) continue;
        nums.push(i);
      }
    }
    return nums;
  }, [detail, totalTickets, rangeStart, numberSearch, availableOnly, takenMap]);

  const toggleNumber = (num) => {
    if (!detail || detail.status !== 'open' || takenMap.has(num)) return;
    setSelectedNumbers(prev => {
      if (prev.includes(num)) return prev.filter(x => x !== num);
      if (prev.length >= 25) {
        if (showToast) showToast('error', 'Maximum 25 tickets per checkout order.');
        return prev;
      }
      return [...prev, num].sort((a, b) => a - b);
    });
  };

  const handleQuickPick = (count) => {
    if (!detail || detail.status !== 'open') return;
    const availablePool = [];
    for (let i = 1; i <= totalTickets; i++) {
      if (!takenMap.has(i) && !selectedNumbers.includes(i)) {
        availablePool.push(i);
      }
    }
    if (availablePool.length === 0) {
      if (showToast) showToast('error', 'No more available tickets left in this lottery.');
      return;
    }

    const canAdd = Math.min(count, 25 - selectedNumbers.length, availablePool.length);
    if (canAdd <= 0) {
      if (showToast) showToast('error', 'Maximum 25 tickets selected per order.');
      return;
    }

    const picked = [];
    const poolCopy = [...availablePool];
    for (let k = 0; k < canAdd; k++) {
      const idx = Math.floor(Math.random() * poolCopy.length);
      picked.push(poolCopy.splice(idx, 1)[0]);
    }
    setSelectedNumbers(prev => [...prev, ...picked].sort((a, b) => a - b));
  };

  const handleProceedCheckout = () => {
    if (!currentUser) {
      onRequireAuth();
      if (showToast) showToast('error', 'Please sign in to buy lottery tickets.');
      return;
    }
    if (currentUser.role === 'admin') {
      if (showToast) showToast('error', 'Administrator accounts cannot purchase tickets.');
      return;
    }
    if (selectedNumbers.length === 0) return;
    setCheckoutOpen(true);
  };

  // ── DETAIL / TICKET PICKER VIEW ────────────────────────────────────────────
  if (selectedLotteryId) {
    if (detailLoading && !detail) {
      return (
        <div className="py-24 flex flex-col items-center justify-center gap-3">
          <span className="material-symbols-outlined text-4xl text-[#0EA5E9] animate-spin">progress_activity</span>
          <p className="text-sm font-bold text-[#64748B]">Loading lottery tickets...</p>
        </div>
      );
    }

    if (!detail) {
      return (
        <div className="py-16 text-center bg-white rounded-3xl border border-[#DBEAFE] p-8">
          <span className="material-symbols-outlined text-5xl text-[#0EA5E9]">error_outline</span>
          <h3 className="text-lg font-extrabold text-[#0F172A] mt-2">Lottery Not Found</h3>
          <button
            onClick={() => onSelectLottery(null)}
            className="mt-4 px-5 py-2.5 bg-[#0EA5E9] text-white font-bold text-xs rounded-xl"
          >
            {t('backToLotteries')}
          </button>
        </div>
      );
    }

    const isOpen = detail.status === 'open' && new Date(detail.draw_date).getTime() > Date.now();
    const isCompleted = detail.status === 'completed';
    const mediaList = getMediaList(detail);
    const hasVideo = mediaList.some(isVideoUrl);

    return (
      <div className="space-y-6 pb-24 animate-in fade-in">
        {/* Back Button */}
        <div className="flex items-center justify-between gap-4">
          <button
            onClick={() => onSelectLottery(null)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#BAE6FD] text-[#0C4A6E] font-bold text-xs hover:bg-[#E0F2FE] transition-all shadow-sm"
          >
            <span className="material-symbols-outlined text-base">arrow_back</span>
            {t('backToLotteries')}
          </button>

          <button
            onClick={() => loadDetail(detail.id)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E0F2FE] text-[#0369A1] font-bold text-xs hover:bg-[#BAE6FD] transition-all"
          >
            <span className="material-symbols-outlined text-sm">refresh</span>
            Refresh Grid
          </button>
        </div>

        {/* Top Header Card: Banner/Video + Draw Date + Rewards (Participant count hidden from players) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Banner / Video with Computerized Draw Graphic */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-[#DBEAFE] overflow-hidden shadow-sm">
            <div className="relative h-52 sm:h-72 bg-[#E0F2FE]">
              <LotteryMediaDisplay lottery={detail} showControls={hasVideo} />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-900/20 to-transparent" />
              <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap gap-1.5 sm:gap-2">
                <span className={`px-2.5 sm:px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider shadow ${
                  isOpen ? 'bg-[#059669] text-white' : isCompleted ? 'bg-[#0284C7] text-white' : 'bg-[#D97706] text-white'
                }`}>
                  {isOpen ? t('openBadge') : isCompleted ? t('completedBadge') : t('drawClosedLabel')}
                </span>
                <span className="px-2.5 sm:px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold bg-white/95 text-[#0C4A6E] shadow">
                  ETB {parseFloat(detail.ticket_price).toLocaleString()} / Ticket
                </span>
              </div>
              <div className="pointer-events-none absolute bottom-4 left-4 right-28 sm:left-5 sm:right-36 text-white">
                <h1 className="text-xl sm:text-3xl font-black tracking-tight leading-tight">{detail.title}</h1>
                <p className="text-xs sm:text-sm text-sky-100 mt-1 line-clamp-2">{detail.description}</p>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center">
                    <span className="material-symbols-outlined text-xl">calendar_month</span>
                  </div>
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#64748B]">{t('drawDateLabel')}</p>
                    <p className="text-sm font-extrabold text-[#0C4A6E]">{formatDrawDate(detail.draw_date)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 bg-[#F0F7FF] border border-[#BAE6FD] rounded-xl px-3.5 py-2">
                  <span className="material-symbols-outlined text-base text-[#0284C7]">casino</span>
                  <div className="text-left">
                    <p className="text-[9px] font-extrabold uppercase tracking-wider text-[#64748B]">Draw Method</p>
                    <p className="text-xs font-black text-[#0C4A6E]">
                      {isCompleted ? 'Winning Spin Drawn' : 'Auto-Spin When Sold Out / Due'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Countdown + Official Rewards Showcase */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            {/* Draw Countdown Card */}
            <div className="bg-white rounded-3xl border border-[#DBEAFE] p-5 shadow-sm space-y-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#0EA5E9] text-lg">schedule</span>
                <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#475569]">
                  {isCompleted ? 'Official Draw Timestamp' : t('countdownLabel')}
                </h3>
              </div>
              <DrawCountdown drawDate={detail.draw_date} status={detail.status} lang={lang} />
            </div>

            {/* Multi-Tier Rewards Card */}
            <div className="bg-white rounded-3xl border border-[#DBEAFE] p-5 shadow-sm space-y-3 flex-1">
              <div className="flex items-center gap-2 border-b border-[#DBEAFE] pb-3">
                <span className="material-symbols-outlined text-[#0284C7] text-lg">emoji_events</span>
                <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#0C4A6E]">
                  {t('rewardsLabel')}
                </h3>
              </div>
              <div className="space-y-2.5">
                {groupRewards(detail.rewards).map((rew, idx) => {
                  const winnerMatches = (detail.winners || []).filter(w => rew.ranks.includes(w.rank) || rew.tiers.includes(w.tier));
                  return (
                    <div
                      key={idx}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                        idx === 0
                          ? 'bg-gradient-to-r from-[#E0F2FE] to-[#F0F9FF] border-[#7DD3FC]'
                          : 'bg-[#F8FBFF] border-[#DBEAFE]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {rew.image ? (
                          <img src={rew.image} alt="" className="w-12 h-12 rounded-xl object-cover shrink-0 border border-[#BAE6FD]" />
                        ) : (
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            idx === 0 ? 'bg-[#0284C7] text-white' : 'bg-[#E0F2FE] text-[#0369A1]'
                          }`}>
                            <span className="material-symbols-outlined text-xl">{getTierIcon(rew.rank || idx + 1)}</span>
                          </div>
                        )}
                        <div className="min-w-0">
                          <span className="text-[10px] font-black uppercase tracking-wider text-[#0284C7]">
                            {groupLabel(rew)}{rew.ranks.length > 1 ? ` · ×${rew.ranks.length}` : ''}
                          </span>
                          <p className="text-sm font-extrabold text-[#0F172A] leading-snug">{rew.title}</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 max-w-[45%]">
                        <p className="text-xs font-black text-[#0C4A6E]">{rew.reward_value}</p>
                        {isCompleted && winnerMatches.length > 0 && (
                          <div className="flex flex-wrap justify-end gap-1 mt-1">
                            {winnerMatches.map(w => (
                              <span key={w.rank} className="inline-flex items-center gap-1 text-[10px] font-mono font-black bg-[#059669] text-white px-2 py-0.5 rounded-md">
                                <span className="material-symbols-outlined text-[11px]">confirmation_number</span>
                                #{String(w.ticket_number).padStart(3, '0')}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <HowToBuyCard lang={lang} compact />
          </div>
        </div>

        {/* Winners Results Banner if Completed */}
        {isCompleted && (
          <div className="bg-gradient-to-r from-[#0C4A6E] to-[#0284C7] rounded-3xl p-6 text-white shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center">
                  <span className="material-symbols-outlined text-2xl text-[#7DD3FC]">workspace_premium</span>
                </div>
                <div>
                  <h2 className="text-xl font-black">Official Drawn Winners</h2>
                  <p className="text-xs text-sky-100">
                    Drawn on {detail.drawn_at ? formatDrawDate(detail.drawn_at) : formatDrawDate(detail.draw_date)}
                  </p>
                </div>
              </div>
              {onWatchDrawSpin && (
                <button
                  type="button"
                  onClick={() => onWatchDrawSpin({
                    lottery_id: detail.id,
                    title: detail.title,
                    total_tickets: detail.total_tickets,
                    winners: detail.winners || []
                  })}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[#0C4A6E] hover:bg-sky-50 font-black text-xs uppercase tracking-wider shadow-md transition-all active:scale-95"
                >
                  <span className="material-symbols-outlined text-sm text-[#0284C7]">casino</span>
                  Watch Winning Spin
                </button>
              )}
            </div>
            {(detail.winners || []).length === 0 ? (
              <p className="text-sm text-sky-100 bg-white/10 rounded-xl p-4">
                This draw closed with 0 confirmed tickets.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {detail.winners.map((w, idx) => (
                  <div key={idx} className="bg-white/10 border border-white/20 rounded-2xl p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[10px] font-extrabold uppercase text-[#7DD3FC]">{w.tier}</p>
                      <p className="text-sm font-extrabold truncate">{w.title}</p>
                      <p className="text-xs text-sky-100 mt-0.5">{w.reward_value}</p>
                      <p className="text-[11px] text-sky-200 mt-1 font-mono">
                        Winner: {w.username ? `${w.username.slice(0, 2)}***` : 'Verified Player'}
                      </p>
                    </div>
                    <div className="bg-white text-[#0C4A6E] font-mono font-black text-lg px-3 py-2 rounded-xl shadow shrink-0">
                      #{String(w.ticket_number).padStart(3, '0')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Interactive Ticket Number Grid (for Open Lotteries) */}
        {detail.status === 'open' && (
          <div className="bg-white rounded-3xl border border-[#DBEAFE] p-5 sm:p-7 shadow-sm space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#DBEAFE] pb-4">
              <div>
                <h2 className="text-xl font-black text-[#0F172A] flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#0EA5E9]">confirmation_number</span>
                  {t('pickYourNumbers')}
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Tap ticket numbers below or use Quick Pick to auto-select available numbers.
                </p>
              </div>

              {/* Quick Pick Controls */}
              {isOpen && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] flex items-center gap-1 mr-1">
                    <span className="material-symbols-outlined text-sm text-[#0EA5E9]">shuffle</span>
                    {t('quickPickTitle')}:
                  </span>
                  {[1, 3, 5].map(n => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => handleQuickPick(n)}
                      className="px-3 py-1.5 bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-xs font-extrabold rounded-xl transition-all active:scale-95"
                    >
                      +{n}
                    </button>
                  ))}
                  {selectedNumbers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedNumbers([])}
                      className="px-3 py-1.5 bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#475569] text-xs font-bold rounded-xl"
                    >
                      {t('clearSelection')}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Search & Legend Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5 text-[#0C4A6E]">
                  <span className="w-3.5 h-3.5 rounded border border-[#BAE6FD] bg-white inline-block" />
                  {t('legendAvailable')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#0284C7]">
                  <span className="w-3.5 h-3.5 rounded bg-[#0EA5E9] inline-block" />
                  {t('legendSelected')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#B45309]">
                  <span className="w-3.5 h-3.5 rounded bg-[#FEF3C7] border border-[#FDE68A] inline-block" />
                  {t('legendPending')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#64748B]">
                  <span className="w-3.5 h-3.5 rounded bg-[#E2E8F0] inline-block" />
                  {t('legendConfirmed')}
                </span>
              </div>

              <div className="flex flex-col xs:flex-row items-stretch xs:items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:flex-initial">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] text-sm">search</span>
                  <input
                    type="number"
                    min="1"
                    max={totalTickets}
                    value={numberSearch}
                    onChange={e => setNumberSearch(e.target.value)}
                    placeholder={t('searchNumberPlaceholder')}
                    className="w-full sm:w-44 pl-9 pr-3 py-2 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-xs font-bold text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setAvailableOnly(v => !v)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all whitespace-nowrap shrink-0 ${
                    availableOnly
                      ? 'bg-[#0284C7] text-white border-[#0284C7]'
                      : 'bg-white text-[#475569] border-[#BAE6FD]'
                  }`}
                >
                  Available Only
                </button>
              </div>
            </div>

            {/* Range Chunk Tabs if > 100 tickets */}
            {ranges.length > 1 && !numberSearch && (
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {ranges.map(r => (
                  <button
                    key={r.start}
                    type="button"
                    onClick={() => setRangeStart(r.start)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold whitespace-nowrap transition-all ${
                      rangeStart === r.start
                        ? 'bg-[#0284C7] text-white shadow-sm'
                        : 'bg-[#F0F7FF] text-[#475569] hover:bg-[#E0F2FE]'
                    }`}
                  >
                    #{String(r.start).padStart(3, '0')} - #{String(r.end).padStart(3, '0')}
                  </button>
                ))}
              </div>
            )}

            {/* Ticket Grid */}
            {!isOpen ? (
              <div className="text-center py-8 bg-[#FEF3C7] border border-[#FDE68A] rounded-2xl text-[#92400E] text-sm font-bold">
                Ticket sales for this draw have closed as the scheduled draw time has arrived.
              </div>
            ) : displayedNumbers.length === 0 ? (
              <div className="text-center py-10 text-sm text-[#64748B] font-semibold">
                No matching available ticket numbers in this range.
              </div>
            ) : (
              <div className="grid grid-cols-4 min-[380px]:grid-cols-5 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12 gap-1.5 sm:gap-2">
                {displayedNumbers.map(num => {
                  const takenStatus = takenMap.get(num);
                  const isSelected = selectedNumbers.includes(num);

                  let btnClass = 'bg-white border-[#BAE6FD] text-[#0C4A6E] hover:border-[#0284C7] hover:bg-[#E0F2FE] cursor-pointer';
                  if (takenStatus === 'confirmed') {
                    btnClass = 'bg-[#E2E8F0] border-[#CBD5E1] text-[#94A3B8] line-through cursor-not-allowed';
                  } else if (takenStatus === 'pending_payment') {
                    btnClass = 'bg-[#FEF3C7] border-[#FDE68A] text-[#B45309] cursor-not-allowed';
                  } else if (isSelected) {
                    btnClass = 'bg-gradient-to-br from-[#0EA5E9] to-[#0284C7] border-[#0284C7] text-white shadow-md scale-[1.03] cursor-pointer';
                  }

                  return (
                    <button
                      key={num}
                      type="button"
                      disabled={Boolean(takenStatus)}
                      onClick={() => toggleNumber(num)}
                      className={`py-2.5 rounded-xl border font-mono font-extrabold text-xs transition-all flex items-center justify-center ${btnClass}`}
                    >
                      #{String(num).padStart(3, '0')}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Sticky Bottom Selection Checkout Bar */}
        {isOpen && selectedNumbers.length > 0 && (
          <div className="fixed bottom-[72px] md:bottom-5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-3xl bg-white/95 backdrop-blur-xl border-2 border-[#0EA5E9] rounded-2xl shadow-2xl p-3 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-2.5 sm:gap-3 animate-in slide-in-from-bottom-4">
            <div className="flex flex-col gap-1 w-full sm:w-auto">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold text-[#0C4A6E]">
                  {selectedNumbers.length} Ticket(s):
                </span>
                <span className="text-sm font-black text-[#0284C7]">
                  ETB {(selectedNumbers.length * parseFloat(detail.ticket_price || 0)).toLocaleString()}
                </span>
              </div>
              <div className="flex flex-wrap gap-1 max-h-12 overflow-y-auto">
                {selectedNumbers.map(n => (
                  <span key={n} className="px-1.5 py-0.5 bg-[#E0F2FE] text-[#0369A1] font-mono font-bold text-[10px] rounded">
                    #{String(n).padStart(3, '0')}
                  </span>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleProceedCheckout}
              className="w-full sm:w-auto px-6 py-3 bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] hover:opacity-95 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-lg shadow-sky-500/25 flex items-center justify-center gap-2 transition-all active:scale-95 shrink-0"
            >
              <span className="material-symbols-outlined text-base">payments</span>
              {t('checkoutBtn')}
            </button>
          </div>
        )}

        {/* Direct Telebirr / CBE Checkout Modal */}
        <TicketCheckoutModal
          isOpen={checkoutOpen}
          onClose={() => setCheckoutOpen(false)}
          lottery={detail}
          selectedNumbers={selectedNumbers}
          currentUser={currentUser}
          lang={lang}
          onSuccess={(res) => {
            setSelectedNumbers([]);
            loadDetail(detail.id);
            if (onOrderSubmitted) onOrderSubmitted(res);
          }}
        />
      </div>
    );
  }

  // ── LOTTERIES BROWSE LIST VIEW ─────────────────────────────────────────────
  const featuredLottery = filter === 'all' && !searchQuery
    ? filteredLotteries.find(l => l.status === 'open')
    : null;
  const gridLotteries = featuredLottery
    ? filteredLotteries.filter(l => l.id !== featuredLottery.id)
    : filteredLotteries;

  return (
    <div className="space-y-8 pb-8">
      {/* Header Banner */}
      <header className="bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#38BDF8] rounded-3xl p-6 sm:p-8 text-white shadow-xl shadow-sky-500/15 relative overflow-hidden">
        <div className="absolute -right-10 -top-10 w-56 h-56 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 bg-white/20 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider mb-3 border border-white/25">
              <span className="material-symbols-outlined text-sm">verified</span>
              <span>ኤፍታህ Official Draw Platform</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight">{t('heroTitle')}</h1>
            <p className="text-sky-50 text-xs sm:text-sm mt-2 leading-relaxed">{t('heroSubtitle')}</p>
          </div>

          <div className="relative w-full md:w-72 shrink-0">
            <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-sky-700 text-lg">search</span>
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={t('searchLotteries')}
              className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white/95 text-[#0F172A] placeholder-[#64748B] text-xs font-bold shadow-md focus:outline-none"
            />
          </div>
        </div>
      </header>

      <HowToBuyCard lang={lang} />

      {/* Filter Tabs (Status + Draw Categories: Home, Car, Cash Jackpot) */}
      <div className="flex gap-2 overflow-x-auto hide-scrollbar pb-1">
        {[
          { id: 'all', label: t('filterAll'), icon: 'apps' },
          { id: 'open', label: t('filterOpen'), icon: 'confirmation_number' },
          { id: 'real_estate', label: t('catHome'), icon: 'home' },
          { id: 'vehicles', label: t('catCar'), icon: 'directions_car' },
          { id: 'cash_jackpot', label: t('catCash'), icon: 'payments' },
          { id: 'completed', label: t('filterCompleted'), icon: 'emoji_events' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setFilter(tab.id)}
            className={`px-3.5 sm:px-4 py-2 rounded-full text-xs font-extrabold uppercase tracking-wider transition-all whitespace-nowrap flex items-center gap-1.5 shrink-0 ${
              filter === tab.id
                ? 'bg-[#0284C7] text-white shadow-md shadow-sky-500/20'
                : 'bg-white border border-[#BAE6FD] text-[#475569] hover:border-[#0EA5E9] hover:text-[#0C4A6E]'
            }`}
          >
            <span className="material-symbols-outlined text-sm">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      {/* Featured Active Lottery */}
      {featuredLottery && (
        <section
          onClick={() => onSelectLottery(featuredLottery.id)}
          className="group cursor-pointer rounded-3xl overflow-hidden border border-[#BAE6FD] bg-white shadow-md card-hover"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-7 relative h-64 lg:h-96 overflow-hidden bg-[#E0F2FE]">
              <LotteryMediaDisplay
                lottery={featuredLottery}
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-900/15 to-transparent" />
              <div className="pointer-events-none absolute top-4 left-4 flex gap-2">
                <span className="px-3 py-1 bg-[#0EA5E9] text-white font-extrabold text-[10px] uppercase tracking-widest rounded-full shadow">
                  FEATURED LOTTERY
                </span>
                <span className="px-3 py-1 bg-[#059669] text-white font-extrabold text-[10px] uppercase tracking-widest rounded-full shadow">
                  {t('openBadge')}
                </span>
              </div>
              <div className="pointer-events-none absolute bottom-5 left-5 right-32 text-white">
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight">{featuredLottery.title}</h2>
                <p className="text-xs sm:text-sm text-sky-100 mt-1 line-clamp-2">{featuredLottery.description}</p>
              </div>
            </div>

            <div className="lg:col-span-5 p-4 sm:p-6 lg:p-7 flex flex-col justify-between bg-[#F8FBFF] border-t lg:border-t-0 lg:border-l border-[#DBEAFE] gap-4 sm:gap-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#64748B]">{t('ticketPriceLabel')}</p>
                    <p className="text-2xl sm:text-3xl font-black text-[#0284C7]">
                      ETB {parseFloat(featuredLottery.ticket_price).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#64748B]">{t('drawDateLabel')}</p>
                    <p className="text-xs font-extrabold text-[#0C4A6E] mt-0.5">{formatDrawDate(featuredLottery.draw_date)}</p>
                  </div>
                </div>

                <DrawCountdown drawDate={featuredLottery.draw_date} status={featuredLottery.status} lang={lang} />

                {/* Top Rewards Preview */}
                <div className="space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#64748B]">{t('rewardsLabel')}</p>
                  {(featuredLottery.rewards || []).slice(0, 3).map((r, i) => (
                    <div key={i} className="flex items-center justify-between bg-white border border-[#DBEAFE] rounded-xl px-3 py-2 text-xs">
                      <span className="flex items-center gap-1.5 font-bold text-[#0F172A] truncate">
                        <span className="material-symbols-outlined text-sm text-[#0EA5E9]">{getTierIcon(r.rank || i + 1)}</span>
                        <span className="text-[#0284C7]">{r.tier}:</span> {r.title}
                      </span>
                      <span className="font-black text-[#0C4A6E] shrink-0 ml-2">{r.reward_value}</span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onSelectLottery(featuredLottery.id); }}
                className="w-full py-3.5 bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] hover:opacity-95 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-lg shadow-sky-500/25 flex items-center justify-center gap-2 transition-all active:scale-95"
              >
                <span className="material-symbols-outlined text-base">confirmation_number</span>
                {t('selectTicketsBtn')}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Lotteries Grid */}
      {filteredLotteries.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-3xl border border-[#DBEAFE]">
          <span className="material-symbols-outlined text-5xl text-[#7DD3FC]">search_off</span>
          <p className="text-[#64748B] text-sm mt-3 font-semibold">{t('noLotteriesFound')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {gridLotteries.map(lot => {
            const isCompleted = lot.status === 'completed';
            const catMeta = getCategoryMeta(lot.category, t);

            return (
              <article
                key={lot.id}
                onClick={() => onSelectLottery(lot.id)}
                className="group flex flex-col bg-white border border-[#DBEAFE] rounded-2xl overflow-hidden cursor-pointer card-hover shadow-sm"
              >
                <div className="relative h-48 overflow-hidden bg-[#E0F2FE]">
                  <LotteryMediaDisplay
                    lottery={lot}
                    compact
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/45 to-transparent" />
                  <div className="pointer-events-none absolute top-3 left-3">
                    <span className="inline-flex items-center gap-1 bg-white/95 text-[#0369A1] px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider shadow">
                      <span className="material-symbols-outlined text-xs text-[#0EA5E9]">{catMeta.icon}</span>
                      {catMeta.label}
                    </span>
                  </div>
                  <div className="pointer-events-none absolute top-3 right-3">
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider shadow ${
                      isCompleted ? 'bg-[#0284C7] text-white' : 'bg-[#059669] text-white'
                    }`}>
                      {isCompleted ? t('completedBadge') : t('openBadge')}
                    </span>
                  </div>
                  <div className="pointer-events-none absolute bottom-3 left-3">
                    <span className="bg-white/95 text-[#0C4A6E] px-3 py-1 rounded-lg text-xs font-black shadow">
                      ETB {parseFloat(lot.ticket_price).toLocaleString()} / Ticket
                    </span>
                  </div>
                </div>

                <div className="p-5 flex flex-col flex-grow gap-3.5">
                  <div>
                    <h3 className="font-extrabold text-base text-[#0F172A] group-hover:text-[#0284C7] transition-colors line-clamp-1">
                      {lot.title}
                    </h3>
                    <p className="text-xs text-[#64748B] line-clamp-2 mt-1">{lot.description}</p>
                  </div>

                  {/* Draw Date + Compact Countdown */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#475569]">
                      <span className="material-symbols-outlined text-sm text-[#0EA5E9]">event</span>
                      {formatDrawDate(lot.draw_date)}
                    </span>
                    <DrawCountdown drawDate={lot.draw_date} status={lot.status} compact lang={lang} />
                  </div>

                  {/* Top Reward Highlight */}
                  {(lot.rewards || []).length > 0 && (
                    <div className="bg-[#F0F7FF] border border-[#BAE6FD] rounded-xl p-2.5 space-y-1">
                      {(lot.rewards || []).slice(0, 2).map((r, i) => (
                        <div key={i} className="flex items-center justify-between text-[11px] gap-2">
                          <span className="flex items-center gap-1 font-bold text-[#0C4A6E] truncate">
                            <span className="material-symbols-outlined text-xs text-[#0284C7]">{getTierIcon(r.rank || i + 1)}</span>
                            {r.tier}: {r.title}
                          </span>
                          <span className="font-black text-[#0284C7] shrink-0">{r.reward_value}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* CTA (Participant numbers intentionally hidden from players) */}
                  <div className="mt-auto space-y-2.5 pt-2">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#64748B]">
                      <span className="inline-flex items-center gap-1 text-[#0369A1]">
                        <span className="material-symbols-outlined text-xs text-[#0EA5E9]">memory</span>
                        Computerized Draw
                      </span>
                      <span>{(lot.rewards || []).length} Prize Tier(s)</span>
                    </div>

                    {isCompleted ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); onSelectLottery(lot.id); }}
                          className="flex-1 py-2.5 rounded-xl font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95 bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1]"
                        >
                          <span className="material-symbols-outlined text-sm">emoji_events</span>
                          {t('viewWinnersBtn')}
                        </button>
                        {onWatchDrawSpin && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onWatchDrawSpin({
                                lottery_id: lot.id,
                                title: lot.title,
                                total_tickets: lot.total_tickets,
                                winners: lot.winners || []
                              });
                            }}
                            className="px-3 py-2.5 rounded-xl font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-1 bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] text-white shadow-sm active:scale-95"
                            title="Watch Winning Spin"
                          >
                            <span className="material-symbols-outlined text-sm">casino</span>
                            Spin
                          </button>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onSelectLottery(lot.id); }}
                        className="w-full py-2.5 rounded-xl font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95 bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] hover:opacity-95 text-white shadow-sm"
                      >
                        <span className="material-symbols-outlined text-sm">confirmation_number</span>
                        {t('selectTicketsBtn')}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Website Trust & How It Works Section */}
      <section className="bg-white border border-[#DBEAFE] rounded-3xl p-5 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DBEAFE] pb-4">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#0284C7]">
              {lang === 'am' ? 'ግልጽ እና አስተማማኝ የዕጣ ሂደት' : 'TRANSPARENT & SECURE PROCESS'}
            </p>
            <h2 className="text-xl sm:text-2xl font-black text-[#0F172A] mt-0.5">
              {lang === 'am' ? 'ኤፍታህ Lottery እንዴት ይሰራል?' : 'How ኤፍታህ Lottery Works'}
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E0F2FE] text-[#0369A1] text-xs font-extrabold self-start">
            <span className="material-symbols-outlined text-sm">verified_user</span>
            {lang === 'am' ? 'የተረጋገጠ ክፍያ እና ዕጣ' : 'Verified Telebirr & CBE Checkout'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {[
            {
              step: '01',
              icon: 'confirmation_number',
              title: lang === 'am' ? 'ዕድለኛ ቁጥሮችን ይምረጡ' : 'Pick Lucky Ticket Numbers',
              desc: lang === 'am'
                ? 'ከቤት፣ ከመኪና ወይም ከ10,000,000 ብር ዕጣዎች ውስጥ የፈለጉትን የቲኬት ቁጥር ይምረጡ።'
                : 'Choose specific ticket numbers or tap Quick Pick across our 10,000,000 Birr, Home, and Car draws.'
            },
            {
              step: '02',
              icon: 'payments',
              title: lang === 'am' ? 'በቴሌብር ወይም CBE ይክፈሉ' : 'Pay Direct via Telebirr / CBE',
              desc: lang === 'am'
                ? 'ክፍያውን ፈጽመው የትራንዛክሽን ቁጥሩን ያስገቡ፤ አስተዳዳሪ ሲያረጋግጥ ቲኬትዎ ይጸድቃል።'
                : 'Transfer directly to our official Telebirr or CBE account and submit your transaction reference number.'
            },
            {
              step: '03',
              icon: 'emoji_events',
              title: lang === 'am' ? 'ቀጥታ ዕጣ እና ሽልማት' : 'Scheduled Cryptographic Draw',
              desc: lang === 'am'
                ? 'የዕጣው ቀን ሲደርስ አሸናፊ ቁጥሮች በይፋ ይወጣሉ፤ በMy Tickets ገጽ ውጤትዎን ይከታተሉ።'
                : 'When the countdown reaches zero, winners are drawn fairly from confirmed tickets and shown in real time.'
            }
          ].map((item) => (
            <div key={item.step} className="bg-[#F8FBFF] border border-[#DBEAFE] rounded-2xl p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#38BDF8] to-[#0284C7] text-white flex items-center justify-center shadow-sm">
                  <span className="material-symbols-outlined text-xl">{item.icon}</span>
                </div>
                <span className="font-mono text-xs font-black text-[#0284C7] bg-[#E0F2FE] px-2.5 py-1 rounded-lg">
                  STEP {item.step}
                </span>
              </div>
              <h3 className="text-sm sm:text-base font-black text-[#0F172A]">{item.title}</h3>
              <p className="text-xs text-[#475569] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* Official Recipient & Support Bar (Visible on Mobile & Desktop) */}
        <div className="bg-[#F0F7FF] border border-[#BAE6FD] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-[#0C4A6E]">
            <span className="material-symbols-outlined text-[#0284C7] text-lg">support_agent</span>
            <span>
              Official Payment Recipient: <strong>ኪሮስ ሀይለስላሴ</strong>
            </span>
          </div>
          <a
            href="tel:0964242412"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#BAE6FD] text-[#0284C7] font-mono font-black text-xs hover:bg-[#E0F2FE] transition-all self-start sm:self-auto"
          >
            <span className="material-symbols-outlined text-sm">call</span>
            0964242412
          </a>
        </div>
      </section>
    </div>
  );
}
