import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import mascotImg from "@/assets/mascot-panda.png";

type Tip = { text: string; emoji?: string };

const tipsByRoute: Record<string, Tip[]> = {
  "/": [
    { text: "嗨!準備好找出你的完美學校了嗎?", emoji: "🐼" },
    { text: "告訴我你的故事 — 我來找出你的 Top 5!", emoji: "✨" },
  ],
  "/match": [
    { text: "走吧!一起去尋找你的夢想學校!", emoji: "🗺️" },
    { text: "填好個人資料,然後按下 Find My Top 5!", emoji: "🎯" },
    { text: "小提示 — 細節越多,配對越準!", emoji: "🤫" },
  ],
  "/about": [
    { text: "我們做這個,是為了讓「找學校」不再可怕。", emoji: "💛" },
  ],
};

type Props = {
  tip?: string;
};

export const MascotImage = ({ size = 88 }: { size?: number }) => (
  <img
    src={mascotImg}
    alt="DearUni mascot"
    width={size}
    height={size}
    style={{ width: size, height: "auto", objectFit: "contain" }}
    draggable={false}
  />
);

// Backwards compat for any old import
export const FoxSVG = MascotImage;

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
