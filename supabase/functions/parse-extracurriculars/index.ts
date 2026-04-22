// Lovable AI-powered extracurricular parser with deterministic regex fallback.
//
// Request:  { text: string, field?: string }
// Response: { activities: Activity[], source: "ai" | "regex" }
//
// Strategy:
//  1) If LOVABLE_API_KEY is set, ask Gemini Flash via tool-calling to return
//     a structured array of activities.
//  2) On any failure (rate-limit, payment, malformed JSON, missing key) we
//     transparently fall back to the in-function regex parser. The client
//     sees the same response shape either way, just with `source: "regex"`.
//
// Important: the regex fallback is duplicated here (rather than imported from
// src/) because edge functions run in Deno and cannot import from the React
// app. We keep it intentionally small and aligned with src/lib/extracurriculars/parser.ts.

// deno-lint-ignore-file no-explicit-any

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type ActivityCategory =
  | "leadership"
  | "community_service"
  | "research"
  | "arts"
  | "sports"
  | "work"
  | "family_responsibility"
  | "entrepreneurship"
  | "other";

type ActivityRole = "member" | "officer" | "captain" | "founder" | "lead" | "other";
type ActivityImpactScope = "school" | "city" | "state" | "national" | "international" | "unknown";

interface Activity {
  name: string;
  category: ActivityCategory;
  role: ActivityRole;
  grades: string[];
  years: number;
  hoursPerWeek: number | null;
  weeksPerYear: number | null;
  impactScope: ActivityImpactScope;
  impactMetric: string;
  awards: string[];
  majorRelated: boolean | null;
  confidence: number;
  rawText: string;
}

// ─────────────────────────────────────────────────────────────────────
// Regex fallback (mirrors src/lib/extracurriculars/parser.ts)
// ─────────────────────────────────────────────────────────────────────

const CATEGORY_KW: Record<ActivityCategory, string[]> = {
  leadership: ["student council", "class president", "leadership", "ambassador"],
  community_service: ["volunteer", "tutor", "mentoring", "service", "charity", "nonprofit"],
  research: ["research", "lab", "rsi", "regeneron", "science fair", "thesis", "publication"],
  arts: ["band", "orchestra", "choir", "theater", "theatre", "drama", "dance", "art", "music", "film"],
  sports: ["soccer", "football", "basketball", "baseball", "tennis", "swim", "track", "varsity"],
  work: ["intern", "internship", "part-time", "part time", "job", "employed", "freelance"],
  family_responsibility: ["caregiver", "babysit", "sibling care", "family business"],
  entrepreneurship: ["founded", "founder", "startup", "co-founded", "launched", "ceo"],
  other: [],
};

function detectCategory(seg: string): { category: ActivityCategory; confidence: number } {
  const text = seg.toLowerCase();
  let best: { category: ActivityCategory; hits: number } = { category: "other", hits: 0 };
  (Object.keys(CATEGORY_KW) as ActivityCategory[]).forEach((cat) => {
    const hits = CATEGORY_KW[cat].reduce((n, kw) => (text.includes(kw) ? n + 1 : n), 0);
    if (hits > best.hits) best = { category: cat, hits };
  });
  return {
    category: best.category,
    confidence: best.hits === 0 ? 0.3 : Math.min(0.9, 0.5 + best.hits * 0.2),
  };
}

function detectRole(seg: string): ActivityRole {
  if (/\b(founder|co[-\s]?founder|founded)\b/i.test(seg)) return "founder";
  if (/\b(captain)\b/i.test(seg)) return "captain";
  if (/\b(team lead|lead\b|leader)\b/i.test(seg)) return "lead";
  if (/\b(president|vice[-\s]?president|treasurer|secretary|officer|chair)\b/i.test(seg)) return "officer";
  if (/\b(member|participant|player|volunteer)\b/i.test(seg)) return "member";
  return "other";
}

function detectScope(seg: string): ActivityImpactScope {
  if (/\b(international|world|global|olympiad)\b/i.test(seg)) return "international";
  if (/\b(national|nationals)\b/i.test(seg)) return "national";
  if (/\b(state|regional|region)\b/i.test(seg)) return "state";
  if (/\b(city|county|local)\b/i.test(seg)) return "city";
  if (/\b(school[-\s]?wide|schoolwide|class|campus)\b/i.test(seg)) return "school";
  return "unknown";
}

