import { useMemo } from "react";

const EMOJIS = ["✨", "⭐", "🌟", "💫", "✦"];

const Particles = ({ count = 18 }: { count?: number }) => {
  const items = useMemo(
    () =>
      Array.from({ length: count }).map((_, i) => ({
        id: i,
        left: Math.random() * 100,
        size: 12 + Math.random() * 18,
        delay: Math.random() * 12,
        duration: 14 + Math.random() * 14,
        emoji: EMOJIS[Math.floor(Math.random() * EMOJIS.length)],
        opacity: 0.4 + Math.random() * 0.4,
      })),
    [count],
  );

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {items.map((p) => (
        <span
          key={p.id}
          className="particle"
          style={{
            left: `${p.left}%`,
            fontSize: p.size,
            animationDuration: `${p.duration}s`,
            animationDelay: `${p.delay}s`,
            opacity: p.opacity,
          }}
        >
          {p.emoji}
        </span>
      ))}
    </div>
  );
};

export default Particles;
