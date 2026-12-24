import React, { useState } from 'react';
import { apiRequest, setAuthToken } from '../services/api';

export default function AdminLoginModal({ isOpen, onClose, onAdminAuthSuccess }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !password) {
      setError('Please enter admin username/email and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: identifier.trim(),
          password
        })
      });
      if (res.error) throw new Error(res.error);

      if (res.user && res.user.role === 'admin') {
        if (res.token) setAuthToken(res.token);
        onAdminAuthSuccess(res.user);
      } else {
        throw new Error('Access denied. Account does not have Administrator privileges.');
      }
    } catch (err) {
      setError(err.message || 'Admin authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4 animate-in fade-in">
      <div className="bg-gradient-to-b from-[#0C4A6E] to-[#082F49] border border-[#38BDF8]/40 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden relative text-white">

        {onClose && (
          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-all text-sky-200 hover:text-white"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        )}

        <div className="p-8 pb-4 text-center flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-2xl overflow-hidden shadow-lg shadow-sky-500/30 border-2 border-[#38BDF8] bg-white flex items-center justify-center">
            <img src="/eftah-icon.svg" alt="ኤፍታህ Lottery Logo" className="w-full h-full object-cover" />
          </div>
          <div>
            <h2 className="text-2xl font-black tracking-tight text-white">
              ኤፍታህ <span className="text-[#38BDF8]">Admin Portal</span>
            </h2>
            <p className="text-xs text-sky-200 mt-1">
              Restricted Lottery Management &amp; Payment Verification
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="px-8 pb-8 flex flex-col gap-4">
          {error && (
            <div className="flex items-center gap-2 bg-red-500/15 border border-red-400/40 text-red-200 rounded-xl px-4 py-3 text-xs font-bold">
              <span className="material-symbols-outlined text-base shrink-0 text-red-300">gpp_bad</span>
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col gap-1.5 text-left">
            <label className="text-xs font-bold text-sky-100">Admin Username or Email *</label>
            <div className="relative flex items-center">
              <span className="material-symbols-outlined absolute left-3.5 text-sky-300 text-sm">admin_panel_settings</span>
              <input
                type="text"
                required
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck="false"
                value={identifier}
                onChange={e => setIdentifier(e.target.value)}
                placeholder="eftah_admin or admin@eftahlottery.com"
                className="w-full bg-[#09253A] border border-[#0369A1] rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-sky-400/60 focus:outline-none focus:border-[#38BDF8]"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5 text-left">
            <label className="text-xs font-bold text-sky-100">Admin Password *</label>
            <div className="relative flex items-center">
              <span className="material-symbols-outlined absolute left-3.5 text-sky-300 text-sm">key</span>
              <input
                type="password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full bg-[#09253A] border border-[#0369A1] rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-sky-400/60 focus:outline-none focus:border-[#38BDF8]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 w-full py-3.5 bg-gradient-to-r from-[#38BDF8] to-[#0EA5E9] hover:opacity-95 disabled:opacity-50 text-slate-950 font-black rounded-xl shadow-xl transition-all flex items-center justify-center gap-2 text-sm uppercase tracking-wider active:scale-95"
          >
            {loading ? (
              <span className="material-symbols-outlined animate-spin text-base">progress_activity</span>
            ) : (
              <span className="material-symbols-outlined text-base">lock_open</span>
            )}
            {loading ? 'Authenticating...' : 'Sign In To Admin Panel'}
          </button>

          <div className="pt-2 text-center border-t border-[#0369A1]/60">
            <p className="text-[11px] text-sky-200/80">
              Default Admin: <span className="text-[#38BDF8] font-bold">eftah_admin</span> / password: <span className="text-[#38BDF8] font-bold">admin</span>
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
