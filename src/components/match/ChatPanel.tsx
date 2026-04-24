import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Send, Wrench, Check, X, Ticket, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChatMessage, ToolEvent } from "@/hooks/useAgentChat";
import ScholarshipCards from "@/components/match/ScholarshipCards";

type Props = {
  messages: ChatMessage[];
  isStreaming: boolean;
  requestCount: number;
  maxRequests: number;
  error: string | null;
  onSend: (text: string) => void;
  onQuickReply?: (prompt: string) => void;
  onNewSearch?: () => void;
  onClearChat?: () => void;
};

const ChatPanel = ({
  messages,
  isStreaming,
  requestCount,
  maxRequests,
  error,
  onSend,
  onQuickReply,
  onNewSearch,
  onClearChat,
}: Props) => {
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  const send = () => {
    const text = input.trim();
    if (!text || isStreaming) return;
    onSend(text);
    setInput("");
  };

  const remaining = Math.max(0, maxRequests - requestCount);
  const limitReached = remaining <= 0;

  // Color-coded quota pill
  const quotaTone =
    remaining >= 6
      ? "bg-teal/15 text-teal border-teal/40"
      : remaining >= 3
      ? "bg-gold/20 text-[hsl(36_90%_36%)] border-gold/50"
      : remaining >= 1
      ? "bg-coral/15 text-coral border-coral/40"
      : "bg-muted text-muted-foreground border-border";

  return (
    <div className="h-full flex flex-col bg-surface">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 md:px-6 py-3 border-b border-border bg-card">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xl">🦊</span>
          <h2 className="font-display text-sm md:text-base font-extrabold text-foreground truncate">
            Fox Advisor
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full border",
              quotaTone,
            )}
            title={`${remaining} of ${maxRequests} AI questions remaining`}
          >
            <Ticket className="h-3 w-3" />
            {remaining}/{maxRequests}
          </span>
          {messages.length > 0 && onClearChat && (
            <button
              onClick={() => {
                if (confirm("Clear the chat? Your saved profile and schools will stay.")) {
                  onClearChat();
                }
              }}
              className="text-muted-foreground hover:text-foreground p-1 rounded transition-colors"
              title="Clear chat"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 md:px-8 py-6">
        <div className="max-w-3xl mx-auto space-y-4">
          {messages.length === 0 && (
            <div className="text-center py-12">
              <div className="text-6xl mb-4 mascot-bob inline-block">🦊</div>
              <h2 className="font-display text-2xl font-bold text-navy mb-2">
                Hey there! Ready for an adventure?
              </h2>
              <p className="text-muted-foreground max-w-md mx-auto">
                Fill in your profile on the left and hit{" "}
                <span className="font-semibold text-coral">✨ Find My Top 5</span>,
                or just tell me your story below.
              </p>
            </div>
          )}

          {messages.map((m) => (
            <MessageBubble key={m.id} message={m} onQuickReply={onQuickReply} />
          ))}
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="px-4 py-2 bg-destructive/10 text-destructive text-sm border-t border-destructive/20">
          ⚠️ {error}
        </div>
      )}

      {/* Depleted state */}
      {limitReached ? (
        <div className="border-t border-border bg-card p-5">
          <div className="max-w-3xl mx-auto text-center space-y-3">
            <p className="text-sm text-foreground">
              🦊 You've used all your questions! Your results and saved schools are still here.
            </p>
            {onNewSearch && (
              <Button
                onClick={onNewSearch}
                className="gradient-teal text-white font-semibold px-6"
              >
                🔄 Start a new search (+10 questions)
              </Button>
            )}
          </div>
        </div>
      ) : (
        /* Input */
        <div className="border-t border-border bg-background p-4">
          <div className="max-w-3xl mx-auto">
            <div className="flex gap-2 items-end">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                rows={1}
                placeholder="🦊 Ask me anything — uses 1 question 🎟️"
                className="flex-1 resize-none rounded-xl border border-input bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal/30 focus:border-teal max-h-32"
              />
              <Button
                onClick={send}
                disabled={!input.trim() || isStreaming}
                className="gradient-teal text-white h-12 px-5"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex items-center justify-between mt-2 text-xs text-muted-foreground">
              <span>💡 Free tips don't use your quota — only your messages do</span>
              {isStreaming && <span className="text-teal animate-pulse">● Fox is thinking…</span>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const MessageBubble = ({
  message,
  onQuickReply,
}: {
  message: ChatMessage;
  onQuickReply?: (prompt: string) => void;
}) => {
  const isUser = message.role === "user";
  const showThinking = message.thinking && !message.content && (message.tools?.length ?? 0) === 0;

  if (isUser) {
    return (
      <div className="flex justify-end animate-fade-up">
        <div className="max-w-[80%] gradient-teal text-white rounded-2xl rounded-br-sm px-4 py-3 text-sm leading-relaxed shadow-sm whitespace-pre-wrap">
          {message.content}
        </div>
      </div>
    );
  }

  // Two-tier styling: free tip vs paid AI response.
  const isTip = message.kind === "tip";
  const bubbleClass = isTip
    ? "bg-teal/10 text-foreground border border-teal/30 rounded-2xl rounded-bl-sm px-4 py-3 text-sm leading-relaxed shadow-sm whitespace-pre-wrap"
    : "bg-[hsl(var(--lavender)/0.35)] text-foreground border border-[hsl(var(--lavender))] rounded-2xl rounded-bl-sm px-4 py-3 text-sm leading-relaxed shadow-sm whitespace-pre-wrap";

  const labelChip = isTip ? (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal/15 text-teal border border-teal/30 w-fit">
      💡 Free tip
    </span>
  ) : message.content ? (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[hsl(var(--lavender)/0.4)] text-[hsl(var(--grape))] border border-[hsl(var(--lavender))] w-fit">
      <Ticket className="h-2.5 w-2.5" /> AI · -1 🎟️
    </span>
  ) : null;

  return (
    <div className="flex gap-3 animate-fade-up">
      <div className="h-9 w-9 rounded-full gradient-sunrise flex items-center justify-center text-base shrink-0 shadow-bubbly border-2 border-white">
        🦊
      </div>
      <div className="flex-1 min-w-0 space-y-2">
        {labelChip}

        {/* Tool call chips — full list on desktop, condensed summary on mobile */}
        {(message.tools ?? []).length > 0 && (
          <>
            <div className="hidden md:flex flex-col gap-2 items-start">
              {(message.tools ?? []).map((t) => (
                <ToolChip key={t.id} tool={t} />
              ))}
            </div>
            <div className="md:hidden">
              <CondensedToolsChip tools={message.tools ?? []} />
            </div>
          </>
        )}

        {/* Thinking pulse */}
        {showThinking && <ThinkingPulse />}

        {/* Text content */}
        {message.content && <div className={bubbleClass}>{message.content}</div>}

        {/* Scholarship resource cards */}
        {message.scholarships && message.scholarships.links.length > 0 && (
          <ScholarshipCards
            foxLine={message.scholarships.foxLine}
            links={message.scholarships.links}
          />
        )}

        {/* Quick replies */}
        {message.quickReplies && message.quickReplies.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {message.quickReplies.map((qr, i) => (
              <button
                key={i}
                onClick={() => onQuickReply?.(qr.prompt)}
                className="inline-flex items-center gap-1 text-xs font-extrabold px-3 py-1.5 rounded-full text-white shadow-sm hover:scale-105 transition-transform"
                style={{ background: "hsl(var(--coral))" }}
              >
                {qr.label}
              </button>
            ))}
          </div>
        )}

        {/* Late thinking pulse */}
        {message.thinking && !showThinking && (
          <div className="text-xs text-muted-foreground flex items-center gap-1 pl-2">
            <span className="inline-flex gap-1">
              <Dot delay="0ms" />
              <Dot delay="150ms" />
              <Dot delay="300ms" />
            </span>
            <span>thinking…</span>
          </div>
        )}
      </div>
    </div>
  );
};

const ToolChip = ({ tool }: { tool: ToolEvent }) => {
  const icon =
    tool.status === "done" ? (
      <Check className="h-3.5 w-3.5" />
    ) : tool.status === "error" ? (
      <X className="h-3.5 w-3.5" />
    ) : (
      <Wrench className="h-3.5 w-3.5 animate-pulse" />
    );
  const color =
    tool.status === "done"
      ? "bg-teal/10 border-teal/30 text-teal"
      : tool.status === "error"
        ? "bg-destructive/10 border-destructive/30 text-destructive"
        : "bg-indigo/10 border-indigo/30 text-indigo";
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full border w-fit",
        "animate-[slide-in-right_0.3s_ease-out]",
        color,
      )}
      style={{ animation: "fade-up 0.3s ease-out both" }}
    >
      {icon}
      <span>{tool.summary}</span>
    </div>
  );
};

