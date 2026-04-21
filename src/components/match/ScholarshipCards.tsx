import { ExternalLink } from "lucide-react";
import type { ScholarshipLink } from "@/lib/scholarships";

type Props = {
  foxLine: string;
  links: ScholarshipLink[];
};

const ScholarshipCards = ({ foxLine, links }: Props) => {
  if (!links.length) return null;
  return (
    <div className="space-y-2">
      <div className="bg-[hsl(var(--mint-soft))] border-2 border-[hsl(var(--mint-bg))/30] rounded-2xl px-4 py-3 text-sm font-extrabold text-navy">
        {foxLine}
      </div>
      <div className="space-y-2">
        {links.map((l) => (
          <a
            key={l.url}
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group block rounded-2xl border-2 border-navy/10 bg-white p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[hsl(var(--mint-bg))] hover:shadow-bubbly"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-lg leading-none">{l.emoji}</span>
                  <span className="font-extrabold text-navy text-sm truncate">{l.name}</span>
                </div>
                <p className="text-[12px] text-muted-foreground mt-0.5 leading-snug">
                  {l.description}
                </p>
              </div>
              <span
                className="shrink-0 inline-flex items-center gap-1 text-xs font-extrabold text-white px-3 py-1.5 rounded-full transition-transform group-hover:scale-105"
                style={{ background: "hsl(var(--mint-bg))" }}
              >
                Visit <ExternalLink className="h-3 w-3" />
              </span>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
};

export default ScholarshipCards;
