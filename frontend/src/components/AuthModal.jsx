import React, { useState } from 'react';
import { apiRequest, setAuthToken } from '../services/api';

export default function AuthModal({ isOpen, onClose, onAuthSuccess }) {
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    phone_number: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (mode === 'signin') {
        const res = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email: formData.email,
            password: formData.password
          })
        });
        if (res.error) throw new Error(res.error);
        if (res.token) setAuthToken(res.token);
        onAuthSuccess(res.user);
        onClose();
      } else {
        if (!formData.username.trim()) throw new Error('Username is required.');
        if (!formData.email.trim()) throw new Error('Email is required.');
        if (!formData.password || formData.password.length < 4) {
          throw new Error('Password must be at least 4 characters.');
        }

        const res = await apiRequest('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify(formData)
        });
        if (res.error) throw new Error(res.error);
        if (res.token) setAuthToken(res.token);
        onAuthSuccess(res.user);
        onClose();
      }
    } catch (err) {
      setError(err.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="bg-white rounded-3xl shadow-2xl border border-[#BAE6FD] w-full max-w-md overflow-hidden relative">

        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-all text-white"
        >
          <span className="material-symbols-outlined text-lg">close</span>
        </button>

        {/* Light Blue Gradient Banner */}
        <div className="bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#2563EB] px-6 py-7 text-white">
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center mb-3 border border-white/30">
            <span className="material-symbols-outlined text-white text-2xl">
              {mode === 'signin' ? 'lock_open' : 'person_add'}
            </span>
          </div>
          <h2 className="text-2xl font-black tracking-tight">
            {mode === 'signin' ? 'Sign In to ኤፍታህ Lottery' : 'Create Your Account'}
          </h2>
          <p className="text-xs text-sky-100 mt-1">
            {mode === 'signin'
              ? 'Access your lottery tickets and submit ticket orders'
              : 'Register once to reserve lucky numbers and track prizes'}
          </p>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="flex bg-[#F0F7FF] border-b border-[#DBEAFE] p-1">
          <button
            type="button"
            onClick={() => { setMode('signin'); setError(null); }}
            className={`flex-1 py-2.5 text-xs font-extrabold uppercase tracking-wider rounded-xl transition-all ${
              mode === 'signin' ? 'bg-white text-[#0284C7] shadow-sm' : 'text-[#64748B]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('signup'); setError(null); }}
            className={`flex-1 py-2.5 text-xs font-extrabold uppercase tracking-wider rounded-xl transition-all ${
              mode === 'signup' ? 'bg-white text-[#0284C7] shadow-sm' : 'text-[#64748B]'
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
          {error && (
            <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-600 rounded-xl px-4 py-3 text-xs font-bold">
              <span className="material-symbols-outlined text-base shrink-0">error</span>
              <span>{error}</span>
            </div>
          )}

          {mode === 'signup' && (
            <div className="flex flex-col gap-1">
              <label className="text-xs font-bold text-[#334155]">Username *</label>
              <input
                type="text"
                required
                value={formData.username}
                onChange={e => setFormData({ ...formData, username: e.target.value })}
                placeholder="e.g. abebe_k"
                className="w-full bg-[#F8FBFF] border border-[#BAE6FD] rounded-xl px-4 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
              />
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold text-[#334155]">
              {mode === 'signin' ? 'Email or Username *' : 'Email Address *'}
            </label>
            <input
              type="text"
              required
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              value={formData.email}
              onChange={e => setFormData({ ...formData, email: e.target.value })}
              placeholder={mode === 'signin' ? 'abebe_k or abebe@example.com' : 'user@example.com'}
              className="w-full bg-[#F8FBFF] border border-[#BAE6FD] rounded-xl px-4 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
            />
          </div>

          {mode === 'signup' && (
            <div className="flex flex-col gap-1">
              <label className="text-xs font-bold text-[#334155]">Phone Number</label>
              <div className="relative flex items-center">
                <span className="absolute left-3 text-xs font-bold text-[#64748B] border-r border-[#BAE6FD] pr-2">+251</span>
                <input
                  type="tel"
                  value={formData.phone_number.replace('+251', '')}
                  onChange={e => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 9);
                    setFormData({ ...formData, phone_number: '+251' + digits });
                  }}
                  placeholder="911223344"
                  className="w-full bg-[#F8FBFF] border border-[#BAE6FD] rounded-xl pl-16 pr-4 py-2.5 text-sm text-[#0F172A] font-mono focus:outline-none focus:border-[#0284C7]"
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold text-[#334155]">Password *</label>
            <input
              type="password"
              required
              value={formData.password}
              onChange={e => setFormData({ ...formData, password: e.target.value })}
              placeholder="Enter password"
              className="w-full bg-[#F8FBFF] border border-[#BAE6FD] rounded-xl px-4 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 w-full py-3.5 bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] hover:opacity-95 disabled:opacity-50 text-white font-black uppercase tracking-wider rounded-xl shadow-lg shadow-sky-500/25 transition-all flex items-center justify-center gap-2 text-sm"
          >
            {loading ? (
              <span className="material-symbols-outlined animate-spin text-base">progress_activity</span>
            ) : (
              <span className="material-symbols-outlined text-base">
                {mode === 'signin' ? 'login' : 'how_to_reg'}
              </span>
            )}
            {loading ? 'Processing...' : (mode === 'signin' ? 'Sign In Now' : 'Create Account')}
          </button>

          <div className="mt-1 pt-3 border-t border-[#DBEAFE] text-center">
            <p className="text-[11px] text-[#64748B]">
              Demo Account: <span className="font-bold text-[#0284C7]">abebe_k</span> / password: <span className="font-bold text-[#0284C7]">123456</span>
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
