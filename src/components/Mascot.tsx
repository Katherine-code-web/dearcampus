import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import foxImg from "@/assets/chibi-fox.png";

type Tip = { text: string; emoji?: string };

const tipsByRoute: Record<string, Tip[]> = {
  "/": [
    { text: "Hey there! Let's find your perfect school!", emoji: "🎓" },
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

type Props = { tip?: string };

export const MascotImage = ({ size = 88 }: { size?: number }) => (
  <img
    src={foxImg}
    alt="DearUni mascot"
    width={size}
    height={size}
    style={{ width: size, height: "auto", objectFit: "contain" }}
    draggable={false}
  />
);

// Backwards compat
export const FoxSVG = MascotImage;

const Mascot = ({ tip }: Props) => {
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
          className="bubble-pop relative max-w-[220px] rounded-2xl bg-white text-navy text-sm font-bold px-4 py-3 shadow-bubbly border-2 border-navy/10 pointer-events-auto"
          style={{ fontFamily: "Nunito, system-ui, sans-serif" }}
        >
          {message}
          <button
            onClick={() => setOpen(false)}
            className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-navy text-white text-xs flex items-center justify-center shadow-md hover:scale-110 transition"
            aria-label="Hide tip"
          >
            ×
          </button>
          <div className="absolute -bottom-2 right-6 w-4 h-4 bg-white border-r-2 border-b-2 border-navy/10 rotate-45" />
        </div>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        className="mascot-bob pointer-events-auto cursor-pointer drop-shadow-xl"
        aria-label="Toggle mascot tip"
      >
        <MascotImage size={96} />
      </button>
    </div>
  );
};

export default Mascot;
