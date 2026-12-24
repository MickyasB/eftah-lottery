import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import BuyTicketsPage from './components/BuyTicketsPage';
import MyTicketsPage from './components/MyTicketsPage';
import AdminPanel from './components/AdminPanel';
import AuthModal from './components/AuthModal';
import AdminLoginModal from './components/AdminLoginModal';
import WinnerRevealModal from './components/WinnerRevealModal';
import { apiRequest, subscribeToSync, getEventsUrl, API_BASE_URL, setCustomApiUrl, getAuthToken, setAuthToken, clearAuthSession } from './services/api';

export default function App() {
  const [activePage, setActivePage] = useState(() => {
    const p = window.location.pathname;
    if (p === '/admin' || p === '/admin-secure-portal') return 'admin';
    return 'buy-tickets';
  });
  const [selectedLotteryId, setSelectedLotteryId] = useState(null);

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('eftah_session');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [lotteries, setLotteries] = useState([]);
  const [refreshSignal, setRefreshSignal] = useState(0);

  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isAdminAuthOpen, setIsAdminAuthOpen] = useState(false);

  const [lang, setLang] = useState(() => {
    try { return localStorage.getItem('eftah_lang') || 'en'; } catch { return 'en'; }
  });
  const handleToggleLang = (newLang) => {
    setLang(newLang);
    try { localStorage.setItem('eftah_lang', newLang); } catch { /* noop */ }
  };

  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('eftah_theme') || 'light'; } catch { return 'light'; }
  });

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try { localStorage.setItem('eftah_theme', theme); } catch { /* noop */ }
  }, [theme]);

  const handleToggleTheme = () => setTheme(prev => (prev === 'light' ? 'dark' : 'light'));

  const [toast, setToast] = useState(null);
  const [winnerPopup, setWinnerPopup] = useState(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [apiUnreachable, setApiUnreachable] = useState(false);

  const showToast = useCallback((type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Persist session & validate JWT against backend on mount
  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('eftah_session', JSON.stringify(currentUser));
    } else {
      localStorage.removeItem('eftah_session');
    }
  }, [currentUser]);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      if (currentUser) setCurrentUser(null);
      return;
    }
    apiRequest('/api/auth/me')
      .then(res => {
        if (res?.user) setCurrentUser(res.user);
      })
      .catch(() => { /* handled cleanly by auth-expired event if 401 */ });

    const onExpired = () => {
      clearAuthSession();
      setCurrentUser(null);
      showToast('error', 'Your session expired. Please sign in again.');
    };
    window.addEventListener('eftah:auth-expired', onExpired);
    return () => window.removeEventListener('eftah:auth-expired', onExpired);
  }, [showToast]);

  // Require Admin login if visiting admin portal without admin role
  useEffect(() => {
    if (activePage === 'admin' && currentUser?.role !== 'admin') {
      setIsAdminAuthOpen(true);
    }
  }, [activePage, currentUser]);

  const fetchLotteries = useCallback(async () => {
    try {
      const data = await apiRequest('/api/lotteries');
      if (Array.isArray(data)) setLotteries(data);
      setApiUnreachable(false);
    } catch (err) {
      console.error('Error fetching lotteries:', err.message);
      setApiUnreachable(true);
    }
  }, []);

  const triggerGlobalRefresh = useCallback(() => {
    fetchLotteries();
    setRefreshSignal(s => s + 1);
  }, [fetchLotteries]);

  useEffect(() => {
    fetchLotteries();
    const interval = setInterval(fetchLotteries, 6000);
    const unsubSync = subscribeToSync(triggerGlobalRefresh);

    let es = null;
    try {
      es = new EventSource(getEventsUrl());
      es.addEventListener('lottery_created', triggerGlobalRefresh);
      es.addEventListener('lottery_updated', triggerGlobalRefresh);
      es.addEventListener('order_submitted', triggerGlobalRefresh);
      es.addEventListener('order_approved', triggerGlobalRefresh);
      es.addEventListener('order_rejected', triggerGlobalRefresh);
      es.addEventListener('winner_announced', (e) => {
        try {
          const data = JSON.parse(e.data);
          setWinnerPopup(data);
        } catch { /* noop */ }
        triggerGlobalRefresh();
      });
    } catch { /* noop */ }

    return () => {
      clearInterval(interval);
      unsubSync();
      if (es) es.close();
    };
  }, [fetchLotteries, triggerGlobalRefresh]);

  const navigateTo = (page, lotteryId = null) => {
    setActivePage(page);
    setSelectedLotteryId(lotteryId);
    if (page === 'admin') {
      try { window.history.pushState({}, '', '/admin'); } catch { /* noop */ }
    } else if (window.location.pathname === '/admin' || window.location.pathname === '/admin-secure-portal') {
      try { window.history.pushState({}, '', '/'); } catch { /* noop */ }
    }
  };

  return (
    <div className="min-h-screen bg-[#F0F7FF] text-[#0F172A] flex flex-col">
      {/* Offline / Server Unreachable Banner */}
      {(isOffline || apiUnreachable) && (
        <div className="bg-[#0284C7] text-white px-4 py-2 text-xs font-extrabold text-center flex flex-wrap items-center justify-center gap-2 z-[300] sticky top-0 shadow">
          <span className="material-symbols-outlined text-sm">wifi_off</span>
          <span>
            {isOffline
              ? 'Offline Mode — Showing last cached lottery data.'
              : `Cannot reach server (${API_BASE_URL || window.location.origin}).`}
          </span>
          {typeof window !== 'undefined' && window.Capacitor !== undefined && (
            <button
              onClick={() => {
                const next = window.prompt('Enter backend API URL (e.g. http://10.141.36.142:5000 or https://eftah-lottery.onrender.com):', API_BASE_URL || 'http://10.141.36.142:5000');
                if (next !== null) {
                  setCustomApiUrl(next);
                  window.location.reload();
                }
              }}
              className="px-2.5 py-0.5 rounded-lg bg-white text-[#0284C7] font-black text-[11px] hover:bg-sky-50"
            >
              Server URL
            </button>
          )}
        </div>
      )}

      {/* Toast Notification (Material Icons Only, Zero Emojis) */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-[300] animate-in slide-in-from-bottom-4">
          <div className={`px-5 py-3.5 rounded-2xl font-bold text-xs sm:text-sm shadow-2xl flex items-center gap-2.5 border ${
            toast.type === 'success'
              ? 'bg-white border-[#BAE6FD] text-[#0C4A6E]'
              : 'bg-white border-red-200 text-red-600'
          }`}>
            <span className={`material-symbols-outlined text-lg ${toast.type === 'success' ? 'text-[#059669]' : 'text-red-500'}`}>
              {toast.type === 'success' ? 'check_circle' : 'error'}
            </span>
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Winner Reveal Modal */}
      {winnerPopup && (
        <WinnerRevealModal
          winnerData={winnerPopup}
          onClose={() => setWinnerPopup(null)}
        />
      )}

      {/* Admin Header Bar */}
      {activePage === 'admin' && (
        <header className="sticky top-0 z-50 bg-[#0C4A6E] border-b border-[#0369A1] shadow-lg text-white">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl overflow-hidden border border-[#38BDF8]/40 bg-white flex items-center justify-center shrink-0">
                <img src="/eftah-icon.svg" alt="ኤፍታህ Lottery" className="w-full h-full object-cover" />
              </div>
              <span className="font-black text-white tracking-tight text-lg">
                ኤፍታህ <span className="text-[#38BDF8]">Lottery</span>
              </span>
              <span className="hidden sm:inline text-sky-200 text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-[#082F49] border border-[#0369A1]">
                Admin Control Portal
              </span>
            </div>

            <div className="flex items-center gap-3">
              {currentUser && (
                <div className="hidden xs:flex items-center gap-2 bg-[#082F49] px-3 py-1.5 rounded-xl border border-[#0369A1]">
                  <span className="material-symbols-outlined text-[#38BDF8] text-sm">admin_panel_settings</span>
                  <span className="text-white text-xs font-bold">{currentUser.username}</span>
                </div>
              )}
              <button
                onClick={() => navigateTo('buy-tickets')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-all"
              >
                <span className="material-symbols-outlined text-sm">open_in_new</span>
                User App
              </button>
            </div>
          </div>
        </header>
      )}

      {/* User Navbar (Strictly 2 Main Pages: Buy Tickets & My Tickets) */}
      {activePage !== 'admin' && (
        <Navbar
          currentUser={currentUser}
          activePage={activePage}
          onChangePage={(page) => navigateTo(page, null)}
          onOpenAuth={() => setIsAuthOpen(true)}
          onLogout={() => {
            clearAuthSession();
            setCurrentUser(null);
            showToast('success', 'Signed out successfully.');
          }}
          lang={lang}
          onToggleLang={handleToggleLang}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        />
      )}

      {/* User Sign In / Register Modal */}
      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onAuthSuccess={(user) => {
          setCurrentUser(user);
          triggerGlobalRefresh();
          showToast('success', `Welcome ${user.username}!`);
        }}
      />

      {/* Admin Sign In Modal */}
      <AdminLoginModal
        isOpen={isAdminAuthOpen}
        onClose={() => {
          setIsAdminAuthOpen(false);
          if (currentUser?.role !== 'admin') {
            navigateTo('buy-tickets');
          }
        }}
        onAdminAuthSuccess={(adminUser) => {
          setIsAdminAuthOpen(false);
          setCurrentUser(adminUser);
          navigateTo('admin');
          triggerGlobalRefresh();
          showToast('success', `Authenticated as Admin (${adminUser.username})`);
        }}
      />

      {/* Main Content */}
      {activePage === 'admin' ? (
        <main className="flex-grow w-full bg-[#F0F7FF] min-h-screen">
          <div className="max-w-[1360px] mx-auto px-3 sm:px-6 py-5 sm:py-8">
            <AdminPanel
              currentUser={currentUser}
              onSwitchToAdmin={() => setIsAdminAuthOpen(true)}
              onRefreshFeed={triggerGlobalRefresh}
              onWatchDrawSpin={(data) => setWinnerPopup(data)}
              onUserUpdated={(updatedUser, newToken) => {
                if (newToken) setAuthToken(newToken);
                if (updatedUser) setCurrentUser(updatedUser);
              }}
            />
          </div>
        </main>
      ) : (
        <>
          <main className="flex-grow w-full max-w-[1240px] mx-auto px-3 sm:px-6 lg:px-10 pt-20 sm:pt-24 pb-28 md:pb-12">
            {activePage === 'buy-tickets' && (
              <BuyTicketsPage
                lotteries={lotteries}
                selectedLotteryId={selectedLotteryId}
                onSelectLottery={(id) => setSelectedLotteryId(id)}
                currentUser={currentUser}
                onRequireAuth={() => setIsAuthOpen(true)}
                onOrderSubmitted={() => {
                  triggerGlobalRefresh();
                  showToast('success', 'Tickets reserved and payment submitted for verification.');
                  navigateTo('my-tickets');
                }}
                onWatchDrawSpin={(data) => setWinnerPopup(data)}
                showToast={showToast}
                refreshSignal={refreshSignal}
                lang={lang}
              />
            )}

            {activePage === 'my-tickets' && (
              <MyTicketsPage
                currentUser={currentUser}
                onRequireAuth={() => setIsAuthOpen(true)}
                onBrowseLotteries={() => navigateTo('buy-tickets', null)}
                onSelectLottery={(id) => navigateTo('buy-tickets', id)}
                onWatchDrawSpin={(data) => setWinnerPopup(data)}
                refreshSignal={refreshSignal}
                lang={lang}
              />
            )}
          </main>

          <footer className="hidden md:block py-5 bg-white border-t border-[#DBEAFE]">
            <div className="max-w-[1240px] mx-auto px-10 flex justify-between items-center gap-4">
              <div className="flex items-center gap-2">
                <img src="/eftah-icon.svg" alt="" className="w-6 h-6 rounded-lg" />
                <span className="font-black text-[#0C4A6E] text-base">
                  ኤፍታህ <span className="text-[#0EA5E9]">Lottery</span>
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-[#64748B]">
                <span>Scheduled Multi-Prize Draws · Recipient: <strong className="text-[#0C4A6E]">ኪሮስ ሀይለስላሴ</strong></span>
                <a href="tel:0964242412" className="inline-flex items-center gap-1 font-mono font-bold text-[#0284C7] hover:underline">
                  <span className="material-symbols-outlined text-xs">call</span>
                  0964242412
                </a>
              </div>
              <button
                onClick={() => navigateTo('admin')}
                className="text-xs font-bold text-[#0284C7] hover:underline flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-sm">admin_panel_settings</span>
                Admin Portal
              </button>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