function detectGrades(seg: string): string[] {
  const grades = new Set<string>();
  const range = seg.match(/grade[s]?\s*(\d{1,2})\s*[-–to]+\s*(\d{1,2})/i);
  if (range) {
    const lo = parseInt(range[1], 10);
    const hi = parseInt(range[2], 10);
    if (lo > 0 && hi >= lo && hi <= 12) for (let g = lo; g <= hi; g++) grades.add(String(g));
  }
  return [...grades].sort();
}

function detectYears(seg: string, grades: string[]): number {
  if (grades.length > 0) return grades.length;
  const m = seg.match(/(\d+(?:\.\d+)?)\s*(?:\+)?\s*(?:year|yr)s?/i);
  if (m) return Math.min(8, parseFloat(m[1]));
  return 0;
}

function detectHours(seg: string): number | null {
  const m = seg.match(/(\d+(?:\.\d+)?)\s*(?:hr|hrs|hour|hours)\s*\/?\s*(?:wk|week)/i);
  return m ? parseFloat(m[1]) : null;
}

function detectAwards(seg: string): string[] {
  const found = new Set<string>();
  const patterns = [
    /\b(\d+(?:st|nd|rd|th)\s*place)\b/gi,
    /\b(gold|silver|bronze)\s*(?:medal)?\b/gi,
    /\b(award|prize|honors?|recognition|trophy|champion|finalist|winner)\b/gi,
  ];
  for (const re of patterns) {
    for (const m of seg.matchAll(re)) found.add(m[0].toLowerCase());
  }
  return [...found];
}

function regexParse(text: string, field?: string): Activity[] {
  if (!text?.trim()) return [];
  const segments = text
    .split(/\n+|;|\s+\|\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);

  return segments.map((seg) => {
    const { category, confidence: catConfidence } = detectCategory(seg);
    const grades = detectGrades(seg);
    const years = detectYears(seg, grades);
    const hours = detectHours(seg);
    const role = detectRole(seg);
    const scope = detectScope(seg);
    const awards = detectAwards(seg);
    const majorRelated =
      field && new RegExp(field.split(/\s+/)[0] ?? "", "i").test(seg) ? true : field ? false : null;

    const structural =
      (role !== "other" ? 0.2 : 0) +
      (grades.length > 0 || years > 0 ? 0.2 : 0) +
      (hours != null ? 0.15 : 0) +
      (scope !== "unknown" ? 0.15 : 0) +
      (awards.length > 0 ? 0.15 : 0);
    const confidence = Math.max(0.15, Math.min(1, (catConfidence + structural) / 2 + 0.1));

    return {
      name: seg.replace(/[,;].*$/, "").slice(0, 80) || "Activity",
      category,
      role,
      grades,
      years,
      hoursPerWeek: hours,
      weeksPerYear: null,
      impactScope: scope,
      impactMetric: "",
      awards,
      majorRelated,
      confidence: Math.round(confidence * 100) / 100,
      rawText: seg,
    };
  });
}

// ─────────────────────────────────────────────────────────────────────
// AI parser (Lovable AI Gateway, structured tool call)
// ─────────────────────────────────────────────────────────────────────

const ACTIVITY_TOOL = {
  type: "function",
  function: {
    name: "extract_activities",
    description: "Return the structured list of extracurricular activities parsed from the user's text.",
    parameters: {
      type: "object",
      properties: {
        activities: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              category: {
                type: "string",
                enum: [
                  "leadership", "community_service", "research", "arts", "sports",
                  "work", "family_responsibility", "entrepreneurship", "other",
                ],
              },
              role: {
                type: "string",
                enum: ["member", "officer", "captain", "founder", "lead", "other"],
              },
              grades: { type: "array", items: { type: "string" } },
              years: { type: "number" },
              hoursPerWeek: { type: ["number", "null"] },
              weeksPerYear: { type: ["number", "null"] },
              impactScope: {
                type: "string",
                enum: ["school", "city", "state", "national", "international", "unknown"],
              },
              impactMetric: { type: "string" },
              awards: { type: "array", items: { type: "string" } },
              majorRelated: { type: ["boolean", "null"] },
              confidence: { type: "number", minimum: 0, maximum: 1 },
              rawText: { type: "string" },
            },
            required: [
              "name", "category", "role", "grades", "years", "hoursPerWeek",
              "weeksPerYear", "impactScope", "impactMetric", "awards",
              "majorRelated", "confidence", "rawText",
            ],
            additionalProperties: false,
          },
        },
      },
      required: ["activities"],
      additionalProperties: false,
    },
  },
} as const;

