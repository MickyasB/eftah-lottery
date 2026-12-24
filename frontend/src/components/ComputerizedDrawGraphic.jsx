import React from 'react';
import { getCoverImage, getMediaList, isVideoUrl } from '../utils/imageHelper';

/**
 * Renders a lottery's video or cover image with an overlaid computerized
 * lottery draw graphic HUD (spinning ring + verified RNG indicator).
 */
export function LotteryMediaDisplay({
  lottery,
  className = 'w-full h-full object-cover',
  showControls = false,
  compact = false
}) {
  const mediaList = getMediaList(lottery);
  const primaryVideo = mediaList.find(isVideoUrl);
  const coverImage = getCoverImage(lottery);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0C4A6E]">
      {primaryVideo ? (
        <video
          src={primaryVideo}
          poster={coverImage}
          autoPlay
          muted
          loop
          playsInline
          controls={showControls}
          className={className}
        />
      ) : (
        <img
          src={coverImage}
          alt={lottery?.title || 'ኤፍታህ Lottery'}
          className={className}
        />
      )}

      {/* Computerized Draw System Graphic Overlay (present on all videos & draw previews) */}
      <div className={`pointer-events-none absolute ${compact ? 'bottom-2.5 right-2.5' : 'bottom-3 right-3'} z-10 flex items-center gap-1.5 bg-slate-950/75 backdrop-blur-md border border-[#38BDF8]/50 rounded-xl ${compact ? 'px-2 py-1' : 'px-2.5 py-1.5'} shadow-lg`}>
        <svg
          viewBox="0 0 36 36"
          className={`${compact ? 'w-5 h-5' : 'w-6 h-6'} shrink-0`}
          aria-hidden="true"
        >
          <circle cx="18" cy="18" r="15" fill="#082F49" stroke="#38BDF8" strokeWidth="2" />
          <g className="origin-center animate-[spin_6s_linear_infinite]">
            <path d="M18 3 A15 15 0 0 1 33 18 L18 18 Z" fill="#0EA5E9" fillOpacity="0.65" />
            <path d="M18 33 A15 15 0 0 1 3 18 L18 18 Z" fill="#38BDF8" fillOpacity="0.55" />
            <line x1="18" y1="3" x2="18" y2="33" stroke="#BAE6FD" strokeWidth="1" />
            <line x1="3" y1="18" x2="33" y2="18" stroke="#BAE6FD" strokeWidth="1" />
          </g>
          <circle cx="18" cy="18" r="5" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.5" />
          <polygon points="18,0 15,5 21,5" fill="#38BDF8" />
        </svg>
        <div className="leading-none text-left">
          <p className="text-[8px] font-black uppercase tracking-widest text-[#7DD3FC]">
            Computerized
          </p>
          <p className="text-[9px] font-extrabold text-white tracking-tight">
            Draw System
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Interactive SVG Computerized Spin Wheel used for live & replay winner reveals.
 */
export function ComputerizedSpinWheel({
  targetTicket = 1,
  totalTickets = 100,
  spinning = false,
  revealed = false,
  rotationDeg = 0
}) {
  const segmentCount = 8;
  const step = 360 / segmentCount;
  const colors = ['#0EA5E9', '#0369A1', '#38BDF8', '#0C4A6E', '#0284C7', '#1D4ED8', '#0EA5E9', '#082F49'];

  // Build deterministic label numbers around the wheel with segment 0 holding the winning ticket
  const labels = Array.from({ length: segmentCount }, (_, idx) => {
    if (idx === 0) return targetTicket;
    const maxN = Math.max(10, totalTickets || 100);
    const offset = ((targetTicket + idx * Math.max(3, Math.floor(maxN / segmentCount))) % maxN) + 1;
    return offset === targetTicket ? ((offset % maxN) + 1) : offset;
  });

  const polarToCartesian = (cx, cy, r, angleDeg) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad)
    };
  };

  const describeArc = (cx, cy, r, startAngle, endAngle) => {
    const start = polarToCartesian(cx, cy, r, endAngle);
    const end = polarToCartesian(cx, cy, r, startAngle);
    const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
    return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
  };

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      {/* Top Pointer Needle */}
      <div className="z-20 -mb-3 flex flex-col items-center">
        <div className="w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[20px] border-t-white drop-shadow-[0_2px_6px_rgba(56,189,248,0.9)]" />
      </div>

      {/* Outer Glowing Ring */}
      <div className="relative p-2 rounded-full bg-gradient-to-br from-[#38BDF8] via-[#0EA5E9] to-[#2563EB] shadow-[0_0_35px_rgba(56,189,248,0.45)]">
        <div
          className="w-52 h-52 sm:w-60 sm:h-60 rounded-full overflow-hidden bg-[#082F49] border-4 border-white/80"
          style={{
            transform: `rotate(${rotationDeg}deg)`,
            transition: spinning ? 'transform 3.1s cubic-bezier(0.12, 0.86, 0.18, 1)' : 'none'
          }}
        >
          <svg viewBox="0 0 240 240" className="w-full h-full">
            {labels.map((num, idx) => {
              const startAngle = idx * step - step / 2;
              const endAngle = startAngle + step;
              const midAngle = idx * step;
              const labelPos = polarToCartesian(120, 120, 82, midAngle);
              const isWinSeg = idx === 0 && revealed;
              return (
                <g key={idx}>
                  <path
                    d={describeArc(120, 120, 118, startAngle, endAngle)}
                    fill={isWinSeg ? '#059669' : colors[idx % colors.length]}
                    stroke="#BAE6FD"
                    strokeWidth="1.5"
                  />
                  <text
                    x={labelPos.x}
                    y={labelPos.y}
                    fill="#FFFFFF"
                    fontSize="12"
                    fontWeight="900"
                    fontFamily="monospace"
                    textAnchor="middle"
                    dominantBaseline="middle"
                    transform={`rotate(${midAngle}, ${labelPos.x}, ${labelPos.y})`}
                  >
                    #{String(num).padStart(3, '0')}
                  </text>
                </g>
              );
            })}
            <circle cx="120" cy="120" r="32" fill="#082F49" stroke="#FFFFFF" strokeWidth="3" />
          </svg>
        </div>

        {/* Fixed Center Hub */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#38BDF8] to-[#0284C7] border-2 border-white shadow-xl flex flex-col items-center justify-center">
            <span className="material-symbols-outlined text-white text-xl">
              {revealed ? 'emoji_events' : 'casino'}
            </span>
            <span className="text-[8px] font-black uppercase tracking-wider text-white">
              {revealed ? 'WIN' : 'SPIN'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
