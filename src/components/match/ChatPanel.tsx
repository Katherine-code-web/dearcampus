import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Send, Wrench, Check, X } from "lucide-react";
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
};

const ChatPanel = ({
  messages,
  isStreaming,
  requestCount,
  maxRequests,
  error,
  onSend,
  onQuickReply,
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

  const limitReached = requestCount >= maxRequests;

  return (
    <div className="h-full flex flex-col bg-surface">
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

      {/* Input */}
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
              disabled={limitReached}
              placeholder="🦊 Tell me your story — where you're from, GPA, SAT, budget, what you want to study…"
              className="flex-1 resize-none rounded-xl border border-input bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal/30 focus:border-teal max-h-32 disabled:opacity-50"
            />
            <Button
              onClick={send}
              disabled={!input.trim() || isStreaming || limitReached}
              className="gradient-teal text-white h-12 px-5"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex items-center justify-between mt-2 text-xs text-muted-foreground">
            <span>
              {requestCount}/{maxRequests} questions used
            </span>
            {isStreaming && <span className="text-teal animate-pulse">● Agent working…</span>}
          </div>
        </div>
      </div>
    </div>
  );
};

const MessageBubble = ({ message, onQuickReply }: { message: ChatMessage; onQuickReply?: (prompt: string) => void }) => {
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

  return (
      <div className="flex gap-3 animate-fade-up">
        <div className="h-9 w-9 rounded-full gradient-sunrise flex items-center justify-center text-base shrink-0 shadow-bubbly border-2 border-white">
          🦊
        </div>
      <div className="flex-1 min-w-0 space-y-2">
        {/* Tool call chips */}
        {(message.tools ?? []).map((t) => (
          <ToolChip key={t.id} tool={t} />
        ))}

        {/* Thinking pulse */}
        {showThinking && <ThinkingPulse />}

        {/* Text content */}
        {message.content && (
          <div className="bg-card text-foreground border border-border rounded-2xl rounded-bl-sm px-4 py-3 text-sm leading-relaxed shadow-sm whitespace-pre-wrap">
            {message.content}
          </div>
        )}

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

        {/* Late thinking pulse (after some tools/content already streamed) */}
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
      style={{
        animation: "fade-up 0.3s ease-out both",
      }}
    >
      {icon}
      <span>{tool.summary}</span>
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
    <span className="text-sm text-muted-foreground">Agent is thinking…</span>
  </div>
);

const Dot = ({ delay }: { delay: string }) => (
  <span
    className="h-2 w-2 rounded-full bg-teal animate-pulse"
    style={{ animationDelay: delay }}
  />
);

export default ChatPanel;
