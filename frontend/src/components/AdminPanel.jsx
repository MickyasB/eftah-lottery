import React, { useState, useEffect, useCallback } from 'react';
import MediaUpload from './MediaUpload';
import { apiRequest, subscribeToSync, getEventsUrl, resolveAssetUrl } from '../services/api';
import { getCoverImage } from '../utils/imageHelper';
import { VerdictBadge } from './TicketCheckoutModal';
import { mekelleRewards, MEKELLE_DRAW } from '../utils/eftahPrizes';

function exportToCSV(filename, rows) {
  if (!rows || !rows.length) return alert('No data available to export.');
  const headers = Object.keys(rows[0]);
  const csvContent = [
    headers.join(','),
    ...rows.map(row =>
      headers
        .map(header => {
          const val = row[header] === null || row[header] === undefined ? '' : String(row[header]);
          return `"${val.replace(/"/g, '""')}"`;
        })
        .join(',')
    )
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function StatCard({ label, value, subtext, icon, color }) {
  return (
    <div className="bg-white rounded-2xl border border-[#DBEAFE] p-3.5 sm:p-5 flex items-center gap-3 sm:gap-4 shadow-sm min-w-0">
      <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center ${color} shrink-0 shadow-sm`}>
        <span className="material-symbols-outlined text-white text-lg sm:text-xl">{icon}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-widest text-[#64748B] truncate">{label}</p>
        <p className="text-base sm:text-xl font-black text-[#0F172A] mt-0.5 tracking-tight truncate">{value}</p>
        {subtext && <p className="text-[9px] sm:text-[10px] text-[#64748B] mt-0.5 font-medium truncate">{subtext}</p>}
      </div>
    </div>
  );
}

function Badge({ status }) {
  const map = {
    open: 'bg-[#DCFCE7] text-[#059669]',
    completed: 'bg-[#E0F2FE] text-[#0369A1]',
    cancelled: 'bg-[#F1F5F9] text-[#64748B]',
    pending: 'bg-[#FEF3C7] text-[#B45309]',
    approved: 'bg-[#DCFCE7] text-[#059669]',
    rejected: 'bg-[#FEE2E2] text-[#DC2626]',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${map[status] || 'bg-slate-100 text-slate-600'}`}>
      {status?.replace(/_/g, ' ')}
    </span>
  );
}

function ConfirmModal({ title, message, onConfirm, onCancel, danger }) {
  return (
    <div className="fixed inset-0 z-[350] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl shadow-2xl p-6 sm:p-8 max-w-md w-full border border-[#BAE6FD] flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-100 text-red-600' : 'bg-[#E0F2FE] text-[#0284C7]'}`}>
            <span className="material-symbols-outlined text-2xl">{danger ? 'warning' : 'casino'}</span>
          </div>
          <h2 className="text-lg font-extrabold text-[#0F172A]">{title}</h2>
        </div>
        <p className="text-[#475569] text-sm leading-relaxed">{message}</p>
        <div className="flex gap-3 justify-end">
          <button onClick={onCancel} className="px-5 py-2.5 rounded-xl border border-[#BAE6FD] text-[#475569] font-bold text-xs hover:bg-[#F0F7FF]">
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className={`px-5 py-2.5 rounded-xl text-white font-bold text-xs ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-[#0284C7] hover:bg-[#0369A1]'}`}
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Winners Info Modal ───────────────────────────────────────────────────────
function WinnersModal({ lottery, onClose }) {
  if (!lottery) return null;
  const winners = lottery.winners || [];
  return (
    <div className="fixed inset-0 z-[350] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl shadow-2xl p-6 sm:p-7 max-w-xl w-full border border-[#BAE6FD] flex flex-col gap-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#DBEAFE] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center">
              <span className="material-symbols-outlined text-xl">emoji_events</span>
            </div>
            <div>
              <h2 className="text-lg font-black text-[#0F172A]">Drawn Lottery Winners</h2>
              <p className="text-xs text-[#64748B]">{lottery.title}</p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-[#F0F7FF] flex items-center justify-center hover:bg-[#E0F2FE]">
            <span className="material-symbols-outlined text-sm text-[#475569]">close</span>
          </button>
        </div>

        {winners.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#64748B] font-semibold">
            No winners drawn (0 confirmed paid tickets at draw time).
          </div>
        ) : (
          <div className="space-y-3">
            {winners.map((w, idx) => (
              <div key={idx} className="bg-[#F8FBFF] border border-[#BAE6FD] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-[#0284C7] text-white">
                      {w.tier}
                    </span>
                    <span className="font-mono font-black text-sm text-[#0C4A6E]">
                      Ticket #{String(w.ticket_number).padStart(3, '0')}
                    </span>
                  </div>
                  <p className="text-sm font-extrabold text-[#0F172A]">{w.title} ({w.reward_value})</p>
                  <p className="text-xs text-[#475569]">
                    Winner: <strong>{w.username}</strong> · {w.email} · <span className="font-mono">{w.phone_number || 'N/A'}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {w.phone_number && (
                    <a
                      href={`tel:${w.phone_number}`}
                      className="inline-flex items-center gap-1 px-3 py-2 bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold rounded-xl shadow-sm"
                    >
                      <span className="material-symbols-outlined text-sm">call</span>
                      Call
                    </a>
                  )}
                  {w.email && (
                    <a
                      href={`mailto:${w.email}`}
                      className="inline-flex items-center gap-1 px-3 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold rounded-xl shadow-sm"
                    >
                      <span className="material-symbols-outlined text-sm">mail</span>
                      Email
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Tab 1: Verify Ticket Payments (Telebirr & CBE Split + Sums + CSV Export) ─
function OrdersVerificationTab({ adminId }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actioningId, setActioningId] = useState(null);
  const [noteMap, setNoteMap] = useState({});
  const [methodTab, setMethodTab] = useState('telebirr'); // 'telebirr' | 'cbe'

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/api/admin/orders');
      setOrders(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  }, [adminId]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  const handleApprove = async (id) => {
    setActioningId(id);
    try {
      await apiRequest(`/api/admin/orders/${id}/approve`, {
        method: 'PUT',
        body: JSON.stringify({ admin_note: noteMap[id] || 'Payment verified and tickets confirmed' })
      });
      fetchOrders();
    } catch (err) {
      alert(err.message);
    } finally {
      setActioningId(null);
    }
  };

  const handleReject = async (id) => {
    setActioningId(id);
    try {
      await apiRequest(`/api/admin/orders/${id}/reject`, {
        method: 'PUT',
        body: JSON.stringify({ admin_note: noteMap[id] || 'Transaction reference could not be verified' })
      });
      fetchOrders();
    } catch (err) {
      alert(err.message);
    } finally {
      setActioningId(null);
    }
  };

  const handleRecheck = async (id) => {
    setActioningId(id);
    try {
      await apiRequest(`/api/admin/orders/${id}/recheck`, { method: 'POST', body: JSON.stringify({}) });
      fetchOrders();
    } catch (err) {
      alert(err.message);
    } finally {
      setActioningId(null);
    }
  };

  // Date boundaries
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const weekRef = new Date();
  weekRef.setDate(weekRef.getDate() - weekRef.getDay());
  weekRef.setHours(0, 0, 0, 0);
  const startOfWeek = weekRef.getTime();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  const computeSums = (method) => {
    const approved = orders.filter(o => (o.payment_method || 'telebirr').toLowerCase() === method && o.status === 'approved');
    const daily = approved.filter(o => new Date(o.created_at).getTime() >= startOfDay).reduce((s, o) => s + parseFloat(o.total_amount || 0), 0);
    const weekly = approved.filter(o => new Date(o.created_at).getTime() >= startOfWeek).reduce((s, o) => s + parseFloat(o.total_amount || 0), 0);
    const monthly = approved.filter(o => new Date(o.created_at).getTime() >= startOfMonth).reduce((s, o) => s + parseFloat(o.total_amount || 0), 0);
    const total = approved.reduce((s, o) => s + parseFloat(o.total_amount || 0), 0);
    return { daily, weekly, monthly, total };
  };

  const currentSums = computeSums(methodTab);
  const overallTotal = orders.filter(o => o.status === 'approved').reduce((s, o) => s + parseFloat(o.total_amount || 0), 0);

  const filtered = orders.filter(o => (o.payment_method || 'telebirr').toLowerCase() === methodTab);
  const pendingOrders = filtered.filter(o => o.status === 'pending');
  const processedOrders = filtered.filter(o => o.status !== 'pending');

  const handleExportCSV = () => {
    const rows = filtered.map(o => ({
      'Order ID': o.id,
      'Buyer': o.user?.username || `User #${o.user_id}`,
      'Phone': o.user?.phone_number || 'N/A',
      'Lottery': o.lottery?.title || `Lottery #${o.lottery_id}`,
      'Ticket Numbers': (o.ticket_numbers || []).map(n => `#${n}`).join(' '),
      'Ticket Count': o.ticket_count,
      'Amount (ETB)': parseFloat(o.total_amount || 0).toFixed(2),
      'Method': (o.payment_method || 'telebirr').toUpperCase(),
      'Reference Number': o.reference_number,
      'Status': o.status.toUpperCase(),
      'Submitted': new Date(o.created_at).toLocaleString(),
      'Reviewed': o.reviewed_at ? new Date(o.reviewed_at).toLocaleString() : 'N/A',
      'Admin Note': o.admin_note || ''
    }));
    exportToCSV(`EftahLottery_Payments_${methodTab.toUpperCase()}.csv`, rows);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <span className="material-symbols-outlined text-4xl text-[#0EA5E9] animate-spin">progress_activity</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-7 animate-in fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-[#0F172A]">Ticket Payment Verification</h2>
          <p className="text-xs sm:text-sm text-[#64748B]">
            Verify Telebirr and CBE transfers to confirm reserved lottery tickets
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-[#059669] hover:bg-[#047857] text-white font-bold text-xs rounded-xl shadow-sm transition-all"
          >
            <span className="material-symbols-outlined text-sm">download</span>
            Export {methodTab.toUpperCase()} CSV
          </button>
          <button
            onClick={fetchOrders}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] font-bold text-xs rounded-xl"
          >
            <span className="material-symbols-outlined text-sm">refresh</span>
            Refresh
          </button>
        </div>
      </div>

      {/* Sums Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <StatCard label={`${methodTab.toUpperCase()} Daily`} value={`ETB ${currentSums.daily.toLocaleString()}`} subtext="Approved Today" icon="today" color="bg-[#0EA5E9]" />
        <StatCard label={`${methodTab.toUpperCase()} Weekly`} value={`ETB ${currentSums.weekly.toLocaleString()}`} subtext="This Week" icon="date_range" color="bg-[#2563EB]" />
        <StatCard label={`${methodTab.toUpperCase()} Monthly`} value={`ETB ${currentSums.monthly.toLocaleString()}`} subtext="This Month" icon="calendar_month" color="bg-[#059669]" />
        <StatCard label={`${methodTab.toUpperCase()} Total`} value={`ETB ${currentSums.total.toLocaleString()}`} subtext="All-Time" icon="account_balance" color="bg-[#0284C7]" />
        <StatCard label="Combined Total" value={`ETB ${overallTotal.toLocaleString()}`} subtext="Telebirr + CBE" icon="payments" color="bg-[#0C4A6E]" />
      </div>

      {/* Telebirr vs CBE Split Switcher */}
      <div className="flex flex-wrap gap-2 sm:gap-3 border-b border-[#DBEAFE] pb-3">
        <button
          onClick={() => setMethodTab('telebirr')}
          className={`flex items-center gap-2 px-5 py-3 rounded-2xl text-xs sm:text-sm font-extrabold transition-all ${
            methodTab === 'telebirr'
              ? 'bg-[#0EA5E9] text-white shadow-md shadow-sky-500/20'
              : 'bg-white border border-[#BAE6FD] text-[#475569] hover:text-[#0C4A6E]'
          }`}
        >
          <span className="material-symbols-outlined text-lg">phone_iphone</span>
          Telebirr Payments ({orders.filter(o => (o.payment_method || 'telebirr') === 'telebirr').length})
        </button>
        <button
          onClick={() => setMethodTab('cbe')}
          className={`flex items-center gap-2 px-5 py-3 rounded-2xl text-xs sm:text-sm font-extrabold transition-all ${
            methodTab === 'cbe'
              ? 'bg-[#2563EB] text-white shadow-md shadow-blue-500/20'
              : 'bg-white border border-[#BAE6FD] text-[#475569] hover:text-[#0C4A6E]'
          }`}
        >
          <span className="material-symbols-outlined text-lg">account_balance</span>
          CBE Bank Payments ({orders.filter(o => o.payment_method === 'cbe').length})
        </button>
      </div>

      {/* Pending Verification List */}
      <div className="space-y-4">
        <h3 className="font-extrabold text-sm sm:text-base text-[#0F172A] flex items-center gap-2">
          <span className="material-symbols-outlined text-[#D97706]">pending_actions</span>
          Pending {methodTab.toUpperCase()} Verification ({pendingOrders.length})
        </h3>

        {pendingOrders.length === 0 ? (
          <div className="text-center py-10 bg-white rounded-2xl border border-[#DBEAFE] flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-4xl text-[#7DD3FC]">check_circle</span>
            <p className="text-[#64748B] font-semibold text-xs">No pending {methodTab.toUpperCase()} ticket payments.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {pendingOrders.map(o => (
              <div key={o.id} className="bg-white border border-[#BAE6FD] rounded-2xl p-5 shadow-sm flex flex-col lg:flex-row gap-5 justify-between items-start lg:items-center">
                <div className="flex gap-4 items-start flex-1 min-w-0">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                    methodTab === 'telebirr' ? 'bg-[#E0F2FE] text-[#0284C7]' : 'bg-[#DBEAFE] text-[#2563EB]'
                  }`}>
                    <span className="material-symbols-outlined text-xl">{methodTab === 'telebirr' ? 'phone_iphone' : 'account_balance'}</span>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-xl font-black text-[#0F172A]">ETB {parseFloat(o.total_amount).toLocaleString()}</span>
                      <Badge status={o.status} />
                      <span className="text-xs font-extrabold text-[#0284C7]">{o.lottery?.title || `Lottery #${o.lottery_id}`}</span>
                    </div>
                    <p className="text-xs font-mono font-extrabold text-[#0369A1]">Ref #: {o.reference_number}</p>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {(o.ticket_numbers || []).map(num => (
                        <span key={num} className="px-2 py-0.5 bg-[#F0F7FF] border border-[#BAE6FD] text-[#0C4A6E] rounded font-mono font-bold text-[11px]">
                          #{String(num).padStart(3, '0')}
                        </span>
                      ))}
                    </div>
                    <p className="text-xs text-[#475569] pt-1">
                      Buyer: <strong>{o.user?.username || `User #${o.user_id}`}</strong> ({o.user?.phone_number || 'No phone'})
                      {o.user?.phone_number && (
                        <a href={`tel:${o.user.phone_number}`} className="ml-2 text-[#0284C7] font-bold hover:underline inline-flex items-center gap-0.5">
                          <span className="material-symbols-outlined text-xs">call</span> Call
                        </a>
                      )}
                    </p>
                    <p className="text-[10px] text-[#64748B]">Submitted: {new Date(o.created_at).toLocaleString()}{o.source === 'telegram' ? ' · via Telegram' : ''}</p>

                    {o.verification && (
                      <div className="mt-1.5 bg-[#F8FBFF] border border-[#DBEAFE] rounded-xl px-3 py-2 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#64748B]">Receipt auto-check</span>
                          <VerdictBadge verdict={o.verification.verdict} t={(k) => ({ vVerified: 'Confirmed with bank', vMatched: 'Receipt matches', vNeedsReview: 'Needs review', vMismatch: 'Mismatch', vDuplicate: 'Duplicate', vUnreadable: 'Unreadable' }[k] || k)} />
                        </div>
                        <p className="text-[11px] text-[#334155]">
                          Read: <strong>{o.verification.amount_read != null ? `ETB ${o.verification.amount_read}` : '—'}</strong>
                          {' · '}Receiver: <strong>{o.verification.receiver_ok === true ? 'OK' : o.verification.receiver_ok === false ? 'WRONG' : '?'}</strong>
                          {' · '}Ref: <strong className="font-mono">{o.verification.reference || '—'}</strong>
                          {' · '}Bank: <strong>{o.verification.online?.found ? 'confirmed' : o.verification.online?.checked ? 'not found' : 'not reached'}</strong>
                        </p>
                        {(o.verification.notes || []).map((n, i) => <p key={i} className="text-[11px] text-[#B45309]">• {n}</p>)}
                      </div>
                    )}

                    {o.proof_image && (
                      <div className="flex items-center gap-3 mt-1">
                        <a href={resolveAssetUrl(o.proof_image)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-[#0284C7] hover:underline">
                          <span className="material-symbols-outlined text-sm">image</span> View Payment Receipt
                        </a>
                        <button type="button" onClick={() => handleRecheck(o.id)} disabled={actioningId === o.id} className="inline-flex items-center gap-1 text-xs font-bold text-[#0369A1] hover:underline disabled:opacity-50">
                          <span className="material-symbols-outlined text-sm">document_scanner</span> Re-check receipt
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
                  <input
                    type="text"
                    placeholder="Admin note (optional)..."
                    value={noteMap[o.id] || ''}
                    onChange={e => setNoteMap({ ...noteMap, [o.id]: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-xs font-medium text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleApprove(o.id)}
                      disabled={actioningId === o.id}
                      className="flex-1 sm:flex-initial px-4 py-2.5 bg-[#059669] hover:bg-[#047857] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 disabled:opacity-50 shadow-sm"
                    >
                      <span className="material-symbols-outlined text-sm">check_circle</span>
                      Approve &amp; Confirm
                    </button>
                    <button
                      onClick={() => handleReject(o.id)}
                      disabled={actioningId === o.id}
                      className="flex-1 sm:flex-initial px-3 py-2.5 border border-red-200 text-red-600 hover:bg-red-50 font-bold text-xs rounded-xl flex items-center justify-center gap-1"
                    >
                      <span className="material-symbols-outlined text-sm">cancel</span>
                      Reject
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Processed History Table */}
      <div className="bg-white rounded-2xl border border-[#DBEAFE] shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DBEAFE] flex items-center justify-between">
          <h3 className="font-extrabold text-[#0F172A]">
            Processed {methodTab.toUpperCase()} History ({processedOrders.length})
          </h3>
        </div>
        {processedOrders.length === 0 ? (
          <div className="text-center py-10 text-[#64748B] text-xs font-semibold">
            No processed {methodTab.toUpperCase()} payments yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-[#F0F7FF]">
                <tr>
                  {['Buyer', 'Lottery & Tickets', 'Amount', 'Reference #', 'Status', 'Date', 'Note'].map(h => (
                    <th key={h} className="px-4 py-3 text-[10px] font-extrabold uppercase tracking-widest text-[#64748B]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBEAFE]">
                {processedOrders.map(o => (
                  <tr key={o.id} className="hover:bg-[#F8FBFF]">
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#0F172A] text-xs">{o.user?.username || `User #${o.user_id}`}</p>
                      <p className="text-[10px] text-[#64748B] font-mono">{o.user?.phone_number || 'N/A'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-xs text-[#0C4A6E]">{o.lottery?.title || `#${o.lottery_id}`}</p>
                      <p className="text-[10px] font-mono text-[#64748B]">{(o.ticket_numbers || []).map(n => `#${n}`).join(', ')}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-extrabold text-[#059669]">ETB {parseFloat(o.total_amount).toLocaleString()}</td>
                    <td className="px-4 py-3 text-xs font-mono font-bold text-[#0284C7]">{o.reference_number}</td>
                    <td className="px-4 py-3"><Badge status={o.status} /></td>
                    <td className="px-4 py-3 text-[11px] text-[#64748B]">{o.reviewed_at ? new Date(o.reviewed_at).toLocaleString() : '-'}</td>
                    <td className="px-4 py-3 text-xs text-[#64748B]">{o.admin_note || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Tab 2: Post New Lottery (with Draw Date & Multi-Tier Rewards) ────────────
function PostLotteryTab({ adminId, onRefresh }) {
  const defaultDrawIso = () => {
    const d = new Date(Date.now() + 7 * 86400000);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  };

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'cash_jackpot',
    ticket_price: '100',
    total_tickets: '100',
    draw_date: defaultDrawIso()
  });

  const [rewards, setRewards] = useState([
    { rank: 1, tier: '1st Prize', title: 'Grand Cash Jackpot', reward_value: '10,000,000 Birr' },
    { rank: 2, tier: '2nd Prize', title: 'Modern Luxury Villa Home', reward_value: 'Luxury Home' },
    { rank: 3, tier: '3rd Prize', title: 'Brand New 2026 SUV Car', reward_value: 'Luxury Car' }
  ]);

  const [mediaUrls, setMediaUrls] = useState([]);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(null);
  const [error, setError] = useState(null);

  const categories = [
    { id: 'cash_jackpot', label: 'Cash Jackpot', icon: 'payments' },
    { id: 'real_estate', label: 'Home & Villa', icon: 'home' },
    { id: 'vehicles', label: 'Car & Vehicle', icon: 'directions_car' },
    { id: 'electronics', label: 'Tech & Phones', icon: 'devices' },
    { id: 'gold_luxury', label: 'Gold & Luxury', icon: 'diamond' }
  ];

  const applyDrawTemplate = (type) => {
    if (type === 'mekelle') {
      // Ticket price, ticket count and draw date stay as you enter them
      setForm(f => ({
        ...f,
        category: MEKELLE_DRAW.category,
        title: MEKELLE_DRAW.title,
        description: MEKELLE_DRAW.description
      }));
      setRewards(mekelleRewards());
      setMediaUrls(MEKELLE_DRAW.media_urls);
      return;
    }
    if (type === 'home') {
      setForm(f => ({
        ...f,
        category: 'real_estate',
        title: 'ኤፍታህ Modern Dream Home Draw',
        description: 'Win a modern luxury home plus furnishing cash prizes. Choose your lucky numbers before draw time.',
        ticket_price: '200',
        total_tickets: '250'
      }));
      setRewards([
        { rank: 1, tier: '1st Prize', title: 'Modern Family Villa Home', reward_value: 'Luxury Home' },
        { rank: 2, tier: '2nd Prize', title: 'Home Furnishing Bonus', reward_value: '1,000,000 Birr' }
      ]);
    } else if (type === 'car') {
      setForm(f => ({
        ...f,
        category: 'vehicles',
        title: 'ኤፍታህ Brand New Car Draw',
        description: 'Official automotive lottery draw with brand new vehicles and cash prizes.',
        ticket_price: '150',
        total_tickets: '150'
      }));
      setRewards([
        { rank: 1, tier: '1st Prize', title: 'Brand New 2026 SUV Car', reward_value: 'Luxury Car' },
        { rank: 2, tier: '2nd Prize', title: 'City Sedan Car', reward_value: 'Compact Car' }
      ]);
    } else {
      setForm(f => ({
        ...f,
        category: 'cash_jackpot',
        title: 'ኤፍታህ 10,000,000 Birr Mega Draw',
        description: 'Grand national cash jackpot draw with multi-tier prizes.',
        ticket_price: '100',
        total_tickets: '200'
      }));
      setRewards([
        { rank: 1, tier: '1st Prize', title: 'Grand Cash Jackpot', reward_value: '10,000,000 Birr' },
        { rank: 2, tier: '2nd Prize', title: 'Modern Luxury Home', reward_value: 'Luxury Home' },
        { rank: 3, tier: '3rd Prize', title: 'Brand New SUV Car', reward_value: 'Luxury Car' }
      ]);
    }
  };

  const handleAddReward = () => {
    const nextRank = rewards.length + 1;
    const suffix = nextRank === 1 ? 'st' : nextRank === 2 ? 'nd' : nextRank === 3 ? 'rd' : 'th';
    setRewards(prev => [
      ...prev,
      { rank: nextRank, tier: `${nextRank}${suffix} Prize`, title: '', reward_value: '' }
    ]);
  };

  const handleRemoveReward = (idx) => {
    if (rewards.length <= 1) return;
    setRewards(prev => prev.filter((_, i) => i !== idx).map((r, i) => ({ ...r, rank: i + 1 })));
  };

  const handleRewardChange = (idx, field, val) => {
    setRewards(prev => prev.map((r, i) => i === idx ? { ...r, [field]: val } : r));
  };

  const setPresetDays = (days) => {
    const d = new Date(Date.now() + days * 86400000);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    setForm(f => ({ ...f, draw_date: d.toISOString().slice(0, 16) }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const validRewards = rewards.filter(r => r.tier.trim() && r.title.trim() && r.reward_value.trim());
    if (validRewards.length === 0) {
      setError('Please complete at least 1 reward prize tier (tier, reward title, and reward value).');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ...form,
        ticket_price: parseFloat(form.ticket_price),
        total_tickets: parseInt(form.total_tickets, 10),
        draw_date: new Date(form.draw_date).toISOString(),
        rewards: validRewards,
        media_urls: mediaUrls,
        image_url: mediaUrls[0] || ''
      };

      const res = await apiRequest('/api/admin/lotteries', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      setSuccess(`Lottery "${res.lottery?.title}" posted and live for ticket sales!`);
      setForm({
        title: '',
        description: '',
        category: 'cash_jackpot',
        ticket_price: '100',
        total_tickets: '100',
        draw_date: defaultDrawIso()
      });
      setMediaUrls([]);
      if (onRefresh) onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl flex flex-col gap-6 animate-in fade-in">
      <div>
        <h2 className="text-2xl font-black text-[#0F172A]">Post New ኤፍታህ Lottery</h2>
        <p className="text-xs sm:text-sm text-[#64748B]">
          Configure lottery schedule draw date, ticket quantity, pricing, and multi-tier rewards.
        </p>
      </div>

      {success && (
        <div className="flex items-center gap-3 bg-[#DCFCE7] border border-[#86EFAC] rounded-2xl px-4 py-3 text-sm font-bold text-[#15803D]">
          <span className="material-symbols-outlined">check_circle</span>
          <span>{success}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-2xl px-4 py-3 text-sm font-bold text-red-600">
          <span className="material-symbols-outlined">error</span>
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white border border-[#DBEAFE] rounded-3xl p-4 sm:p-7 flex flex-col gap-5 shadow-sm">
        {/* Quick Draw Presets */}
        <div className="flex flex-col gap-2">
          <label className="text-xs font-extrabold uppercase tracking-wider text-[#475569]">Quick Draw Presets</label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => applyDrawTemplate('mekelle')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold"
            >
              <span className="material-symbols-outlined text-sm">emoji_events</span>
              ኤፍታህ መቐለ — 40 ሽልማታት
            </button>
            <button
              type="button"
              onClick={() => applyDrawTemplate('cash')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-xs font-bold"
            >
              <span className="material-symbols-outlined text-sm">payments</span>
              10,000,000 Birr Draw
            </button>
            <button
              type="button"
              onClick={() => applyDrawTemplate('home')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-xs font-bold"
            >
              <span className="material-symbols-outlined text-sm">home</span>
              Home Draw
            </button>
            <button
              type="button"
              onClick={() => applyDrawTemplate('car')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-xs font-bold"
            >
              <span className="material-symbols-outlined text-sm">directions_car</span>
              Car Draw
            </button>
          </div>
        </div>

        {/* Category Selector */}
        <div className="flex flex-col gap-2">
          <label className="text-xs font-extrabold uppercase tracking-wider text-[#475569]">Lottery Category</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
            {categories.map(cat => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setForm(f => ({ ...f, category: cat.id }))}
                className={`flex flex-col items-center justify-center p-3 rounded-xl border text-xs font-bold transition-all gap-1 ${
                  form.category === cat.id
                    ? 'bg-[#0EA5E9] text-white border-[#0EA5E9] shadow-md shadow-sky-500/20'
                    : 'bg-[#F8FBFF] text-[#475569] border-[#BAE6FD] hover:border-[#0284C7]'
                }`}
              >
                <span className="material-symbols-outlined text-lg">{cat.icon}</span>
                <span className="text-[10px]">{cat.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Title & Description */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold text-[#0F172A]">Lottery Title *</label>
          <input
            required
            value={form.title}
            onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
            placeholder="e.g. ኤፍታህ Meskel Special Cash Lottery"
            className="px-4 py-3 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold text-[#0F172A]">Description *</label>
          <textarea
            required
            rows={3}
            value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            placeholder="Describe the lottery rules, draw schedule, and rewards..."
            className="px-4 py-3 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm text-[#0F172A] focus:outline-none focus:border-[#0284C7] resize-none"
          />
        </div>

        {/* Draw Date + Price + Total Tickets */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-[#0F172A]">Draw Date &amp; Time *</label>
            <input
              required
              type="datetime-local"
              value={form.draw_date}
              onChange={e => setForm(f => ({ ...f, draw_date: e.target.value }))}
              className="px-3.5 py-3 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-xs font-bold text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
            />
            <div className="flex gap-1.5 pt-1">
              {[1, 3, 7, 14].map(d => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setPresetDays(d)}
                  className="px-2 py-0.5 bg-[#E0F2FE] text-[#0369A1] text-[10px] font-bold rounded hover:bg-[#BAE6FD]"
                >
                  +{d}d
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-[#0F172A]">Ticket Price (ETB) *</label>
            <input
              required
              type="number"
              min="1"
              step="1"
              value={form.ticket_price}
              onChange={e => setForm(f => ({ ...f, ticket_price: e.target.value }))}
              className="px-4 py-3 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-bold text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-[#0F172A]">Total Tickets (1 - N) *</label>
            <input
              required
              type="number"
              min="2"
              max="5000"
              value={form.total_tickets}
              onChange={e => setForm(f => ({ ...f, total_tickets: e.target.value }))}
              className="px-4 py-3 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-bold text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
            />
          </div>
        </div>

        {/* Multi-Tier Rewards Builder */}
        <div className="bg-[#F0F7FF] border border-[#BAE6FD] rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[#0284C7]">emoji_events</span>
              <h3 className="text-sm font-extrabold text-[#0C4A6E]">Lottery Rewards &amp; Prize Tiers *</h3>
            </div>
            <button
              type="button"
              onClick={handleAddReward}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold rounded-xl transition-all"
            >
              <span className="material-symbols-outlined text-sm">add</span>
              Add Prize Tier
            </button>
          </div>

          <div className="space-y-2.5">
            {rewards.map((rew, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 bg-white p-3 rounded-xl border border-[#DBEAFE] items-center">
                <div className="sm:col-span-3">
                  <input
                    required
                    value={rew.tier}
                    onChange={e => handleRewardChange(idx, 'tier', e.target.value)}
                    placeholder="1st Prize"
                    className="w-full px-3 py-2 rounded-lg border border-[#BAE6FD] bg-[#F8FBFF] text-xs font-extrabold text-[#0284C7]"
                  />
                </div>
                <div className="sm:col-span-5">
                  <input
                    required
                    value={rew.title}
                    onChange={e => handleRewardChange(idx, 'title', e.target.value)}
                    placeholder="Reward Title (e.g. Grand Jackpot)"
                    className="w-full px-3 py-2 rounded-lg border border-[#BAE6FD] bg-[#F8FBFF] text-xs font-bold text-[#0F172A]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <input
                    required
                    value={rew.reward_value}
                    onChange={e => handleRewardChange(idx, 'reward_value', e.target.value)}
                    placeholder="ETB 100,000"
                    className="w-full px-3 py-2 rounded-lg border border-[#BAE6FD] bg-[#F8FBFF] text-xs font-bold text-[#059669]"
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={rewards.length <= 1}
                    onClick={() => handleRemoveReward(idx)}
                    className="w-8 h-8 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 disabled:opacity-30 flex items-center justify-center"
                    title="Remove Tier"
                  >
                    <span className="material-symbols-outlined text-sm">delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Media Banner / Video Upload */}
        <MediaUpload
          label="Lottery Banner Video or Prize Image (Optional — computerized draw graphic auto-applied)"
          maxFiles={3}
          allowVideo={true}
          onUploadComplete={setMediaUrls}
        />

        {form.ticket_price && form.total_tickets && (
          <div className="bg-[#E0F2FE] border border-[#7DD3FC] rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs font-bold text-[#0369A1]">
            <span className="material-symbols-outlined text-base">analytics</span>
            <span>
              Maximum Ticket Sales Revenue: <strong>ETB {(parseFloat(form.ticket_price || 0) * parseInt(form.total_tickets || 0, 10)).toLocaleString()}</strong>
            </span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] hover:opacity-95 disabled:opacity-50 text-white font-black text-sm uppercase tracking-wider rounded-xl shadow-lg shadow-sky-500/25 flex items-center justify-center gap-2 transition-all active:scale-95"
        >
          {loading ? <span className="material-symbols-outlined animate-spin text-base">progress_activity</span> : <span className="material-symbols-outlined text-base">publish</span>}
          {loading ? 'Publishing Lottery...' : 'Publish Lottery Now'}
        </button>
      </form>
    </div>
  );
}

// ─── Tab 3: Lotteries & Draws Management ──────────────────────────────────────
function LotteriesOverviewTab({ adminId, onRefreshFeed, onWatchDrawSpin }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [drawTarget, setDrawTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [winnersTarget, setWinnersTarget] = useState(null);
  const [editDateTarget, setEditDateTarget] = useState(null);
  const [newDrawDate, setNewDrawDate] = useState('');
  const [bannerMsg, setBannerMsg] = useState(null);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/admin/overview');
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [adminId]);

  useEffect(() => { fetchOverview(); }, [fetchOverview]);

  const showBanner = (type, text) => {
    setBannerMsg({ type, text });
    setTimeout(() => setBannerMsg(null), 5000);
  };

  const handleDrawNow = async () => {
    if (!drawTarget) return;
    try {
      const res = await apiRequest(`/api/admin/lotteries/${drawTarget.id}/draw`, {
        method: 'POST'
      });
      setDrawTarget(null);
      showBanner('success', res.message || 'Official lottery winners drawn!');
      fetchOverview();
      if (onRefreshFeed) onRefreshFeed();
    } catch (err) {
      setDrawTarget(null);
      showBanner('error', err.message);
    }
  };

  const handleCancelLottery = async () => {
    if (!cancelTarget) return;
    try {
      await apiRequest(`/api/admin/lotteries/${cancelTarget.id}`, {
        method: 'DELETE'
      });
      setCancelTarget(null);
      showBanner('success', 'Lottery cancelled.');
      fetchOverview();
      if (onRefreshFeed) onRefreshFeed();
    } catch (err) {
      setCancelTarget(null);
      showBanner('error', err.message);
    }
  };

  const handleSaveDrawDate = async () => {
    if (!editDateTarget || !newDrawDate) return;
    try {
      await apiRequest(`/api/admin/lotteries/${editDateTarget.id}`, {
        method: 'PUT',
        body: JSON.stringify({ draw_date: new Date(newDrawDate).toISOString() })
      });
      setEditDateTarget(null);
      showBanner('success', 'Draw date updated successfully.');
      fetchOverview();
      if (onRefreshFeed) onRefreshFeed();
    } catch (err) {
      showBanner('error', err.message);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <span className="material-symbols-outlined text-4xl text-[#0EA5E9] animate-spin">progress_activity</span>
      </div>
    );
  }
  if (!data) return null;

  const { stats, lotteries } = data;

  return (
    <div className="flex flex-col gap-7 animate-in fade-in">
      {drawTarget && (
        <ConfirmModal
          title="Execute Official Lottery Draw"
          message={`Run the cryptographic winner draw for "${drawTarget.title}" right now using its ${drawTarget.confirmed_count} confirmed paid ticket(s)?`}
          onConfirm={handleDrawNow}
          onCancel={() => setDrawTarget(null)}
        />
      )}

      {cancelTarget && (
        <ConfirmModal
          danger
          title="Cancel Lottery"
          message={`Cancel "${cancelTarget.title}"? This will close ticket sales and mark the lottery cancelled.`}
          onConfirm={handleCancelLottery}
          onCancel={() => setCancelTarget(null)}
        />
      )}

      {winnersTarget && (
        <WinnersModal lottery={winnersTarget} onClose={() => setWinnersTarget(null)} />
      )}

      {editDateTarget && (
        <div className="fixed inset-0 z-[350] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-[#BAE6FD] shadow-2xl space-y-4">
            <h3 className="text-lg font-extrabold text-[#0F172A]">Reschedule Draw Date</h3>
            <p className="text-xs text-[#64748B]">Update draw date &amp; time for <strong>{editDateTarget.title}</strong></p>
            <input
              type="datetime-local"
              value={newDrawDate}
              onChange={e => setNewDrawDate(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-bold text-[#0F172A]"
            />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setEditDateTarget(null)} className="px-4 py-2 rounded-xl border border-[#BAE6FD] text-xs font-bold text-[#64748B]">Cancel</button>
              <button onClick={handleSaveDrawDate} className="px-4 py-2 rounded-xl bg-[#0284C7] text-white text-xs font-bold">Save New Date</button>
            </div>
          </div>
        </div>
      )}

      {bannerMsg && (
        <div className={`px-4 py-3 rounded-2xl border text-sm font-bold flex items-center gap-2 ${
          bannerMsg.type === 'success' ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]' : 'bg-red-50 border-red-200 text-red-600'
        }`}>
          <span className="material-symbols-outlined text-lg">{bannerMsg.type === 'success' ? 'check_circle' : 'error'}</span>
          <span>{bannerMsg.text}</span>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        <StatCard label="Lotteries" value={stats.total_lotteries} icon="confirmation_number" color="bg-[#0EA5E9]" />
        <StatCard label="Open Draws" value={stats.open_lotteries} icon="schedule" color="bg-[#059669]" />
        <StatCard label="Completed" value={stats.completed_lotteries} icon="emoji_events" color="bg-[#0284C7]" />
        <StatCard label="Pending Pay" value={stats.pending_orders} icon="pending_actions" color="bg-[#D97706]" />
        <StatCard label="Tickets Sold" value={stats.total_tickets_sold} icon="verified" color="bg-[#2563EB]" />
        <StatCard label="Revenue" value={`ETB ${parseFloat(stats.total_revenue || 0).toLocaleString()}`} icon="payments" color="bg-[#0C4A6E]" />
      </div>

      {/* Lotteries Table */}
      <div className="bg-white rounded-3xl border border-[#DBEAFE] shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DBEAFE] flex items-center justify-between">
          <h2 className="font-black text-[#0F172A]">All Posted Lotteries &amp; Draw Schedules</h2>
          <button onClick={fetchOverview} className="flex items-center gap-1 text-xs font-bold text-[#0284C7] hover:underline">
            <span className="material-symbols-outlined text-sm">refresh</span> Refresh
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-[#F0F7FF]">
              <tr>
                {['Lottery & Rewards', 'Draw Date', 'Status', 'Tickets Sold', 'Revenue', 'Actions'].map(h => (
                  <th key={h} className="px-4 py-3 text-[10px] font-extrabold uppercase tracking-widest text-[#64748B]">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DBEAFE]">
              {lotteries.map(lot => (
                <tr key={lot.id} className="hover:bg-[#F8FBFF]">
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <img src={getCoverImage(lot)} alt="" className="w-11 h-11 rounded-xl object-cover border border-[#BAE6FD] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-extrabold text-sm text-[#0F172A] truncate max-w-[240px]">{lot.title}</p>
                        <p className="text-[11px] text-[#0284C7] font-semibold">
                          ETB {parseFloat(lot.ticket_price).toLocaleString()} · {(lot.rewards || []).length} reward tier(s)
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs font-semibold text-[#334155]">
                    {new Date(lot.draw_date).toLocaleString()}
                  </td>
                  <td className="px-4 py-3.5"><Badge status={lot.status} /></td>
                  <td className="px-4 py-3.5 text-xs font-bold text-[#0F172A]">
                    {lot.confirmed_count} / {lot.total_tickets}
                    {lot.pending_count > 0 && (
                      <span className="block text-[10px] text-[#D97706]">+{lot.pending_count} pending</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-xs font-black text-[#059669]">
                    ETB {parseFloat(lot.revenue || 0).toLocaleString()}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {lot.status === 'open' && (
                        <>
                          <button
                            onClick={() => setDrawTarget(lot)}
                            className="px-2.5 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-bold rounded-lg flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-xs">casino</span>
                            Draw Now
                          </button>
                          <button
                            onClick={() => {
                              const d = new Date(lot.draw_date);
                              d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
                              setNewDrawDate(d.toISOString().slice(0, 16));
                              setEditDateTarget(lot);
                            }}
                            className="px-2.5 py-1.5 bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-[11px] font-bold rounded-lg flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-xs">event</span>
                            Date
                          </button>
                          <button
                            onClick={() => setCancelTarget(lot)}
                            className="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-bold rounded-lg"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                      {lot.status === 'completed' && (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setWinnersTarget(lot)}
                            className="px-3 py-1.5 bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-[11px] font-bold rounded-lg flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-xs">emoji_events</span>
                            View Winners
                          </button>
                          {onWatchDrawSpin && (
                            <button
                              onClick={() => onWatchDrawSpin({
                                lottery_id: lot.id,
                                title: lot.title,
                                total_tickets: lot.total_tickets,
                                winners: lot.winners || []
                              })}
                              className="px-2.5 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-bold rounded-lg flex items-center gap-1"
                            >
                              <span className="material-symbols-outlined text-xs">casino</span>
                              Spin
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─── Tab 4: Users & Permissions ───────────────────────────────────────────────
function UsersTab({ adminId }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/api/admin/users');
      setUsers(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  }, [adminId]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleToggleRole = async (user) => {
    const nextRole = user.role === 'admin' ? 'user' : 'admin';
    if (!window.confirm(`Change ${user.username}'s role to ${nextRole.toUpperCase()}?`)) return;
    await apiRequest(`/api/admin/users/${user.id}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role: nextRole })
    });
    fetchUsers();
  };

  const handleToggleStatus = async (user) => {
    const nextStatus = user.status === 'banned' ? 'active' : 'banned';
    if (!window.confirm(`${nextStatus === 'banned' ? 'Suspend' : 'Activate'} ${user.username}?`)) return;
    await apiRequest(`/api/admin/users/${user.id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: nextStatus })
    });
    fetchUsers();
  };

  const filtered = users.filter(u =>
    u.username?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase()) ||
    u.phone_number?.includes(search)
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <span className="material-symbols-outlined text-4xl text-[#0EA5E9] animate-spin">progress_activity</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 animate-in fade-in">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Registered Accounts" value={users.length} icon="group" color="bg-[#0EA5E9]" />
        <StatCard label="Admin Accounts" value={users.filter(u => u.role === 'admin').length} icon="admin_panel_settings" color="bg-[#2563EB]" />
        <StatCard label="Active Players" value={users.filter(u => u.role === 'user' && u.status !== 'banned').length} icon="verified_user" color="bg-[#059669]" />
      </div>

      <div className="bg-white rounded-3xl border border-[#DBEAFE] shadow-sm overflow-hidden">
        <div className="p-5 border-b border-[#DBEAFE] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-black text-[#0F172A] text-lg">User Accounts &amp; Permissions</h3>
            <p className="text-xs text-[#64748B]">Search users, contact players, or adjust account roles &amp; access</p>
          </div>
          <div className="relative w-full sm:w-72">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] text-sm">search</span>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search username, email, phone..."
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-xs font-medium focus:outline-none focus:border-[#0284C7]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-[#F0F7FF]">
              <tr>
                {['User Details', 'Phone', 'Role', 'Status', 'Actions'].map(h => (
                  <th key={h} className="px-4 py-3 text-[10px] font-extrabold uppercase tracking-widest text-[#64748B]">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DBEAFE]">
              {filtered.map(u => (
                <tr key={u.id} className="hover:bg-[#F8FBFF]">
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${
                        u.role === 'admin' ? 'bg-[#0284C7] text-white' : 'bg-[#E0F2FE] text-[#0369A1]'
                      }`}>
                        {u.username?.[0]?.toUpperCase()}
                      </div>
                      <div>
                        <p className="font-extrabold text-xs text-[#0F172A]">{u.username}</p>
                        <p className="text-[11px] text-[#64748B]">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs font-mono font-semibold text-[#334155]">
                    {u.phone_number || 'N/A'}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full ${
                      u.role === 'admin' ? 'bg-[#0284C7] text-white' : 'bg-[#E0F2FE] text-[#0369A1]'
                    }`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${
                      u.status === 'banned' ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-700'
                    }`}>
                      {u.status || 'active'}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleToggleRole(u)}
                        className="px-2.5 py-1 bg-[#F0F7FF] hover:bg-[#E0F2FE] text-[#0369A1] text-[11px] font-bold rounded-lg border border-[#BAE6FD]"
                      >
                        {u.role === 'admin' ? 'Make User' : 'Make Admin'}
                      </button>
                      <button
                        onClick={() => handleToggleStatus(u)}
                        className={`px-2.5 py-1 text-[11px] font-bold rounded-lg ${
                          u.status === 'banned' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-50 text-red-600'
                        }`}
                      >
                        {u.status === 'banned' ? 'Activate' : 'Suspend'}
                      </button>
                      {u.phone_number && (
                        <a href={`tel:${u.phone_number}`} className="w-7 h-7 rounded-lg bg-[#DCFCE7] text-[#059669] flex items-center justify-center">
                          <span className="material-symbols-outlined text-xs">call</span>
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─── Tab 5: Payment Accounts & Admin Credentials Settings ─────────────────────
function SettingsTab({ adminUser, onCredsUpdated }) {
  const [paymentSettings, setPaymentSettings] = useState({
    cbe_account: '1000823098597',
    cbe_holder: 'ኪሮስ ሀይለስላሴ',
    telebirr_number: '0964242412',
    telebirr_holder: 'ኪሮስ ሀይለስላሴ',
    telegram_phone: '0964242412',
    telegram_bot_username: '',
    apk_url: 'https://drawdrop-raffle.web.app/eftah-online-etsa.apk',
    play_store_url: '',
    receiver_keywords: 'KIROS,ኪሮስ',
    auto_approve_verified: 1,
    auto_approve_matched: 0
  });
  const [payMsg, setPayMsg] = useState(null);
  const [botStatus, setBotStatus] = useState(null);

  const [creds, setCreds] = useState({
    username: adminUser.username,
    email: adminUser.email,
    new_password: ''
  });
  const [credMsg, setCredMsg] = useState(null);

  useEffect(() => {
    apiRequest('/api/settings').then(res => { if (res?.cbe_account) setPaymentSettings(p => ({ ...p, ...res })); }).catch(() => {});
    apiRequest('/api/telegram/status').then(setBotStatus).catch(() => {});
  }, []);

  const savePayments = async (e) => {
    e.preventDefault();
    const res = await apiRequest('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(paymentSettings)
    });
    setPayMsg(res.message || 'Payment settings saved.');
    setTimeout(() => setPayMsg(null), 4000);
  };

  const saveCreds = async (e) => {
    e.preventDefault();
    const res = await apiRequest('/api/admin/change-password', {
      method: 'PUT',
      body: JSON.stringify(creds)
    });
    setCredMsg(res.message || 'Admin account credentials saved.');
    setCreds(prev => ({ ...prev, new_password: '' }));
    if (onCredsUpdated) onCredsUpdated(res.user, res.token);
    setTimeout(() => setCredMsg(null), 4000);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-in fade-in">
      <form onSubmit={savePayments} className="bg-white rounded-3xl border border-[#DBEAFE] p-6 space-y-4 shadow-sm">
        <div className="flex items-center gap-2 border-b border-[#DBEAFE] pb-3">
          <span className="material-symbols-outlined text-[#0EA5E9]">account_balance</span>
          <h3 className="font-black text-[#0F172A]">Telebirr &amp; CBE Receiving Accounts</h3>
        </div>
        {payMsg && <p className="text-xs font-bold text-[#059669] bg-[#DCFCE7] px-3 py-2 rounded-xl">{payMsg}</p>}
        <div className="space-y-3">
          <div>
            <label className="text-xs font-bold text-[#334155]">Telebirr Phone Number</label>
            <input
              value={paymentSettings.telebirr_number}
              onChange={e => setPaymentSettings(p => ({ ...p, telebirr_number: e.target.value }))}
              className="mt-1 w-full px-4 py-2.5 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-mono font-bold"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#334155]">Telebirr Account Holder</label>
            <input
              value={paymentSettings.telebirr_holder}
              onChange={e => setPaymentSettings(p => ({ ...p, telebirr_holder: e.target.value }))}
              className="mt-1 w-full px-4 py-2.5 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-semibold"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#334155]">CBE Bank Account Number</label>
            <input
              value={paymentSettings.cbe_account}
              onChange={e => setPaymentSettings(p => ({ ...p, cbe_account: e.target.value }))}
              className="mt-1 w-full px-4 py-2.5 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-mono font-bold"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#334155]">CBE Account Holder</label>
            <input
              value={paymentSettings.cbe_holder}
              onChange={e => setPaymentSettings(p => ({ ...p, cbe_holder: e.target.value }))}
              className="mt-1 w-full px-4 py-2.5 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-semibold"
            />
          </div>

          <div className="pt-2 border-t border-[#DBEAFE] flex items-center gap-2">
            <span className="material-symbols-outlined text-[#229ED9]">send</span>
            <h4 className="font-black text-sm text-[#0F172A]">Telegram, app link &amp; receipt auto-check</h4>
            {botStatus && (
              <span className={`ml-auto text-[10px] font-black px-2 py-0.5 rounded-md ${botStatus.enabled ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#FEF3C7] text-[#B45309]'}`}>
                Bot {botStatus.enabled ? 'running' : 'off (set TELEGRAM_BOT_TOKEN)'}
              </span>
            )}
          </div>
          <div>
            <label className="text-xs font-bold text-[#334155]">Telegram phone for receipts</label>
            <input
              value={paymentSettings.telegram_phone || ''}
              onChange={e => setPaymentSettings(p => ({ ...p, telegram_phone: e.target.value }))}
              placeholder=""
              className="mt-1 w-full px-4 py-2.5 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-mono font-bold"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#334155]">Telegram bot username (optional)</label>
            <input
              value={paymentSettings.telegram_bot_username || ''}
              onChange={e => setPaymentSettings(p => ({ ...p, telegram_bot_username: e.target.value }))}
              placeholder="EftahDrawBot"
              className="mt-1 w-full px-4 py-2.5 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-mono font-bold"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#334155]">App download link (APK)</label>
            <input
              value={paymentSettings.apk_url || ''}
              onChange={e => setPaymentSettings(p => ({ ...p, apk_url: e.target.value }))}
              placeholder=""
              className="mt-1 w-full px-4 py-2.5 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-semibold"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#334155]">Play Store link (optional)</label>
            <input
              value={paymentSettings.play_store_url || ''}
              onChange={e => setPaymentSettings(p => ({ ...p, play_store_url: e.target.value }))}
              placeholder="https://play.google.com/store/apps/details?id=..."
              className="mt-1 w-full px-4 py-2.5 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-semibold"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#334155]">Receiver name words to look for on receipts (comma separated)</label>
            <input
              value={paymentSettings.receiver_keywords || ''}
              onChange={e => setPaymentSettings(p => ({ ...p, receiver_keywords: e.target.value }))}
              placeholder="KIROS,ኪሮስ"
              className="mt-1 w-full px-4 py-2.5 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-semibold"
            />
          </div>
          <label className="flex items-start gap-3 bg-[#F8FBFF] border border-[#DBEAFE] rounded-xl px-3.5 py-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(Number(paymentSettings.auto_approve_verified))}
              onChange={e => setPaymentSettings(p => ({ ...p, auto_approve_verified: e.target.checked ? 1 : 0 }))}
              className="mt-0.5 w-4 h-4 accent-[#0284C7]"
            />
            <span>
              <span className="block text-xs font-bold text-[#0F172A]">Auto-confirm when the bank confirms the receipt</span>
              <span className="block text-[11px] text-[#64748B]">The CBE / Telebirr receipt page shows the right receiver and amount.</span>
            </span>
          </label>
          <label className="flex items-start gap-3 bg-[#F8FBFF] border border-[#DBEAFE] rounded-xl px-3.5 py-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(Number(paymentSettings.auto_approve_matched))}
              onChange={e => setPaymentSettings(p => ({ ...p, auto_approve_matched: e.target.checked ? 1 : 0 }))}
              className="mt-0.5 w-4 h-4 accent-[#0284C7]"
            />
            <span>
              <span className="block text-xs font-bold text-[#0F172A]">Auto-confirm when the screenshot matches</span>
              <span className="block text-[11px] text-[#64748B]">Only the screenshot is read (no bank check). Faster, but an edited screenshot could pass.</span>
            </span>
          </label>
        </div>
        <button type="submit" className="w-full py-3 bg-[#0284C7] hover:bg-[#0369A1] text-white font-bold text-xs uppercase tracking-wider rounded-xl">
          Save Settings
        </button>
      </form>

      <form onSubmit={saveCreds} className="bg-white rounded-3xl border border-[#DBEAFE] p-6 space-y-4 shadow-sm">
        <div className="flex items-center gap-2 border-b border-[#DBEAFE] pb-3">
          <span className="material-symbols-outlined text-[#0EA5E9]">admin_panel_settings</span>
          <h3 className="font-black text-[#0F172A]">Admin Account Credentials</h3>
        </div>
        {credMsg && <p className="text-xs font-bold text-[#059669] bg-[#DCFCE7] px-3 py-2 rounded-xl">{credMsg}</p>}
        <div className="space-y-3">
          <div>
            <label className="text-xs font-bold text-[#334155]">Admin Username</label>
            <input
              value={creds.username}
              onChange={e => setCreds(c => ({ ...c, username: e.target.value }))}
              className="mt-1 w-full px-4 py-2.5 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-semibold"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#334155]">Admin Email</label>
            <input
              type="email"
              value={creds.email}
              onChange={e => setCreds(c => ({ ...c, email: e.target.value }))}
              className="mt-1 w-full px-4 py-2.5 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-semibold"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#334155]">New Password (leave blank to keep current)</label>
            <input
              type="password"
              value={creds.new_password}
              onChange={e => setCreds(c => ({ ...c, new_password: e.target.value }))}
              placeholder="Enter new admin password"
              className="mt-1 w-full px-4 py-2.5 rounded-xl border border-[#BAE6FD] bg-[#F8FBFF] text-sm font-semibold"
            />
          </div>
        </div>
        <button type="submit" className="w-full py-3 bg-[#0C4A6E] hover:bg-[#082F49] text-white font-bold text-xs uppercase tracking-wider rounded-xl">
          Update Admin Credentials
        </button>
      </form>
    </div>
  );
}

// ─── Main Admin Control Panel ─────────────────────────────────────────────────
export default function AdminPanel({ currentUser, onSwitchToAdmin, onRefreshFeed, onUserUpdated, onWatchDrawSpin }) {
  const [tab, setTab] = useState('orders');
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [dbMode, setDbMode] = useState(null);
  const adminUser = currentUser?.role === 'admin' ? currentUser : null;

  useEffect(() => {
    apiRequest('/api/health').then(h => { if (h?.db) setDbMode(h.db); }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!adminUser) return;
    const triggerRefresh = () => setRefreshTrigger(p => p + 1);
    const unsub = subscribeToSync(triggerRefresh);

    let es = null;
    try {
      es = new EventSource(getEventsUrl());
      es.addEventListener('order_submitted', triggerRefresh);
      es.addEventListener('lottery_created', triggerRefresh);
      es.addEventListener('winner_announced', triggerRefresh);
      es.addEventListener('user_registered', triggerRefresh);
    } catch { /* noop */ }

    return () => {
      unsub();
      if (es) es.close();
    };
  }, [adminUser]);

  if (!adminUser) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center">
          <span className="material-symbols-outlined text-4xl">lock</span>
        </div>
        <div>
          <h2 className="text-2xl font-black text-[#0F172A]">Admin Access Required</h2>
          <p className="text-[#64748B] mt-1 text-sm">Sign in with an administrator account to manage lotteries &amp; payments.</p>
        </div>
        <button
          onClick={onSwitchToAdmin}
          className="px-6 py-3 bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] text-white font-bold rounded-xl flex items-center gap-2 shadow-lg"
        >
          <span className="material-symbols-outlined text-sm">admin_panel_settings</span>
          Sign In as Administrator
        </button>
      </div>
    );
  }

  const tabs = [
    { id: 'orders', label: 'Verify Payments', icon: 'verified_user' },
    { id: 'post', label: 'Post Lottery', icon: 'add_circle' },
    { id: 'overview', label: 'Lotteries & Draws', icon: 'confirmation_number' },
    { id: 'users', label: 'Users', icon: 'group' },
    { id: 'settings', label: 'Settings', icon: 'settings' }
  ];

  return (
    <div className="flex flex-col gap-6 pb-12 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#BAE6FD]">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl overflow-hidden shadow-md border border-[#BAE6FD] bg-white flex items-center justify-center shrink-0">
            <img src="/eftah-icon.svg" alt="ኤፍታህ Lottery" className="w-full h-full object-cover" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#0C4A6E] tracking-tight">
              ኤፍታህ <span className="text-[#0EA5E9]">Lottery Admin</span>
            </h1>
            <p className="text-xs text-[#64748B] mt-0.5">
              Logged in as <strong className="text-[#0284C7]">{adminUser.username}</strong>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {dbMode && (
            <div className="flex items-center gap-1.5 bg-white px-3 py-2 rounded-xl border border-[#BAE6FD]">
              <span className="material-symbols-outlined text-[#059669] text-sm">database</span>
              <span className="text-[#0C4A6E] text-xs font-extrabold uppercase tracking-wider">DB: {dbMode}</span>
            </div>
          )}
          <div className="flex items-center gap-2 bg-[#E0F2FE] px-4 py-2 rounded-xl border border-[#7DD3FC]">
            <span className="material-symbols-outlined text-[#0284C7] text-sm animate-pulse">sync</span>
            <span className="text-[#0369A1] text-xs font-extrabold uppercase tracking-wider">Real-Time Sync</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 bg-white p-1.5 rounded-2xl overflow-x-auto hide-scrollbar border border-[#DBEAFE] shadow-sm">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all shrink-0 ${
              tab === t.id
                ? 'bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] text-white shadow-md shadow-sky-500/20'
                : 'text-[#475569] hover:text-[#0C4A6E] hover:bg-[#F0F7FF]'
            }`}
          >
            <span className="material-symbols-outlined text-base">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'orders' && <OrdersVerificationTab key={`ord_${refreshTrigger}`} adminId={adminUser.id} />}
      {tab === 'post' && <PostLotteryTab adminId={adminUser.id} onRefresh={onRefreshFeed} />}
      {tab === 'overview' && <LotteriesOverviewTab key={`ov_${refreshTrigger}`} adminId={adminUser.id} onRefreshFeed={onRefreshFeed} onWatchDrawSpin={onWatchDrawSpin} />}
      {tab === 'users' && <UsersTab key={`usr_${refreshTrigger}`} adminId={adminUser.id} />}
      {tab === 'settings' && (
        <SettingsTab
          adminUser={adminUser}
          onCredsUpdated={(u, tok) => {
            if (onUserUpdated) onUserUpdated(u, tok);
            if (onRefreshFeed) onRefreshFeed();
          }}
        />
      )}
    </div>
  );
}
