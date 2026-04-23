import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import Navbar from "@/components/Navbar";
import Mascot from "@/components/Mascot";
import ProfileSidebar from "@/components/match/ProfileSidebar";
import ChatPanel from "@/components/match/ChatPanel";
import ResultsPanel from "@/components/match/ResultsPanel";
import AuditPanel from "@/components/match/AuditPanel";
import { useProfile, composeProfileMessage } from "@/context/ProfileContext";
import { useLocation } from "react-router-dom";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Menu, Trophy, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Sparkles } from "lucide-react";
import { useAgentChat, type TopFiveSchool } from "@/hooks/useAgentChat";
import { rebucketByStrategy, strategySummary, type TierStrategy } from "@/lib/strategy";
import { TIPS, pickTipFor } from "@/lib/foxTips";
import { computeStrength } from "@/lib/profileStrength";

const MatchInner = () => {
  const { profile, setProfile, restoredFromStorage } = useProfile();
  const location = useLocation();
  const [showResults, setShowResults] = useState(false);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [resultsSheetOpen, setResultsSheetOpen] = useState(false);
  const [auditSheetOpen, setAuditSheetOpen] = useState(false);
  const [rightTab, setRightTab] = useState<"results" | "audit">("results");
  const [profileCollapsed, setProfileCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const {
    messages,
    isStreaming,
    requestCount,
    maxRequests,
    topFive,
    setTopFive,
    originalTopFive,
    finalMatch,
    error,
    sendMessage,
    pushAssistantTip,
    pushTip,
    resetSearch,
    reapplyStrategy,
    restoredFromStorage: chatRestored,
  } = useAgentChat();

  const profileCompleteness = useMemo(() => computeStrength(profile).overall, [profile]);

  const handleSaveExtracurriculars = (next: string) => {
    setProfile((p) => ({ ...p, extracurriculars: next }));
    // Re-rank against the existing pool so the Top 5 visibly refreshes.
    const result = reapplyStrategy(profile.tierStrategy, { ...profile, extracurriculars: next });
    if (result) {
      toast.success("🦊 Got it! Refreshed your Top 5 with that extra context 🎉");
    } else {
      toast.success("🦊 Saved! Your next match will use these activities.");
    }
  };

  // One-time welcome-back toast when profile was restored.
  const welcomedRef = useRef(false);
  useEffect(() => {
    if ((restoredFromStorage || chatRestored) && !welcomedRef.current) {
      welcomedRef.current = true;
      const remaining = maxRequests - requestCount;
      toast.success(
        chatRestored
          ? `🦊 Welcome back! You have ${remaining} questions left 🎟️`
          : "🦊 Welcome back! Your profile is ready to go!",
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restoredFromStorage, chatRestored]);

  // Auto-trigger Fox Advisor when arriving from the homepage onboarding flow.
  // We require: location.state.autostart === true, a non-empty profile,
  // no streaming in flight, and that we haven't already auto-fired this mount.
  const autostartedRef = useRef(false);
  useEffect(() => {
    const flag = (location.state as { autostart?: boolean } | null)?.autostart;
    if (!flag || autostartedRef.current) return;
    if (!profile.nationality || !profile.field) return;
    if (isStreaming) return;
    autostartedRef.current = true;
    // Strip the flag so a refresh / back-nav doesn't re-fire.
    window.history.replaceState({}, "");
    const msg = composeProfileMessage(profile);
    sendMessage(msg, profile);
    toast.success("🦊 Fox is on it — finding your Top 5!");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state, profile.nationality, profile.field, isStreaming]);

  /* ───── Tip engine — fires free Fox tips based on UI state ───── */
  const tipCtx = useMemo(
    () => ({
      profile,
      hasResults: !!(topFive && topFive.length > 0),
      remaining: maxRequests - requestCount,
      messageCount: messages.length,
      profileCompleteness,
    }),
    [profile, topFive, requestCount, maxRequests, messages.length, profileCompleteness],
  );

  // Track which tips have already fired in THIS render lifetime so we don't
  // re-evaluate against a stale set. The hook itself also persists.
  const firedThisLifetime = useRef<Set<string>>(new Set());
  useEffect(() => {
    const id = pickTipFor(tipCtx, firedThisLifetime.current);
    if (!id) return;
    const tip = TIPS[id];
    firedThisLifetime.current.add(id);
    pushTip(id, tip.content, tip.quickReplies);
  }, [tipCtx, pushTip]);

  const handleApplyStrategy = () => {
    const source = originalTopFive ?? topFive;
    if (!source) return;
    const next = rebucketByStrategy(source, profile.tierStrategy);
    setTopFive(next);
    const t = profile.tierStrategy;
    toast.success(
      `🎯 Updated to ${t.safety} Safety, ${t.target} Target, ${t.reach} Reach school${t.reach === 1 ? "" : "s"}!`,
    );
  };

  /** Recovery: relax to nearest feasible mix and re-rank the existing pool. */
  const handleUseNearestMix = (mix: TierStrategy) => {
    setProfile((p) => ({ ...p, tierStrategy: mix }));
    const source = originalTopFive ?? topFive;
    if (source) {
      const next = rebucketByStrategy(source, mix);
      setTopFive(next);
    }
    toast.success(`🎯 Relaxed to nearest feasible mix: ${strategySummary(mix)}`);
  };

  /** Recovery: open the strategy editor (mobile sheet or desktop sidebar). */
  const handleEditStrategy = () => {
    setProfileSheetOpen(true);
    setProfileCollapsed(false);
    setTimeout(() => {
      document
        .querySelector('[data-strategy-mixer], #strategy-mixer')
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 200);
  };

  /** Recovery: ask the agent to broaden filters and re-search. */
  const handleBroadenPool = () => {
    const t = profile.tierStrategy;
    sendMessage(
      `Please broaden my candidate pool so we can hit a ${t.safety}-${t.target}-${t.reach} mix: ` +
        `consider more states (in-state and nearby), include more public universities, and loosen ` +
        `selectivity filters. Then re-rank my Top 5.`,
      profile,
    );
    toast.success("🦊 Broadening your search — re-ranking soon!");
  };

  const handleReachTip = (school: TopFiveSchool, savings: number) => {
    const ap = Math.round((school.admission_probability ?? 0) * 100);
    const savingsText =
      savings > 0
        ? `but with $${Math.round(savings).toLocaleString()} in aid, it's worth a shot!`
        : "but the right scholarships could close the cost gap!";
    pushAssistantTip(
      `🦊 Heads up! ${school.school_name} only admits ${ap}% — ${savingsText} Want me to find scholarships to close the gap?`,
      [
        {
          label: "💰 Yes, find scholarships!",
          prompt: `Find scholarships I can apply for at ${school.school_name}`,
        },
      ],
    );
  };

  const handleQuickReply = (prompt: string) => {
    sendMessage(prompt, profile);
  };

  /** "Start a new search" — clears chat/quota/schools/tips, keeps profile. */
  const handleNewSearch = () => {
    if (
      !confirm(
        "Start a new search? This clears your chat and gives you 10 fresh questions. Your profile and strategy stay.",
      )
    )
      return;
    resetSearch();
    setShowResults(false);
    setResultsSheetOpen(false);
    firedThisLifetime.current = new Set();
    toast.success("🦊 Fresh start! 10 questions ready 🎟️");
  };

  const handleClearChat = () => {
    resetSearch();
    setShowResults(false);
    setResultsSheetOpen(false);
    firedThisLifetime.current = new Set();
  };

  const handleAskFollowUp = () => {
    setResultsSheetOpen(false);
    setTimeout(() => {
      const input = document.querySelector<HTMLTextAreaElement>('textarea, input[type="text"]');
      input?.focus();
      input?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
  };

  // Auto-open results panel when Top 5 arrives
  useEffect(() => {
    if (topFive && topFive.length > 0) {
      setShowResults(true);
      setResultsSheetOpen(true);
    }
  }, [topFive]);

  const handleSend = (text: string) => {
    sendMessage(text, profile);
    setProfileSheetOpen(false);
  };

  return (
    <div className="h-screen flex flex-col bg-surface overflow-hidden">
      <Navbar />

      {/* Mobile action bar */}
      <div className="md:hidden flex items-center justify-between gap-2 px-4 pt-20 pb-3 border-b border-border bg-background">
        <Sheet open={profileSheetOpen} onOpenChange={setProfileSheetOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="sm">
              <Menu className="h-4 w-4 mr-2" /> Profile
            </Button>
          </SheetTrigger>
          <SheetContent side="top" className="h-[90vh] p-0 overflow-hidden">
            <ProfileSidebar
              onSendProfile={handleSend}
              onApplyStrategy={handleApplyStrategy}
              showApplyStrategy={!!(topFive && topFive.length > 0)}
            />
          </SheetContent>
        </Sheet>

        <div className="flex items-center gap-2">
          <Sheet open={auditSheetOpen} onOpenChange={setAuditSheetOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm">
                <Sparkles className="h-4 w-4 mr-1.5" /> Audit
              </Button>
            </SheetTrigger>
            <SheetContent side="bottom" className="h-[85vh] p-0 overflow-hidden">
              <AuditPanel
                topFive={topFive}
                onFocusProfile={() => {
                  setAuditSheetOpen(false);
                  setProfileSheetOpen(true);
                }}
              />
            </SheetContent>
          </Sheet>

          {topFive && topFive.length > 0 && (
            <Sheet open={resultsSheetOpen} onOpenChange={setResultsSheetOpen}>
              <SheetTrigger asChild>
                <Button size="sm" className="gradient-teal text-white">
                  <Trophy className="h-4 w-4 mr-2" /> Top 5
                </Button>
              </SheetTrigger>
              <SheetContent side="bottom" className="h-[85vh] p-0 overflow-hidden">
                <ResultsPanel
                  topFive={topFive}
                  candidatePool={originalTopFive}
                  finalMatch={finalMatch}
                  strategy={profile.tierStrategy}
                  field={profile.field}
                  budget={profile.budget}
                  onApplyStrategy={handleApplyStrategy}
                  onUseNearestMix={handleUseNearestMix}
                  onEditStrategy={handleEditStrategy}
                  onBroadenPool={handleBroadenPool}
                  onClose={() => setResultsSheetOpen(false)}
                  onNewSearch={handleNewSearch}
                  onAskFollowUp={handleAskFollowUp}
                  onReachTip={handleReachTip}
                  profileCompleteness={profileCompleteness}
                  extracurriculars={profile.extracurriculars}
                  onSaveExtracurriculars={handleSaveExtracurriculars}
                />
              </SheetContent>
            </Sheet>
          )}
        </div>
      </div>

      {/* Desktop 3-panel grid */}
      <div
        className="flex-1 hidden md:grid overflow-hidden pt-16"
        style={{
          gridTemplateColumns: `${profileCollapsed ? "48px" : "300px"} 1fr ${rightCollapsed ? "48px" : "380px"}`,
        }}
      >
        {profileCollapsed ? (
          <aside className="border-r border-border bg-card flex flex-col items-center py-4 gap-3 shadow-card">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setProfileCollapsed(false)}
              title="Expand profile"
              aria-label="Expand profile"
            >
              <PanelLeftOpen className="h-5 w-5" />
            </Button>
            <span
              className="text-xs font-semibold text-muted-foreground tracking-wider"
              style={{ writingMode: "vertical-rl" }}
            >
              📋 Profile
            </span>
          </aside>
        ) : (
          <aside className="border-r border-border overflow-hidden shadow-card relative">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setProfileCollapsed(true)}
              className="absolute top-3 right-2 z-10 h-7 w-7"
              title="Collapse profile"
              aria-label="Collapse profile"
            >
              <PanelLeftClose className="h-4 w-4" />
            </Button>
            <ProfileSidebar
              onSendProfile={(msg) => {
                handleSend(msg);
                setProfileCollapsed(true);
              }}
              onApplyStrategy={handleApplyStrategy}
              showApplyStrategy={!!(topFive && topFive.length > 0)}
            />
          </aside>
        )}
        <section className="overflow-hidden">
          <ChatPanel
            messages={messages}
            isStreaming={isStreaming}
            requestCount={requestCount}
            maxRequests={maxRequests}
            error={error}
            onSend={handleSend}
            onQuickReply={handleQuickReply}
            onNewSearch={handleNewSearch}
            onClearChat={handleClearChat}
          />
        </section>
        {rightCollapsed ? (
          <aside className="border-l border-border bg-card flex flex-col items-center py-4 gap-3 shadow-card">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setRightCollapsed(false)}
              title="Expand results"
              aria-label="Expand results"
            >
              <PanelRightOpen className="h-5 w-5" />
            </Button>
            <span
              className="text-xs font-semibold text-muted-foreground tracking-wider"
              style={{ writingMode: "vertical-rl" }}
            >
              🏆 Top 5 / Audit
            </span>
          </aside>
        ) : (
          <aside className="overflow-hidden border-l border-border bg-card relative">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setRightCollapsed(true)}
              className="absolute top-3 right-2 z-10 h-7 w-7"
              title="Collapse results"
              aria-label="Collapse results"
            >
              <PanelRightClose className="h-4 w-4" />
            </Button>
            <Tabs
              value={rightTab}
              onValueChange={(v) => setRightTab(v as "results" | "audit")}
              className="h-full flex flex-col"
            >
              <TabsList className="grid grid-cols-2 mx-3 mt-3 mr-10">
                <TabsTrigger value="results" disabled={!showResults}>
                  <Trophy className="h-4 w-4 mr-1.5" /> Top 5
                </TabsTrigger>
                <TabsTrigger value="audit">
                  <Sparkles className="h-4 w-4 mr-1.5" /> AI Audit
                </TabsTrigger>
              </TabsList>
              <TabsContent value="results" className="flex-1 overflow-hidden mt-2 data-[state=inactive]:hidden">
                {showResults ? (
                  <ResultsPanel
                    topFive={topFive}
                    candidatePool={originalTopFive}
                    finalMatch={finalMatch}
                    strategy={profile.tierStrategy}
                    field={profile.field}
                    budget={profile.budget}
                    onApplyStrategy={handleApplyStrategy}
                    onUseNearestMix={handleUseNearestMix}
                    onEditStrategy={handleEditStrategy}
                    onBroadenPool={handleBroadenPool}
                    onClose={() => setShowResults(false)}
                    onNewSearch={handleNewSearch}
                    onAskFollowUp={handleAskFollowUp}
                    onReachTip={handleReachTip}
                    profileCompleteness={profileCompleteness}
                    extracurriculars={profile.extracurriculars}
                    onSaveExtracurriculars={handleSaveExtracurriculars}
                  />
                ) : (
                  <div className="p-6 text-sm text-muted-foreground">
                    Generate your Top 5 to see results here.
                  </div>
                )}
              </TabsContent>
              <TabsContent value="audit" className="flex-1 overflow-hidden mt-2 data-[state=inactive]:hidden">
                <AuditPanel topFive={topFive} />
              </TabsContent>
            </Tabs>
          </aside>
        )}
      </div>

      {/* Mobile chat (always visible) */}
      <div className="flex-1 md:hidden overflow-hidden">
        <ChatPanel
          messages={messages}
          isStreaming={isStreaming}
          requestCount={requestCount}
          maxRequests={maxRequests}
          error={error}
          onSend={handleSend}
          onQuickReply={handleQuickReply}
          onNewSearch={handleNewSearch}
          onClearChat={handleClearChat}
        />
      </div>
      <Mascot />
    </div>
  );
};

const Match = () => <MatchInner />;

export default Match;
