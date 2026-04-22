// Scholarship Negotiator scoring helpers.
// All math lives here so UI code stays focused on rendering.

export type LeverageInputs = {
  /** Annual sticker / estimated cost for the target school. */
  targetCost?: number;
  /** Annual costs for the user's other top schools (peer set). */
  peerCosts: number[];
  /** User's GPA. */
  userGpa?: number;
  /** Target school's 75th-percentile admitted GPA, when known. */
  gpa75th?: number;
};

export type LeverageBreakdown = {
  total: number;                  // 0-100
  peer_pressure: number;          // 0-35
  price_gap: number;              // 0-45
  profile_strength: number | null; // 0-20, or null when fallback applied
  rationale: string[];
  /** True when gpa75th was missing → other components were proportionally scaled. */
  fallbackApplied: boolean;
};

/* ───────── component caps ───────── */
const CAP_PEER = 35;
const CAP_PRICE = 45;
const CAP_PROFILE = 20;

const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/* ───────── continuous profile-strength score ─────────
 * Linear interpolation on (userGpa − gpa75th) over [-0.60, +0.60] → [0, 20]. */
export const calculate_profile_strength = (
  user_gpa: number,
  gpa_75th: number,
): number => {
  const delta = user_gpa - gpa_75th;
  if (delta <= -0.6) return 0;
  if (delta >= 0.6) return CAP_PROFILE;
  const t = (delta + 0.6) / 1.2; // 0..1
  return round1(t * CAP_PROFILE);
};

/* ───────── peer-pressure component ─────────
 * Higher when the target costs noticeably more than the user's peer schools —
 * that price delta is the user's strongest negotiation chip. */
const calc_peer_pressure = (targetCost: number, peerCosts: number[]): number => {
  const peers = peerCosts.filter((c) => typeof c === "number" && c > 0);
  if (!peers.length || !targetCost) return 0;
  const cheapestPeer = Math.min(...peers);
  if (cheapestPeer >= targetCost) return 0;
  // 0% gap → 0 pts, ≥30% cheaper peer → full 35 pts
  const gap = (targetCost - cheapestPeer) / targetCost;
  return round1(clamp(gap / 0.3, 0, 1) * CAP_PEER);
};

/* ───────── price-gap component ─────────
 * Distance from the peer median — large outliers above the median get more leverage. */
const calc_price_gap = (targetCost: number, peerCosts: number[]): number => {
  const peers = peerCosts.filter((c) => typeof c === "number" && c > 0);
  if (!peers.length || !targetCost) return 0;
  const sorted = [...peers].sort((a, b) => a - b);
  const median =
    sorted.length % 2
      ? sorted[(sorted.length - 1) / 2]
      : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  if (median <= 0 || targetCost <= median) return 0;
  // 0% above median → 0 pts, ≥40% above → full 45 pts
  const gap = (targetCost - median) / median;
  return round1(clamp(gap / 0.4, 0, 1) * CAP_PRICE);
};

/* ───────── orchestrator ───────── */
export const calculate_leverage = (input: LeverageInputs): LeverageBreakdown => {
  const peerPressure = calc_peer_pressure(input.targetCost ?? 0, input.peerCosts);
  const priceGap = calc_price_gap(input.targetCost ?? 0, input.peerCosts);

  const hasGpaInputs =
    typeof input.userGpa === "number" &&
    input.userGpa > 0 &&
    typeof input.gpa75th === "number" &&
    input.gpa75th > 0;

  const rationale: string[] = [];
  let profileStrength: number | null = null;
  let total = 0;
  let fallbackApplied = false;

  if (hasGpaInputs) {
    profileStrength = calculate_profile_strength(input.userGpa!, input.gpa75th!);
    total = peerPressure + priceGap + profileStrength;
    rationale.push(
      `Profile strength: ${profileStrength}/20 from GPA delta (user GPA vs school 75th percentile GPA).`,
    );
  } else {
    // Fallback: proportionally scale the remaining two so the score still spans 0-100.
    fallbackApplied = true;
    const scale = 100 / (CAP_PEER + CAP_PRICE);
    total = round1((peerPressure + priceGap) * scale);
    rationale.push(
      "Profile strength skipped (school 75th-percentile GPA unavailable) — peer pressure and price gap rescaled to 100.",
    );
  }

  rationale.push(
    `Peer pressure: ${peerPressure}/35 — cheapest comparable school vs this target.`,
    `Price gap: ${priceGap}/45 — how far this school sits above the peer median.`,
  );

  return {
    total: round1(clamp(total, 0, 100)),
    peer_pressure: peerPressure,
    price_gap: priceGap,
    profile_strength: profileStrength,
    rationale,
    fallbackApplied,
  };
};

/* ───────── tone helper for the UI ───────── */
export const leverageBand = (
  total: number,
): { label: string; emoji: string; tone: "green" | "gold" | "coral" } => {
  if (total >= 70) return { label: "Strong leverage", emoji: "🔥", tone: "green" };
  if (total >= 40) return { label: "Some leverage", emoji: "💪", tone: "gold" };
  return { label: "Limited leverage", emoji: "🤝", tone: "coral" };
};
