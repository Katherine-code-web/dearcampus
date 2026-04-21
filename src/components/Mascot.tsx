import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

type Tip = { text: string; emoji?: string };

const tipsByRoute: Record<string, Tip[]> = {
  "/": [
    { text: "Hey there! Ready to sniff out your perfect school?", emoji: "🦊" },
    { text: "Tell me your story — I'll find your Top 5!", emoji: "✨" },
  ],
  "/match": [
    { text: "Let's go on an adventure to find your dream school!", emoji: "🗺️" },
    { text: "Fill in your profile, then hit Find My Top 5!", emoji: "🎯" },
    { text: "Psst — the more details, the smarter the match.", emoji: "🤫" },
  ],
  "/about": [
    { text: "We built this so finding 'the one' isn't terrifying.", emoji: "💛" },
  ],
};

type Props = {
  tip?: string;
  variant?: "fox" | "bunny";
};

export const FoxSVG = ({ size = 64 }: { size?: number }) => (
  <svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true">
    {/* tail */}
    <path
      d="M22 78 Q4 70 14 52 Q22 56 28 64 Z"
      fill="hsl(var(--coral))"
      stroke="hsl(var(--navy-deep))"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <path d="M14 56 Q8 60 14 64" fill="white" stroke="hsl(var(--navy-deep))" strokeWidth="2" strokeLinejoin="round" />
    {/* body */}
    <ellipse cx="60" cy="82" rx="30" ry="24" fill="hsl(var(--coral))" stroke="hsl(var(--navy-deep))" strokeWidth="2.5" />
    <ellipse cx="60" cy="86" rx="18" ry="14" fill="hsl(var(--cream))" />
    {/* head */}
    <path
      d="M30 50 Q30 22 60 22 Q90 22 90 50 Q90 70 60 70 Q30 70 30 50 Z"
      fill="hsl(var(--coral))"
      stroke="hsl(var(--navy-deep))"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    {/* ears */}
    <path d="M32 34 L24 12 L44 26 Z" fill="hsl(var(--coral))" stroke="hsl(var(--navy-deep))" strokeWidth="2.5" strokeLinejoin="round" />
    <path d="M88 34 L96 12 L76 26 Z" fill="hsl(var(--coral))" stroke="hsl(var(--navy-deep))" strokeWidth="2.5" strokeLinejoin="round" />
    <path d="M30 18 L36 28 L40 22 Z" fill="hsl(var(--navy-deep))" />
    <path d="M90 18 L84 28 L80 22 Z" fill="hsl(var(--navy-deep))" />
    {/* face mask */}
    <path d="M40 50 Q60 64 80 50 Q80 66 60 68 Q40 66 40 50 Z" fill="hsl(var(--cream))" />
    {/* eyes */}
    <circle cx="48" cy="48" r="4.5" fill="hsl(var(--navy-deep))" />
    <circle cx="72" cy="48" r="4.5" fill="hsl(var(--navy-deep))" />
    <circle cx="49.5" cy="46.5" r="1.4" fill="white" />
    <circle cx="73.5" cy="46.5" r="1.4" fill="white" />
    {/* nose */}
    <path d="M56 56 Q60 60 64 56 Q60 62 56 56 Z" fill="hsl(var(--navy-deep))" />
    {/* smile */}
    <path d="M54 60 Q60 65 66 60" fill="none" stroke="hsl(var(--navy-deep))" strokeWidth="2" strokeLinecap="round" />
    {/* cheek blush */}
    <circle cx="40" cy="56" r="3" fill="hsl(var(--coral-soft))" opacity="0.8" />
    <circle cx="80" cy="56" r="3" fill="hsl(var(--coral-soft))" opacity="0.8" />
  </svg>
);

const Mascot = ({ tip, variant = "fox" }: Props) => {
  const location = useLocation();
  const pool = tipsByRoute[location.pathname] ?? tipsByRoute["/"];
  const [idx, setIdx] = useState(0);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    if (tip) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % pool.length), 6000);
    return () => clearInterval(t);
  }, [pool.length, tip]);

  const message = tip ?? `${pool[idx].emoji ?? ""} ${pool[idx].text}`;

  return (
    <div className="fixed bottom-4 right-4 z-40 flex items-end gap-2 pointer-events-none select-none">
      {open && (
        <div
          key={message}
          className="bubble-pop relative max-w-[220px] rounded-2xl bg-white text-navy text-sm font-medium px-4 py-3 shadow-bubbly border-2 border-navy-deep/10 pointer-events-auto"
          style={{ fontFamily: 'Fredoka, system-ui, sans-serif' }}
        >
          {message}
          <button
            onClick={() => setOpen(false)}
            className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-navy text-white text-xs flex items-center justify-center shadow-md hover:scale-110 transition"
            aria-label="Hide tip"
          >
            ×
          </button>
          <div className="absolute -bottom-2 right-6 w-4 h-4 bg-white border-r-2 border-b-2 border-navy-deep/10 rotate-45" />
        </div>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        className="mascot-bob pointer-events-auto cursor-pointer drop-shadow-xl"
        aria-label="Toggle mascot tip"
      >
        <FoxSVG size={72} />
      </button>
    </div>
  );
};

export default Mascot;
