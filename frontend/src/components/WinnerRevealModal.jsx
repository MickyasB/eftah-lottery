import React, { useState, useEffect, useCallback } from 'react';
import { ComputerizedSpinWheel } from './ComputerizedDrawGraphic';

export default function WinnerRevealModal({ winnerData, onClose }) {
  const winners = Array.isArray(winnerData?.winners) ? winnerData.winners : [];
  const primaryTicket = winners[0]?.ticket_number || 1;
  const totalTickets = winnerData?.total_tickets || 100;

  const [displayNumber, setDisplayNumber] = useState(0);
  const [isRevealed, setIsRevealed] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [rotationDeg, setRotationDeg] = useState(0);

  const runSpinSequence = useCallback(() => {
    setIsRevealed(false);
    setSpinning(false);

    // Reset wheel rotation slightly on next frame, then spin multiple full turns ending on segment 0 (0 deg mod 360)
    const nextTurns = rotationDeg - (rotationDeg % 360) + 360 * 6;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setSpinning(true);
        setRotationDeg(nextTurns);
      });
    });

    let elapsed = 0;
    const duration = 3100;
    const intervalTime = 55;
    const maxRange = Math.max(10, totalTickets);

    const timer = setInterval(() => {
      elapsed += intervalTime;
      setDisplayNumber(Math.floor(Math.random() * maxRange) + 1);
      if (elapsed >= duration) {
        clearInterval(timer);
        setDisplayNumber(primaryTicket);
        setIsRevealed(true);
        setSpinning(false);
      }
    }, intervalTime);

    return () => clearInterval(timer);
  }, [primaryTicket, totalTickets, rotationDeg]);

  useEffect(() => {
    const cleanup = runSpinSequence();
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [winnerData?.lottery_id, primaryTicket]);

  return (
    <div className="fixed inset-0 z-[450] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-3 sm:p-4 overflow-y-auto animate-in fade-in">
      <div className="bg-gradient-to-b from-[#0C4A6E] to-[#082F49] text-white p-5 sm:p-8 rounded-3xl shadow-2xl flex flex-col items-center gap-4 sm:gap-5 text-center max-w-lg w-full border border-[#38BDF8]/50 relative overflow-hidden my-auto max-h-[94vh] overflow-y-auto">

        <div className="absolute -top-24 -left-24 w-64 h-64 bg-sky-400/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-64 h-64 bg-blue-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 w-full flex flex-col items-center gap-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-[#38BDF8]/40 text-[10px] font-black uppercase tracking-widest text-[#7DD3FC]">
            <span className="material-symbols-outlined text-xs">memory</span>
            Computerized Lottery Draw Spin
          </span>

          <div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight uppercase">
              {isRevealed ? 'Official Winning Spin Result' : 'Spinning Winning Wheel...'}
            </h2>
            <p className="text-sky-200 text-xs sm:text-sm mt-1">
              Lottery: <strong className="text-white">{winnerData?.title}</strong>
            </p>
          </div>

          {/* Computerized Spinning Wheel */}
          <div className="py-1">
            <ComputerizedSpinWheel
              targetTicket={primaryTicket}
              totalTickets={totalTickets}
              spinning={spinning}
              revealed={isRevealed}
              rotationDeg={rotationDeg}
            />
          </div>

          {/* Digital Draw Counter */}
          <div className={`w-full py-4 px-4 rounded-2xl border transition-all duration-500 flex flex-col items-center justify-center ${
            isRevealed ? 'bg-emerald-500/15 border-emerald-400 shadow-xl' : 'bg-black/30 border-sky-700/60'
          }`}>
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#7DD3FC] mb-1">
              {isRevealed ? '1st Prize Winning Ticket' : 'Cryptographic Reel Selecting Winner'}
            </p>
            <div className={`font-mono font-black text-4xl sm:text-5xl tracking-tight ${
              isRevealed ? 'text-white scale-105' : 'text-sky-200 animate-pulse'
            }`}>
              #{String(displayNumber).padStart(3, '0')}
            </div>
            {isRevealed && winners[0]?.username && (
              <p className="text-xs font-bold text-emerald-300 mt-1">
                Winner: {winners[0].username.slice(0, 2)}***
              </p>
            )}
          </div>
        </div>

        {isRevealed && (
          <div className="relative z-10 w-full space-y-3">
            {winners.length === 0 ? (
              <p className="text-xs text-sky-200 bg-white/10 rounded-xl p-3">
                Draw closed with no confirmed paid tickets.
              </p>
            ) : (
              <div className="space-y-2 max-h-44 overflow-y-auto text-left">
                {winners.map((w, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3 bg-white/10 border border-sky-300/25 rounded-xl px-4 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="material-symbols-outlined text-[#38BDF8] text-xl shrink-0">emoji_events</span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#7DD3FC] uppercase">{w.tier} — {w.reward_value || w.title}</p>
                        <p className="text-xs text-white font-semibold truncate">
                          {w.title}{w.username ? ` · Winner: ${w.username.slice(0, 2)}***` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono font-black text-sm bg-[#0EA5E9] text-white px-2.5 py-1 rounded-lg shrink-0">
                      #{String(w.ticket_number).padStart(3, '0')}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={runSpinSequence}
                className="px-4 py-3 bg-white/10 hover:bg-white/20 border border-[#38BDF8]/40 text-white font-extrabold rounded-xl text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm">replay</span>
                Spin Again
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 bg-gradient-to-r from-[#38BDF8] to-[#0EA5E9] hover:opacity-95 text-slate-950 font-black rounded-xl text-sm uppercase tracking-wider transition-all shadow-xl active:scale-95"
              >
                Continue
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
