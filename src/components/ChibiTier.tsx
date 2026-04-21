import { useState } from "react";
import { Tier } from "@/lib/tiers";

type Size = "sm" | "md" | "lg";
const SIZES: Record<Size, { img: number; pad: string; text: string; tag: string }> = {
  sm: { img: 40, pad: "p-2", text: "text-xs", tag: "text-[9px]" },
  md: { img: 64, pad: "p-3", text: "text-sm", tag: "text-[10px]" },
  lg: { img: 96, pad: "p-4", text: "text-base", tag: "text-xs" },
};

type Props = {
  tier: Tier;
  size?: Size;
  showLabel?: boolean;
  delay?: number;
  ratio?: number;
};

const ChibiTier = ({ tier, size = "md", showLabel = true, delay = 0, ratio }: Props) => {
  const s = SIZES[size];
  const [open, setOpen] = useState(false);

  return (
    <div
      className="relative inline-flex flex-col items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <div
        className={`chibi-in ${s.pad} rounded-3xl flex flex-col items-center transition-transform duration-200 hover:-translate-y-2 cursor-pointer`}
        style={{
          background: tier.bg,
          border: `2px solid ${tier.ring}`,
          animationDelay: `${delay}ms`,
        }}
        title={tier.personality}
      >
        {tier.img ? (
          <img
            src={tier.img}
            alt={tier.name}
            width={s.img}
            height={s.img}
            loading="lazy"
            style={{ width: s.img, height: s.img, objectFit: "contain" }}
            draggable={false}
          />
        ) : (
          <div style={{ width: s.img, height: s.img, fontSize: s.img * 0.7 }} className="flex items-center justify-center">
            🐾
          </div>
        )}
        {showLabel && (
          <>
            <div className={`mt-1 font-extrabold leading-tight ${s.text}`} style={{ color: tier.color }}>
              {tier.name}
            </div>
            <div className={`italic leading-tight text-center ${s.tag}`} style={{ color: tier.color, opacity: 0.8 }}>
              {tier.tagline}
            </div>
          </>
        )}
      </div>
      {open && (
        <div
          className="absolute z-30 -bottom-2 left-1/2 -translate-x-1/2 translate-y-full w-48 bg-navy text-white text-xs rounded-xl px-3 py-2 shadow-bubbly bubble-pop pointer-events-none"
          style={{ fontFamily: "Nunito, system-ui, sans-serif" }}
        >
          <div className="font-extrabold mb-0.5" style={{ color: tier.ring }}>{tier.name}</div>
          <div className="leading-snug">{tier.personality}</div>
          {typeof ratio === "number" && ratio > 0 && (
            <div className="mt-1 opacity-70">CP ratio: {ratio.toFixed(2)}</div>
          )}
        </div>
      )}
    </div>
  );
};

export default ChibiTier;
