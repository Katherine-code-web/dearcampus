import { Button } from "@/components/ui/button";
import { X } from "lucide-react";

type Props = {
  onClose: () => void;
};

const ResultsPanel = ({ onClose }: Props) => {
  return (
    <div className="h-full flex flex-col bg-card border-l border-border animate-fade-in">
      <div className="p-5 border-b border-border flex items-center justify-between">
        <h2 className="font-display text-xl font-bold text-foreground">
          🏆 Your Top 5 Matches
        </h2>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="md:hidden"
        >
          <X className="h-5 w-5" />
        </Button>
      </div>
      <div className="flex-1 overflow-y-auto p-5 space-y-3">
        <p className="text-sm text-muted-foreground">
          Results will appear here once the AI agent finishes matching.
        </p>
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground"
          >
            #{i} — pending
          </div>
        ))}
      </div>
    </div>
  );
};

export default ResultsPanel;