const CondensedToolsChip = ({ tools }: { tools: ToolEvent[] }) => {
  const running = tools.some((t) => t.status === "running");
  const errored = tools.filter((t) => t.status === "error").length;
  const done = tools.filter((t) => t.status === "done").length;

  // Heuristic: count tool calls that look like scholarship lookups so the
  // summary stays informative without listing each chip individually.
  const scholarshipCount = tools.filter((t) =>
    /scholarship|grant|aid/i.test(t.tool_name + " " + t.summary),
  ).length;
  const schoolCount = tools.length - scholarshipCount;

  const parts: string[] = [];
  if (schoolCount > 0) parts.push(`Analyzed ${schoolCount} school${schoolCount === 1 ? "" : "s"}`);
  if (scholarshipCount > 0)
    parts.push(`${scholarshipCount} eligible scholarship${scholarshipCount === 1 ? "" : "s"}`);
  if (parts.length === 0) parts.push(`${tools.length} step${tools.length === 1 ? "" : "s"}`);

  const label = running
    ? `Working… ${parts.join(" · ")}`
    : `${errored > 0 ? "⚠️" : "✓"} ${parts.join(" · ")}`;

  const color = running
    ? "bg-indigo/10 border-indigo/30 text-indigo"
    : errored > 0
      ? "bg-destructive/10 border-destructive/30 text-destructive"
      : "bg-teal/10 border-teal/30 text-teal";

  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full border w-fit max-w-full",
        color,
      )}
    >
      {running ? (
        <Wrench className="h-3.5 w-3.5 animate-pulse shrink-0" />
      ) : errored > 0 ? (
        <X className="h-3.5 w-3.5 shrink-0" />
      ) : (
        <Check className="h-3.5 w-3.5 shrink-0" />
      )}
      <span className="truncate">{label}</span>
    </div>
  );
};

const ThinkingPulse = () => (
  <div className="bg-card border border-border rounded-2xl rounded-bl-sm px-4 py-3 inline-flex items-center gap-3 shadow-sm">
    <span className="inline-flex gap-1">
      <Dot delay="0ms" />
      <Dot delay="150ms" />
      <Dot delay="300ms" />
    </span>
    <span className="text-sm text-muted-foreground">Fox is thinking…</span>
  </div>
);

const Dot = ({ delay }: { delay: string }) => (
  <span
    className="h-2 w-2 rounded-full bg-teal animate-pulse"
    style={{ animationDelay: delay }}
  />
);

export default ChatPanel;
