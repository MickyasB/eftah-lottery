import React from 'react';
import { getTranslation } from '../utils/translations';

export default function Navbar({
  currentUser,
  activePage,
  onChangePage,
  onOpenAuth,
  onLogout,
  lang = 'en',
  onToggleLang,
  theme = 'light',
  onToggleTheme
}) {
  const t = (key) => getTranslation(lang, key);

  // Strictly 2 pages for users: Buy Tickets & My Tickets
  const navTabs = [
    { id: 'buy-tickets', label: t('buyTicketsTab'), icon: 'confirmation_number' },
    { id: 'my-tickets',  label: t('myTicketsTab'),  icon: 'receipt_long' },
  ];

  return (
    <>
      {/* ── Top App Bar ── */}
      <header className="w-full fixed top-0 left-0 right-0 bg-white/95 backdrop-blur-md border-b border-[#DBEAFE] z-50 shadow-sm pt-[env(safe-area-inset-top)]">
        <div className="flex justify-between items-center px-2.5 sm:px-6 lg:px-10 h-14 sm:h-16 w-full max-w-[1240px] mx-auto gap-1.5 sm:gap-2">

          {/* Left: Brand Logo & "ኤፍታህ Lottery" */}
          <button
            onClick={() => onChangePage('buy-tickets')}
            className="flex items-center gap-1.5 sm:gap-2.5 focus:outline-none group shrink-0 min-w-0"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl overflow-hidden shadow-md shadow-sky-500/20 border border-[#BAE6FD] flex items-center justify-center bg-white group-hover:scale-105 transition-transform shrink-0">
              <img src="/eftah-icon.svg" alt="ኤፍታህ Lottery" className="w-full h-full object-cover" />
            </div>
            <div className="flex items-baseline gap-1 truncate">
              <span className="font-black text-[#0C4A6E] tracking-tight text-base sm:text-xl">
                {t('brandMain')}
              </span>
              <span className="font-black text-[#0EA5E9] tracking-tight text-sm sm:text-xl">
                {t('brandSub')}
              </span>
            </div>
          </button>

          {/* Center: Desktop / Tablet 2-Page Switcher */}
          <nav className="hidden md:flex items-center gap-1 lg:gap-2 bg-[#F0F7FF] p-1 rounded-2xl border border-[#DBEAFE] shrink-0">
            {navTabs.map(tab => {
              const isSelected = activePage === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onChangePage(tab.id)}
                  className={`text-[11px] lg:text-xs font-extrabold tracking-wide uppercase transition-all flex items-center gap-1.5 lg:gap-2 px-3 lg:px-5 py-2 rounded-xl whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] text-white shadow-md shadow-sky-500/20'
                      : 'text-[#475569] hover:text-[#0C4A6E] hover:bg-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-base">{tab.icon}</span>
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Auth / Profile + Admin Link (only if admin) + Language + Theme */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {currentUser?.role === 'admin' && (
              <button
                onClick={() => onChangePage('admin')}
                className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-xs font-extrabold rounded-xl border border-[#BAE6FD] transition-all"
                title={t('adminPortal')}
              >
                <span className="material-symbols-outlined text-sm">admin_panel_settings</span>
                <span>Admin</span>
              </button>
            )}

            {!currentUser ? (
              <button
                onClick={onOpenAuth}
                title={t('signInRegister')}
                className="flex items-center gap-1.5 px-2.5 py-1.5 lg:px-4 lg:py-2 bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] hover:opacity-95 text-white text-xs font-extrabold rounded-xl transition-all shadow-md shadow-sky-500/25 active:scale-95 shrink-0 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-sm">login</span>
                <span className="hidden xs:inline md:hidden lg:inline">{t('signInRegister')}</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => onChangePage('my-tickets')}
                  className="flex items-center gap-1.5 bg-[#F0F7FF] hover:bg-[#E0F2FE] border border-[#BAE6FD] rounded-full px-2 py-1 sm:px-2.5 transition-all"
                >
                  <div className="w-6 h-6 rounded-full bg-gradient-to-br from-[#38BDF8] to-[#0284C7] text-white flex items-center justify-center text-[11px] font-black uppercase shrink-0">
                    {currentUser.username?.[0]?.toUpperCase()}
                  </div>
                  <span className="text-[11px] sm:text-xs font-extrabold text-[#0C4A6E] max-w-[54px] xs:max-w-[78px] sm:max-w-[110px] truncate">
                    {currentUser.username}
                  </span>
                </button>

                <button
                  onClick={onLogout}
                  title={t('signOut')}
                  className="w-8 h-8 rounded-xl border border-[#DBEAFE] bg-white hover:bg-red-50 hover:border-red-200 text-[#64748B] hover:text-red-600 flex items-center justify-center transition-all shrink-0"
                >
                  <span className="material-symbols-outlined text-base">logout</span>
                </button>
              </div>
            )}

            {/* Language Switcher Pill */}
            <div className="flex items-center bg-[#F0F7FF] border border-[#DBEAFE] rounded-xl p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => onToggleLang && onToggleLang('en')}
                className={`px-2 py-1 rounded-lg text-[11px] font-extrabold transition-all ${
                  lang === 'en'
                    ? 'bg-[#0284C7] text-white shadow-sm'
                    : 'text-[#64748B] hover:text-[#0C4A6E]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onToggleLang && onToggleLang('am')}
                className={`px-2 py-1 rounded-lg text-[11px] font-extrabold transition-all ${
                  lang === 'am'
                    ? 'bg-[#0284C7] text-white shadow-sm'
                    : 'text-[#64748B] hover:text-[#0C4A6E]'
                }`}
              >
                አማ
              </button>
              <button
                type="button"
                onClick={() => onToggleLang && onToggleLang('ti')}
                className={`px-2 py-1 rounded-lg text-[11px] font-extrabold transition-all ${
                  lang === 'ti'
                    ? 'bg-[#0284C7] text-white shadow-sm'
                    : 'text-[#64748B] hover:text-[#0C4A6E]'
                }`}
              >
                ትግ
              </button>
            </div>

            {/* Light / Dark Theme Toggle */}
            <button
              type="button"
              onClick={onToggleTheme}
              className="w-8 h-8 rounded-xl bg-[#F0F7FF] border border-[#DBEAFE] hover:bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center transition-all shadow-sm shrink-0"
              title={theme === 'dark' ? t('themeLight') : t('themeDark')}
            >
              <span className="material-symbols-outlined text-base">
                {theme === 'dark' ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* ── Bottom Navigation Bar (Mobile 2-Tab Bar) ── */}
      <nav className="md:hidden fixed bottom-0 left-0 w-full z-50 bg-white/95 backdrop-blur-xl border-t border-[#DBEAFE] px-3 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex justify-around items-center shadow-lg">
        {navTabs.map(tab => {
          const isSelected = activePage === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onChangePage(tab.id)}
              className={`flex flex-col items-center justify-center flex-1 py-1 transition-all active:scale-95 ${
                isSelected ? 'text-[#0284C7]' : 'text-[#64748B] hover:text-[#0C4A6E]'
              }`}
            >
              <div className={`px-5 py-1 rounded-full transition-all flex items-center gap-1.5 ${
                isSelected ? 'bg-[#E0F2FE]' : ''
              }`}>
                <span className="material-symbols-outlined text-xl">{tab.icon}</span>
                <span className="text-xs font-extrabold tracking-tight">{tab.label}</span>
              </div>
            </button>
          );
        })}
      </nav>
    </>
  );
}