async function aiParse(text: string, field: string | undefined, apiKey: string): Promise<Activity[] | null> {
  const systemPrompt = `You extract structured extracurricular activities from a high school student's free-text description.
For each distinct activity, return one entry with normalized fields.
- "category" must be one of the enum values.
- "role" should reflect the highest leadership level (founder > captain > lead > officer > member > other).
- "grades" uses ["9","10","11","12"]; if only duration is given, leave grades empty and set "years".
- "impactScope" reflects the geographic reach of any award/competition or activity influence.
- "impactMetric" is a short measurable phrase (e.g. "led 8 students", "raised $5,000"). Empty string if none.
- "awards" lists distinct recognitions; lowercase, deduplicated.
- "majorRelated" is true only if the activity is clearly tied to the student's intended field${field ? ` ("${field}")` : ""}.
- "confidence" reflects how sure YOU are about the extracted fields (0..1).
- "rawText" is the verbatim segment from the input text this activity was parsed from.
Return ONLY a tool call to extract_activities. Never include narrative text.`;

  const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: text },
      ],
      tools: [ACTIVITY_TOOL],
      tool_choice: { type: "function", function: { name: "extract_activities" } },
    }),
  });

  if (!resp.ok) {
    const body = await resp.text().catch(() => "");
    console.warn("[parse-extracurriculars] AI gateway non-OK:", resp.status, body.slice(0, 200));
    if (resp.status === 429 || resp.status === 402) {
      // Bubble up so the caller can decide whether to surface to the user.
      throw new Error(`ai_gateway_${resp.status}`);
    }
    return null;
  }

  const json = await resp.json().catch(() => null);
  const call = json?.choices?.[0]?.message?.tool_calls?.[0];
  const argsStr = call?.function?.arguments;
  if (!argsStr) return null;
  try {
    const parsed = JSON.parse(argsStr);
    const arr = Array.isArray(parsed?.activities) ? parsed.activities : [];
    // Defensive: clamp confidence and stringify primitive fields.
    return arr.map((a: any) => ({
      name: String(a.name ?? "Activity").slice(0, 120),
      category: a.category ?? "other",
      role: a.role ?? "other",
      grades: Array.isArray(a.grades) ? a.grades.map(String) : [],
      years: Number.isFinite(a.years) ? Number(a.years) : 0,
      hoursPerWeek: a.hoursPerWeek == null ? null : Number(a.hoursPerWeek),
      weeksPerYear: a.weeksPerYear == null ? null : Number(a.weeksPerYear),
      impactScope: a.impactScope ?? "unknown",
      impactMetric: String(a.impactMetric ?? ""),
      awards: Array.isArray(a.awards) ? a.awards.map(String) : [],
      majorRelated: typeof a.majorRelated === "boolean" ? a.majorRelated : null,
      confidence: Math.max(0, Math.min(1, Number(a.confidence ?? 0.5))),
      rawText: String(a.rawText ?? ""),
    })) as Activity[];
  } catch (err) {
    console.warn("[parse-extracurriculars] failed to parse tool args", err);
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────
// HTTP handler
// ─────────────────────────────────────────────────────────────────────

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const text: string = typeof body?.text === "string" ? body.text : "";
    const field: string | undefined = typeof body?.field === "string" ? body.field : undefined;

    if (!text.trim()) {
      return new Response(JSON.stringify({ activities: [], source: "regex" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (text.length > 4000) {
      return new Response(JSON.stringify({ error: "Text too long (max 4000 chars)." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (apiKey) {
      try {
        const aiActivities = await aiParse(text, field, apiKey);
        if (aiActivities && aiActivities.length > 0) {
          return new Response(JSON.stringify({ activities: aiActivities, source: "ai" }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg === "ai_gateway_429") {
          return new Response(
            JSON.stringify({ error: "Rate limit exceeded — try again in a moment.", code: 429 }),
            { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
        if (msg === "ai_gateway_402") {
          return new Response(
            JSON.stringify({
              error: "AI credits exhausted. Add funds in Lovable workspace settings.",
              code: 402,
            }),
            { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
        console.warn("[parse-extracurriculars] AI parse failed, falling back to regex:", msg);
      }
    }

    const fallback = regexParse(text, field);
    return new Response(JSON.stringify({ activities: fallback, source: "regex" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[parse-extracurriculars] unhandled:", err);
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Unknown error",
        activities: [],
        source: "regex",
      }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
