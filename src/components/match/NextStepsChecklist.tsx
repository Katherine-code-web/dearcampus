import { useEffect, useState } from "react";

const STORAGE_KEY = "dearuni_next_steps_v1";

const STEPS: { id: string; label: string }[] = [
  { id: "report", label: "Download your counselor report" },
  { id: "research", label: "Research each school's program page" },
  { id: "deadlines", label: "Check application deadlines (most due Jan 1)" },
  { id: "essay", label: "Start your Common App essay" },
  { id: "recs", label: "Request recommendation letters (takes 4-6 weeks)" },
];

const NextStepsChecklist = () => {
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setChecked(JSON.parse(raw));
    } catch {
      /* ignore */
    }
  }, []);

  const toggle = (id: string) => {
    setChecked((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const done = STEPS.filter((s) => checked[s.id]).length;

  return (
    <div
      className="rounded-3xl border-2 p-4 shadow-bubbly bg-white"
      style={{ borderColor: "hsl(var(--mint-bg) / 0.45)" }}
    >
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-display text-base text-navy">Your Next Steps 🗺️</h3>
        <span className="text-[11px] font-extrabold text-muted-foreground">
          {done}/{STEPS.length}
        </span>
      </div>
      <ul className="space-y-2">
        {STEPS.map((s) => {
          const isDone = !!checked[s.id];
          return (
            <li key={s.id}>
              <label className="flex items-start gap-2 cursor-pointer group">
                <input
                  type="checkbox"
                  checked={isDone}
                  onChange={() => toggle(s.id)}
                  className="mt-0.5 h-4 w-4 rounded border-2 border-navy/30 accent-[hsl(var(--mint-bg))] cursor-pointer"
                />
                <span
                  className={`text-sm leading-snug ${
                    isDone
                      ? "line-through text-muted-foreground"
                      : "text-foreground/90 group-hover:text-navy"
                  }`}
                >
                  {s.label}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default NextStepsChecklist;
