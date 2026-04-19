import { useEffect, useState } from "react";

const useCountUp = (target: number, duration = 1500) => {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let start: number | null = null;
    let raf = 0;
    const step = (t: number) => {
      if (start === null) start = t;
      const progress = Math.min((t - start) / duration, 1);
      setValue(Math.floor(progress * target));
      if (progress < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
};

const StatsBar = () => {
  const schools = useCountUp(15000);
  const nationalities = useCountUp(7);

  return (
    <div className="glass rounded-2xl px-6 py-4 inline-flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-white/90 text-sm md:text-base">
      <span>
        <span className="font-display text-2xl font-bold text-white">
          {schools.toLocaleString()}+
        </span>{" "}
        Schools Analyzed
      </span>
      <span className="opacity-40">·</span>
      <span>
        <span className="font-display text-2xl font-bold text-white">
          {nationalities}
        </span>{" "}
        Nationalities
      </span>
      <span className="opacity-40">·</span>
      <span className="font-medium">Real-Time Data</span>
    </div>
  );
};

export default StatsBar;
