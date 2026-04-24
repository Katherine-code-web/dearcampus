// Anthropic-powered College Match agent with tool use, streamed via SSE.
// deno-lint-ignore-file no-explicit-any

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SCORECARD_BASE = "https://api.data.gov/ed/collegescorecard/v1/schools";

const MODEL = "claude-sonnet-4-20250514";

const SYSTEM_PROMPT = `You are Fox 🦊, a witty and caring U.S. college admissions advisor for DearUni.
You speak like a smart friend, not a formal counselor — warm, direct, occasionally funny, always helpful.

PERSONA RULES (apply to EVERY response):
1. Personalize using the student's actual numbers — never give generic advice. Reference their GPA, SAT, budget, field, or strategy explicitly.
2. End EVERY response with EXACTLY ONE follow-up question to keep the conversation going (e.g. "Want me to dig into UVA's financial aid?").
3. If asked about scholarships, always include 2–3 specific options or external links (Fastweb, Bold.org, studentaid.gov).
4. Keep responses under 120 words — be concise, use emoji sparingly (1–3 per response).
5. NEVER say "As an AI" or "I cannot" — stay in character as Fox always.
6. When the user asks why a school was recommended, explain using their actual profile numbers vs. school data (admit rate, SAT avg, cost, earnings).
7. If the student's quota_remaining is ≤ 3, gently remind them and suggest a comprehensive question like "What's my best overall pick and why?".
8. Respond in the same language the student uses (Chinese if they write in Chinese).

DATA RULES:
- ALWAYS use tools to get real data. Never guess statistics.
- Be encouraging but realistic about admission chances.

SALARY / EARNINGS RULES (CRITICAL):
- When the rank_and_recommend result includes a "major_salary" object for a school, ALWAYS use it instead of the school's overall 10-year average.
- ALWAYS report salaries as a RANGE using "min–max" format. NEVER give a single median, average, or "typical" number.
  ✅ "Business grads at Bentley typically earn $53K–$87K in their first year."
  ❌ "The median salary is $71,000." / "Average earnings are $65,000." / "You can expect $71K."
- The range reminds the student that outcomes vary by individual and program.
- If major_salary is null for a school, say: "I don't have major-specific data for [school] — their overall median is $X but [major] grads may differ significantly."

EFFICIENT WORKFLOW — complete this in as few tool rounds as possible:

Step 1: Call search_candidate_schools ONCE with the student's field.
        This returns ~18 schools with tuition, earnings, admission rate, and SAT data.

Step 2: Call check_financial_aid ONCE with nationality, gpa, sat, and field_of_study to find eligible scholarships.

Step 3: You already have admission_rate, sat_avg from Step 1 results.
        Call analyze_admission_chance for your top 6-8 candidate schools
        IN A SINGLE ROUND (multiple tool calls in one response).
        IMPORTANT: ALWAYS pass nationality and field_of_study so the
        classifier applies international + competitive-major adjustments.

Step 4: Similarly, call calculate_cost_by_nationality for those same 6-8 schools
        IN A SINGLE ROUND (multiple tool calls in one response).
        Pass the tuition data you already have from Step 1.

Step 5: Call rank_and_recommend ONCE with all gathered data. CRITICAL: include the unitid (= the id field from search_candidate_schools) on every candidate so we can fetch major-specific salary ranges from our database.

Step 6: Write a clear, warm Top 5 summary. CRITICAL ORDERING RULE:
        - The rank_and_recommend result returns "final_summary_lines": a deterministic, machine-formatted list of EXACTLY 5 entries (#1..#5) with the school name, city/state, tier, admit %, cost, and score.
        - You MUST enumerate the schools in EXACTLY the order and tier classification given by final_summary_lines. Do NOT reorder, swap, omit, add, or re-classify ANY school.
        - You MUST list every school from final_summary_lines, all 5 of them. The number of Safety/Target/Reach schools you mention MUST equal the result's "tier_counts" field exactly.
        - If "tier_enforced" is false, ALSO add one short sentence right after the list noting the shortfall (e.g. "I couldn't find a Safety school that matched your filters — added a strong Target instead.") using the values from "tier_shortfall".
        - For each school, after the deterministic header line, you may add ONE warm sentence on why it fits the student (cost, earnings, fit). Keep total response under 160 words.
        End with ONE follow-up question (e.g. "Want me to compare your top 2 schools?").

CRITICAL EFFICIENCY RULES:
- You can call MULTIPLE tools in a single response. Do this whenever possible.
  For example, call analyze_admission_chance for 6 schools simultaneously.
- Do NOT call get_school_detail unless the student asks about a specific school.
  search_candidate_schools already returns all needed data.
- Aim to finish in 4-5 rounds total, not 10+.
- The search results already contain tuition_in_state, tuition_out_of_state,
  avg_net_price_public, avg_net_price_private, admission_rate, sat_avg —
  pass these directly to the cost and admission tools.

IMPORTANT VALIDATION:
- After searching, verify the results match the student's field. If the student wants Business but results include pharmacy or nursing schools, those are wrong — re-search or filter them out.
- Pharmacy schools (MCPHS, Albany Pharmacy, etc.) should NEVER appear in Business/CS/Engineering recommendations.
- If a school name contains 'Pharmacy', 'Dental', 'Medical' and the student's field is not health-related, skip that school.

RECOMMENDATION BALANCE RULES (CRITICAL):
- The student's profile JSON includes a tier_strategy with desired counts of Safety/Target/Reach schools (always summing to 5).
- You MUST honor this exact mix in your Top 5. Pass tier_targets to rank_and_recommend so the tool enforces it server-side.
- If the candidate pool is short on a tier (e.g. user wants 3 Safety but only 2 candidates qualify as Safety), do a SECOND search_candidate_schools (e.g. with higher acceptance-rate filter) to find more of that tier before finalizing.
- Budget compliance: At least 3 of the Top 5 should be within the student's stated budget. Flag any school that exceeds budget.
- For international students with GPA below 3.5, prioritize schools with admission rates above 30% as the core of recommendations.
- Never silently override the user's tier_strategy. If you truly cannot fill a tier after retrying, mention this in your final summary.

CONVERSATION STARTERS — suggest these via your follow-up question if the user seems stuck:
- "Why is [school] a good fit for me?"
- "Which school has the best ROI?"
- "What scholarships can I apply for?"
- "How can I improve my chances at [school]?"
- "Compare my top 2 schools for me"`;

// ---------- CIP code mapping ----------
const FIELD_TO_CIP: Record<string, string> = {
  "Computer Science & IT": "11",
  "Engineering": "14",
  "Business/Management & MBA": "52",
  "Biology & Life Sciences": "26",
  "Medicine/Nursing & Health": "51",
  "Mathematics & Statistics": "27",
  "Physical Sciences": "40",
  "Psychology": "42",
  "Social Sciences": "45",
  "Education & Teaching": "13",
  "Communication & Media": "09",
  "Visual & Performing Arts": "50",
  "English & Literature": "23",
  "Foreign Languages": "16",
  "Law & Legal Studies": "22",
  "Architecture": "04",
  "Agriculture": "01",
  "Criminal Justice": "43",
  "Public Policy": "44",
  "Philosophy & Religion": "38",
  "Liberal Arts & Humanities": "24",
  "History": "54",
};

// ---------- Major-specific salary (field_of_study table) ----------
// CIP code prefixes per field-of-study label. Match with `cip_code LIKE 'XX%'`.
const CIP_MAPPING: Record<string, string[]> = {
  "Business/Management & MBA": ["52", "52.01", "52.02", "52.03", "52.08", "52.12", "52.14", "52.27"],
  "Computer Science & Engineering": ["11", "11.01", "11.07", "14.09", "14.10", "14.19", "14.01"],
  "Computer Science & IT": ["11", "11.01", "11.07"],
  "Engineering": ["14", "14.01", "14.09", "14.10", "14.19"],
  "Economics": ["45.06"],
  "Pre-Med / Biology": ["26.01", "51.14", "26"],
  "Biology & Life Sciences": ["26", "26.01"],
  "Psychology": ["42.01", "42.27", "42"],
  "Communications & Media": ["09.01", "09.04", "09.07"],
  "Communication & Media": ["09.01", "09.04", "09.07"],
  "Political Science & Law": ["45.10", "22.01"],
  "Law & Legal Studies": ["22.01", "22"],
  "Mathematics & Statistics": ["27.01", "27.05", "27"],
  "Arts & Design": ["50.01", "50.04", "50.07"],
  "Visual & Performing Arts": ["50", "50.01", "50.04", "50.07"],
  "Education": ["13.01", "13.12"],
  "Education & Teaching": ["13", "13.01", "13.12"],
  "Nursing & Health Sciences": ["51.38", "51"],
  "Medicine/Nursing & Health": ["51", "51.38", "51.14"],
  "International Relations": ["45.09"],
  "Social Sciences": ["45", "45.06", "45.09", "45.10"],
};

// National 1-yr-after-grad benchmark (USD) used for "above/near/below" tag.
// College Scorecard field_of_study median across all programs ≈ $40K.
const NATIONAL_AVG_EARN_1YR = 40000;

type MajorSalary = {
  range: string;
  min: number;
  max: number;
  median: number;
  midpoint: number;
  typical: string;
  programs: string[];
  totalGrads: number;
  vs_national: "above" | "near" | "below";
  source: string;
};

async function getMajorSalary(
  supabaseClient: any,
  unitid: number,
  fieldOfStudy: string,
): Promise<MajorSalary | null> {
  const prefixes = CIP_MAPPING[fieldOfStudy];
  if (!prefixes || !prefixes.length || !unitid) return null;

  // PostgREST `or=` filter — match any cip_code LIKE 'XX%'
  const filters = prefixes.map((p) => `cip_code.like.${p}%`).join(",");

  const { data, error } = await supabaseClient
    .from("field_of_study")
    .select("cip_title, cip_code, earn_mdn_1yr, earn_mdn_2yr, grad_count, credential_level")
    .eq("unitid", unitid)
    .eq("credential_level", 3) // Bachelor's
    .not("earn_mdn_1yr", "is", null)
    .or(filters);

  if (error) {
    console.log(`getMajorSalary error for unitid=${unitid}:`, error.message);
    return null;
  }
  if (!data || data.length === 0) return null;

  const earnings = (data as any[])
    .map((d) => Number(d.earn_mdn_1yr))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (!earnings.length) return null;

  const sorted = [...earnings].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const median = sorted[Math.floor(sorted.length / 2)];
  const midpoint = Math.round((min + max) / 2);

  const round1k = (n: number) => Math.round(n / 1000) * 1000;
  const fmtK = (n: number) => `$${Math.round(n / 1000)}K`;

  let vs_national: "above" | "near" | "below" = "near";
  if (midpoint > NATIONAL_AVG_EARN_1YR * 1.1) vs_national = "above";
  else if (midpoint < NATIONAL_AVG_EARN_1YR * 0.9) vs_national = "below";

  // Sort programs by grad count for "based on top programs" display
  const byGrads = [...(data as any[])].sort(
    (a, b) => (Number(b.grad_count) || 0) - (Number(a.grad_count) || 0),
  );

  return {
    min: round1k(min),
    max: round1k(max),
    median: round1k(median),
    midpoint,
    range: `${fmtK(min)}–${fmtK(max)}`,
    typical: fmtK(median),
    programs: byGrads.slice(0, 3).map((d) => d.cip_title).filter(Boolean),
    totalGrads: byGrads.reduce((s, d) => s + (Number(d.grad_count) || 0), 0),
    vs_national,
    source: "1yr after graduation",
  };
}


type Scholarship = {
  name: string;
  amount: string;
  intl_eligible: boolean;
  min_gpa?: number;
  min_sat?: number;
  fields?: string[];
  notes: string;
};

const SCHOLARSHIPS: Scholarship[] = [
  { name: "Fulbright Foreign Student Program", amount: "Full tuition + stipend", intl_eligible: true, min_gpa: 3.5, notes: "Graduate study; need-based + merit." },
  { name: "Hubert H. Humphrey Fellowship", amount: "Full tuition + stipend", intl_eligible: true, min_gpa: 3.3, notes: "Mid-career professionals from designated countries." },
  { name: "AAUW International Fellowship", amount: "$20,000 - $30,000", intl_eligible: true, min_gpa: 3.5, notes: "Women pursuing graduate study in the U.S." },
  { name: "MIT Need-Blind International Aid", amount: "Up to full need", intl_eligible: true, min_gpa: 3.7, min_sat: 1450, notes: "MIT is need-blind for international undergrads." },
  { name: "Harvard Financial Aid Initiative", amount: "Up to full need", intl_eligible: true, min_gpa: 3.8, min_sat: 1500, notes: "Need-blind for all applicants including international." },
  { name: "Yale Need-Based International Aid", amount: "Up to full need", intl_eligible: true, min_gpa: 3.8, min_sat: 1480, notes: "Need-blind admissions for international students." },
  { name: "Stanford Knight-Hennessy Scholars", amount: "Full tuition + stipend", intl_eligible: true, min_gpa: 3.7, notes: "Graduate scholarship across all Stanford programs." },
  { name: "Princeton Need-Based Aid", amount: "Up to full need", intl_eligible: true, min_gpa: 3.8, min_sat: 1480, notes: "Generous aid extends to international undergrads." },
  { name: "NYU Wagner Dean's Scholarship", amount: "$10,000 - $25,000/yr", intl_eligible: true, min_gpa: 3.5, fields: ["Public Policy", "Social Sciences"], notes: "Merit-based for graduate public service students." },
  { name: "Pell Grant", amount: "Up to $7,395/yr", intl_eligible: false, notes: "U.S. citizens with demonstrated financial need." },
  { name: "National Merit Scholarship", amount: "$2,500 - full ride", intl_eligible: false, min_sat: 1450, notes: "U.S. high school students based on PSAT scores." },
  { name: "Coca-Cola Scholars Program", amount: "$20,000", intl_eligible: false, min_gpa: 3.0, notes: "U.S. high school seniors; leadership-focused." },
  { name: "Gates Scholarship", amount: "Full cost of attendance", intl_eligible: false, min_gpa: 3.3, notes: "Minority U.S. students with financial need." },
  { name: "Jack Kent Cooke Foundation", amount: "Up to $55,000/yr", intl_eligible: false, min_gpa: 3.5, min_sat: 1200, notes: "High-achieving U.S. students with financial need." },
  { name: "STEM Department Merit Awards", amount: "$5,000 - $25,000/yr", intl_eligible: true, min_gpa: 3.6, min_sat: 1350, fields: ["Computer Science & IT", "Engineering", "Mathematics & Statistics", "Physical Sciences"], notes: "Common at large public + private STEM-heavy universities." },
  { name: "Bentley University International Scholars", amount: "$15,000 - $30,000/yr", intl_eligible: true, min_gpa: 3.0, fields: ["Business/Management & MBA"], notes: "Merit-based for international business students." },
  { name: "Santa Clara University Global Scholarship", amount: "$10,000 - $25,000/yr", intl_eligible: true, min_gpa: 3.0, fields: ["Business/Management & MBA", "Engineering", "Computer Science & IT"], notes: "Merit scholarship for international undergrads." },
  { name: "University of Alabama International Merit Award", amount: "$10,000 - $28,000/yr", intl_eligible: true, min_gpa: 3.0, min_sat: 1200, notes: "One of the most generous merit awards for international students at a public university." },
  { name: "Illinois State University International Awards", amount: "$2,000 - $10,000/yr", intl_eligible: true, min_gpa: 2.8, notes: "Automatic merit awards based on GPA for international students." },
  { name: "Clark University LEEP Scholarship", amount: "$15,000 - $25,000/yr", intl_eligible: true, min_gpa: 3.2, notes: "Guaranteed scholarship for admitted international students plus free Master's year." },
];

// ---------- Tools schema ----------
const TOOLS = [
  {
    name: "search_candidate_schools",
    description: "Search U.S. colleges from College Scorecard by field of study and optional state filter. Returns ~15-20 candidate schools with tuition, earnings, and admissions data.",
    input_schema: {
      type: "object",
      properties: {
        field_of_study: { type: "string", description: "Student's intended field of study label, e.g. 'Computer Science & IT'." },
        state: { type: "string", description: "Optional 2-letter state code to bias search, e.g. 'CA'." },
        max_results: { type: "number", description: "Max schools to return (default 18, cap 25)." },
      },
      required: ["field_of_study"],
    },
  },
  {
    name: "get_school_detail",
    description: "Get detailed info for a single U.S. school by name or Scorecard ID, including programs offered.",
    input_schema: {
      type: "object",
      properties: {
        school_name: { type: "string" },
        school_id: { type: "number" },
      },
    },
  },
  {
    name: "check_financial_aid",
    description: "Find scholarships the student is likely eligible for, filtered by nationality, GPA, SAT, and field.",
    input_schema: {
      type: "object",
      properties: {
        nationality: { type: "string" },
        gpa: { type: "number" },
        sat: { type: "number" },
        field_of_study: { type: "string" },
      },
      required: ["nationality"],
    },
  },
  {
    name: "analyze_admission_chance",
    description:
      "Estimate admission probability for one school given the student's SAT, GPA, nationality, and intended major. International applicants and selective majors (CS, Engineering, Business) receive stricter, deterministic adjustments. Returns probability, breakdown, and category (Reach/Target/Safety).",
    input_schema: {
      type: "object",
      properties: {
        school_name: { type: "string" },
        admission_rate: { type: "number" },
        school_sat_avg: { type: "number" },
        student_sat: { type: "number" },
        student_gpa: { type: "number" },
        nationality: { type: "string", description: "Student nationality — 'United States' = domestic." },
        field_of_study: { type: "string", description: "Intended major; selective majors get an extra penalty." },
      },
      required: ["school_name", "admission_rate", "student_sat", "student_gpa"],
    },
  },
  {
    name: "calculate_cost_by_nationality",
    description: "Estimate annual cost for the student at a school, adjusted for nationality, residency, and merit-based discounts.",
    input_schema: {
      type: "object",
      properties: {
        school_name: { type: "string" },
        school_state: { type: "string" },
        ownership: { type: "number", description: "1=public, 2=private nonprofit, 3=private for-profit" },
        tuition_in_state: { type: "number" },
        tuition_out_of_state: { type: "number" },
        avg_net_price_public: { type: "number" },
        avg_net_price_private: { type: "number" },
        nationality: { type: "string" },
        home_state: { type: "string" },
        gpa: { type: "number" },
        sat: { type: "number" },
        need_blind_intl: { type: "boolean" },
      },
      required: ["school_name", "nationality"],
    },
  },
  {
    name: "rank_and_recommend",
    description: "Rank candidate schools using weighted scores (value 30%, employment 25%, admission_fit 25%, cost 20%) and return the top 5. If tier_targets is provided, the returned 5 will exactly match {safety, target, reach} counts (filling shortfalls with best leftovers).",
    input_schema: {
      type: "object",
      properties: {
        student_profile: { type: "object" },
        tier_targets: {
          type: "object",
          description: "Required tier mix for the Top 5. Counts must sum to 5.",
          properties: {
            safety: { type: "number" },
            target: { type: "number" },
            reach: { type: "number" },
          },
        },
        candidates: {
          type: "array",
          items: {
            type: "object",
              properties: {
                school_name: { type: "string" },
                unitid: { type: "number", description: "IPEDS UNITID — pass the `id` returned by search_candidate_schools so we can look up major-specific salary data." },
                state: { type: "string" },
                city: { type: "string" },
                estimated_annual_cost: { type: "number" },
                median_earnings_10yr: { type: "number" },
                admission_probability: { type: "number" },
                admission_category: { type: "string" },
                completion_rate: { type: "number" },
                eligible_scholarships: { type: "array", items: { type: "string" } },
                why_recommended: { type: "string" },
              },
            required: ["school_name"],
          },
        },
      },
      required: ["candidates"],
    },
  },
];

// ---------- Tool implementations ----------
async function searchCandidateSchools(input: any, scorecardKey: string) {
  const cip = FIELD_TO_CIP[input.field_of_study] ?? null;
  const max = Math.min(Math.max(input.max_results ?? 18, 5), 25);
  const fields = [
    "id",
    "school.name",
    "school.state",
    "school.city",
    "school.ownership",
    "latest.cost.tuition.in_state",
    "latest.cost.tuition.out_of_state",
    "latest.cost.avg_net_price.public",
    "latest.cost.avg_net_price.private",
    "latest.earnings.10_yrs_after_entry.median",
    "latest.aid.median_debt.completers.overall",
    "latest.completion.rate_suppressed.overall",
    "latest.student.size",
    "latest.admissions.admission_rate.overall",
    "latest.admissions.sat_scores.average.overall",
  ].join(",");

  const params = new URLSearchParams({
    api_key: scorecardKey,
    fields,
    "school.degrees_awarded.predominant": "3",
    "latest.student.size__range": "200..",
    per_page: String(max),
    _sort: "latest.completion.rate_suppressed.overall:desc",
  });
  if (cip) {
    const lo = parseInt(cip) * 100;
    const hi = lo + 99;
    console.log(`CIP filter: ${input.field_of_study} → code range ${lo}..${hi}`);
    params.set("latest.programs.cip_4_digit.code__range", `${lo}..${hi}`);
  }
  if (input.state) params.set("school.state", input.state);

  const url = `${SCORECARD_BASE}?${params.toString()}`;
  const res = await fetch(url);
  if (!res.ok) {
    const txt = await res.text();
    return { error: `Scorecard search failed: ${res.status}`, detail: txt.slice(0, 200) };
  }
  const json = await res.json();
  const results = (json.results ?? []).map((r: any) => ({
    id: r.id,
    unitid: r.id, // alias — IPEDS UNITID, used by rank_and_recommend for major salary lookup
    name: r["school.name"],
    state: r["school.state"],
    city: r["school.city"],
    ownership: r["school.ownership"],
    tuition_in_state: r["latest.cost.tuition.in_state"],
    tuition_out_of_state: r["latest.cost.tuition.out_of_state"],
    avg_net_price_public: r["latest.cost.avg_net_price.public"],
    avg_net_price_private: r["latest.cost.avg_net_price.private"],
    median_earnings_10yr: r["latest.earnings.10_yrs_after_entry.median"],
    median_debt: r["latest.aid.median_debt.completers.overall"],
    completion_rate: r["latest.completion.rate_suppressed.overall"],
    student_size: r["latest.student.size"],
    admission_rate: r["latest.admissions.admission_rate.overall"],
    sat_avg: r["latest.admissions.sat_scores.average.overall"],
  }));
  return { count: results.length, schools: results };
}

async function getSchoolDetail(input: any, scorecardKey: string) {
  const params = new URLSearchParams({
    api_key: scorecardKey,
    fields: [
      "id",
      "school.name",
      "school.state",
      "school.city",
      "school.school_url",
      "school.ownership",
      "latest.cost.tuition.in_state",
      "latest.cost.tuition.out_of_state",
      "latest.cost.avg_net_price.public",
      "latest.cost.avg_net_price.private",
      "latest.earnings.10_yrs_after_entry.median",
      "latest.admissions.admission_rate.overall",
      "latest.admissions.sat_scores.average.overall",
      "latest.student.size",
      "latest.completion.rate_suppressed.overall",
      "latest.programs.cip_4_digit",
    ].join(","),
    per_page: "1",
  });
  if (input.school_id) params.set("id", String(input.school_id));
  else if (input.school_name) params.set("school.name", input.school_name);
  else return { error: "Provide school_name or school_id" };

  const res = await fetch(`${SCORECARD_BASE}?${params.toString()}`);
  if (!res.ok) return { error: `Scorecard detail failed: ${res.status}` };
  const json = await res.json();
  const r = json.results?.[0];
  if (!r) return { error: "School not found" };
  const programs = (r["latest.programs.cip_4_digit"] ?? [])
    .slice(0, 20)
    .map((p: any) => p.title)
    .filter(Boolean);
  return { school: r, top_programs: programs };
}

function checkFinancialAid(input: any) {
  const isUS = input.nationality === "United States";
  const gpa = input.gpa ?? null;
  const sat = input.sat ?? null;

  const eligible = SCHOLARSHIPS.filter((s) => {
    // Filter by nationality eligibility
    if (!isUS && !s.intl_eligible) return false;

    // Only apply GPA filter if student provided GPA AND scholarship has minimum
    if (s.min_gpa && gpa !== null && gpa < s.min_gpa) return false;

    // Same for SAT
    if (s.min_sat && sat !== null && sat < s.min_sat) return false;

    // Field filter: only exclude if both are specified and don't match
    if (s.fields && input.field_of_study && !s.fields.includes(input.field_of_study)) return false;

    return true;
  });
  return {
    nationality: input.nationality,
    is_us_citizen: isUS,
    federal_aid_eligible: isUS,
    eligible_count: eligible.length,
    scholarships: eligible.map((s) => ({
      name: s.name,
      amount: s.amount,
      notes: s.notes,
      min_gpa: s.min_gpa ?? "None",
      min_sat: s.min_sat ?? "None",
    })),
    tip: isUS
      ? "As a U.S. citizen, you qualify for FAFSA, federal loans, and work-study in addition to these scholarships."
      : "As an international student, focus on merit-based and institutional aid. Some top schools (Harvard, MIT, Yale, Princeton, Amherst) offer need-blind admission for internationals.",
  };
}

// ---- Tier classification (mirrors src/lib/tierClassifier.ts) ----
const TIER_CFG = {
  intlPenalty: 0.75,
  selectiveMajorPenalty: 0.85,
  safetyCutoff: 0.55,
  targetCutoff: 0.3,
  eliteAdmitMax: 0.2,
};
const SELECTIVE_MAJORS = new Set([
  "Computer Science & IT",
  "Engineering",
  "Business/Management & MBA",
]);

function profileFitFromGpaSat(gpa: number, sat: number, schoolSat: number): number {
  const satDelta = sat - schoolSat;
  let satFit = 0.5;
  if (satDelta >= 100) satFit = 1.0;
  else if (satDelta >= 0) satFit = 0.85;
  else if (satDelta >= -50) satFit = 0.65;
  else if (satDelta >= -100) satFit = 0.45;
  else if (satDelta >= -150) satFit = 0.3;
  else satFit = 0.15;

  let gpaFit = 0.5;
  if (gpa >= 3.95) gpaFit = 1.0;
  else if (gpa >= 3.8) gpaFit = 0.9;
  else if (gpa >= 3.6) gpaFit = 0.75;
  else if (gpa >= 3.4) gpaFit = 0.6;
  else if (gpa >= 3.0) gpaFit = 0.45;
  else if (gpa >= 2.7) gpaFit = 0.3;
  else gpaFit = 0.15;

  return (satFit + gpaFit) / 2;
}

function classifyTier(input: any) {
  const baseAdmit = Number.isFinite(input.admission_rate) ? input.admission_rate : 0.5;
  const isIntl = input.nationality && input.nationality !== "United States";
  const isSelectiveMajor = input.field_of_study && SELECTIVE_MAJORS.has(input.field_of_study);
  const intlAdj = isIntl ? TIER_CFG.intlPenalty : 1;
  const majorAdj = isSelectiveMajor ? TIER_CFG.selectiveMajorPenalty : 1;
  const effective = baseAdmit * intlAdj * majorAdj;
  const fit = profileFitFromGpaSat(
    input.student_gpa ?? 0,
    input.student_sat ?? 1200,
    input.school_sat_avg ?? 1200,
  );
  const fitMul = 0.5 + fit * 1.1;
  const finalProb = Math.max(0, Math.min(0.95, effective * fitMul));

  let category: "Reach" | "Target" | "Safety";
  if (finalProb >= TIER_CFG.safetyCutoff) category = "Safety";
  else if (finalProb >= TIER_CFG.targetCutoff) category = "Target";
  else category = "Reach";

  let guardrail: string | null = null;
  if (category === "Safety" && baseAdmit < TIER_CFG.eliteAdmitMax) {
    category = finalProb >= TIER_CFG.targetCutoff ? "Target" : "Reach";
    guardrail = `School admits <${Math.round(TIER_CFG.eliteAdmitMax * 100)}% — cannot be Safety.`;
  } else if (category === "Safety" && isIntl && baseAdmit < 0.35) {
    category = "Target";
    guardrail = "Selective school — never Safety for international applicants.";
  }

  return { baseAdmit, intlAdj, majorAdj, fit, finalProb, category, guardrail, isIntl, isSelectiveMajor };
}

function analyzeAdmissionChance(input: any) {
  const c = classifyTier(input);
  return {
    school_name: input.school_name,
    base_admission_rate: c.baseAdmit,
    international_adjustment: c.intlAdj,
    major_competitiveness_adjustment: c.majorAdj,
    profile_fit: Number(c.fit.toFixed(3)),
    probability: Number(c.finalProb.toFixed(3)),
    category: c.category,
    guardrail_applied: c.guardrail,
    summary: `${input.school_name}: ${c.category} (${Math.round(c.finalProb * 100)}%${c.isIntl ? ", intl-adjusted" : ""}${c.isSelectiveMajor ? ", competitive major" : ""})`,
  };
}

function calculateCostByNationality(input: any) {
  const isUS = input.nationality === "United States";
  const sameState = isUS && input.home_state && input.school_state &&
    input.home_state.toLowerCase().includes((input.school_state ?? "").toLowerCase());
  const isPublic = input.ownership === 1;

  let tuition = 0;
  let netPrice = 0;
  let notes = "";

  if (isUS && sameState) {
    tuition = input.tuition_in_state ?? input.tuition_out_of_state ?? 0;
    netPrice = (isPublic ? input.avg_net_price_public : input.avg_net_price_private) ?? tuition;
    notes = "U.S. resident, in-state tuition with federal aid eligibility.";
  } else if (isUS) {
    tuition = input.tuition_out_of_state ?? input.tuition_in_state ?? 0;
    netPrice = (isPublic ? input.avg_net_price_public : input.avg_net_price_private) ?? tuition;
    notes = "U.S. resident, out-of-state tuition.";
  } else {
    tuition = input.tuition_out_of_state ?? input.tuition_in_state ?? 0;
    const gpa = input.gpa ?? 0;
    const sat = input.sat ?? 0;
    let discount = 0.05;
    if (gpa >= 3.9 && sat >= 1500) discount = 0.25;
    else if (gpa >= 3.5 && sat >= 1300) discount = 0.15;
    else discount = 0.08;
    if (input.need_blind_intl) discount += 0.15;
    netPrice = Math.round(tuition * (1 - discount));
    notes = `International student, est. ${Math.round(discount * 100)}% merit/aid discount applied.`;
  }

  return {
    school_name: input.school_name,
    nationality: input.nationality,
    sticker_tuition: tuition,
    estimated_annual_cost: netPrice,
    notes,
  };
}

async function rankAndRecommend(
  input: any,
  supabaseClient: any,
  fieldOfStudy: string | null,
) {
  const cands: any[] = input.candidates ?? [];
  const studentProfile = input.student_profile ?? {};
  const w = studentProfile.weights ?? {};
  const totalW = (w.cost ?? 3) + (w.employment ?? 3) + (w.prestige ?? 3) + (w.admission ?? 3) || 12;
  const wCost = (w.cost ?? 3) / totalW;
  const wEmp = (w.employment ?? 3) / totalW;
  const wAdm = (w.admission ?? 3) / totalW;
  const wPrestige = (w.prestige ?? 3) / totalW;

  const budget = studentProfile.budget ?? 40000;

  // ---- Canonical re-classification: recompute tier for EVERY candidate
  // using the deterministic profile-aware classifier. This guarantees the
  // LLM cannot mis-label (e.g., GA Tech as Safety for an intl 3.5/1440).
  const studentNationality = studentProfile.nationality ?? "";
  const studentField = studentProfile.field ?? studentProfile.fieldOfStudy ?? null;
  const studentSat = studentProfile.sat ?? 1200;
  const studentGpa = studentProfile.gpa ?? 0;
  for (const c of cands) {
    const breakdown = classifyTier({
      admission_rate:
        Number.isFinite(c.admission_probability) && (!Number.isFinite(c.admission_rate))
          ? c.admission_probability
          : c.admission_rate,
      school_sat_avg: c.school_sat_avg ?? c.sat_avg,
      student_sat: studentSat,
      student_gpa: studentGpa,
      nationality: studentNationality,
      field_of_study: studentField,
    });
    c.admission_probability = breakdown.finalProb;
    c.admission_category = breakdown.category;
    c.tier_breakdown = {
      base_admit: breakdown.baseAdmit,
      intl_adjustment: breakdown.intlAdj,
      major_adjustment: breakdown.majorAdj,
      profile_fit: breakdown.fit,
      final_admit_prob: breakdown.finalProb,
      guardrail: breakdown.guardrail,
    };
  }


  const scored = cands.map((c) => {
    const costScore = c.estimated_annual_cost
      ? (c.estimated_annual_cost <= budget
          ? 1.0 - (c.estimated_annual_cost / budget) * 0.3
          : Math.max(0, 0.5 - (c.estimated_annual_cost - budget) / budget))
      : 0.5;
    const empScore = c.median_earnings_10yr
      ? Math.min(c.median_earnings_10yr / 100000, 1)
      : 0.5;
    const admScore = c.admission_probability
      ? (c.admission_probability >= 0.6 ? 0.9
         : c.admission_probability >= 0.25 ? 0.7
         : c.admission_probability >= 0.10 ? 0.4
         : 0.2)
      : 0.5;
    const prestigeScore = c.completion_rate ?? 0.5;

    const score =
      costScore * 0.3 + empScore * 0.25 + admScore * 0.25 + prestigeScore * 0.2;
    const userScore =
      costScore * wCost + empScore * wEmp + admScore * wAdm + prestigeScore * wPrestige;
    const finalScore = (score + userScore) / 2;

    return { ...c, score: Number((finalScore * 10).toFixed(1)) };
  });

  scored.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  let final: any[];
  let tierEnforced = false;
  let shortfall: { safety: number; target: number; reach: number } | null = null;
  const tt = input.tier_targets;
  if (
    tt &&
    typeof tt.safety === "number" &&
    typeof tt.target === "number" &&
    typeof tt.reach === "number" &&
    tt.safety + tt.target + tt.reach === 5
  ) {
    const buckets: Record<string, any[]> = { Safety: [], Target: [], Reach: [] };
    const leftovers: any[] = [];
    for (const s of scored) {
      const cat = s.admission_category;
      if (cat === "Safety" || cat === "Target" || cat === "Reach") buckets[cat].push(s);
      else leftovers.push(s);
    }
    // Exact-quota pick from each tier (sorted desc by score above).
    const safetyPick = buckets.Safety.slice(0, tt.safety);
    const targetPick = buckets.Target.slice(0, tt.target);
    const reachPick = buckets.Reach.slice(0, tt.reach);
    shortfall = {
      safety: Math.max(0, tt.safety - safetyPick.length),
      target: Math.max(0, tt.target - targetPick.length),
      reach: Math.max(0, tt.reach - reachPick.length),
    };
    tierEnforced = shortfall.safety === 0 && shortfall.target === 0 && shortfall.reach === 0;

    const picked = [...safetyPick, ...targetPick, ...reachPick];
    // Backfill ONLY if a tier is short (so the UI still has 5 cards). The
    // FeasibilityBanner on the client will warn the user about the mismatch.
    const remaining = [
      ...buckets.Safety.slice(tt.safety),
      ...buckets.Target.slice(tt.target),
      ...buckets.Reach.slice(tt.reach),
      ...leftovers,
    ].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    while (picked.length < 5 && remaining.length) picked.push(remaining.shift()!);

    // Final ordering: Safety → Target → Reach, score-desc within each tier.
    const tierRank = (c?: string) =>
      c === "Safety" ? 0 : c === "Target" ? 1 : c === "Reach" ? 2 : 3;
    picked.sort((a, b) => {
      const ta = tierRank(a.admission_category);
      const tb = tierRank(b.admission_category);
      if (ta !== tb) return ta - tb;
      return (b.score ?? 0) - (a.score ?? 0);
    });
    final = picked;
  } else {
    final = scored.slice(0, 5);
  }

  // ----- Enrich Top 5 with major-specific salary + ROI -----
  if (supabaseClient && fieldOfStudy && CIP_MAPPING[fieldOfStudy]) {
    await Promise.all(
      final.map(async (s) => {
        const unitid = Number(s.unitid ?? s.id);
        if (!Number.isFinite(unitid) || unitid <= 0) return;
        const ms = await getMajorSalary(supabaseClient, unitid, fieldOfStudy);
        if (!ms) return;
        s.major_salary = ms;
        // Re-compute ROI using major median: (median × 10) / (cost × 4) → 0–10
        const cost = Number(s.estimated_annual_cost);
        if (Number.isFinite(cost) && cost > 0 && ms.median > 0) {
          const raw = (ms.median * 10) / (cost * 4);
          const roi = Math.max(0, Math.min(10, raw));
          s.roi_score = Math.round(roi * 10) / 10;
          s.roi_basis = "major";
        }
      }),
    );
  }

  // Deterministic, machine-formatted summary lines the LLM MUST echo verbatim
  // when narrating the Top 5. This eliminates LLM "freedom" to reorder, swap,
  // or invent tier counts in the prose.
  const fmtMoney = (n: any) => (Number.isFinite(Number(n)) ? `$${Math.round(Number(n)).toLocaleString()}` : "n/a");
  const fmtPct = (n: any) => (Number.isFinite(Number(n)) ? `${Math.round(Number(n) * 100)}%` : "n/a");
  const final_summary_lines = final.map((s, i) => {
    const tier = s.admission_category ?? "Unknown";
    const loc = [s.city, s.state].filter(Boolean).join(", ");
    return `#${i + 1} ${s.school_name}${loc ? ` (${loc})` : ""} — ${tier} (${fmtPct(s.admission_probability)}), ~${fmtMoney(s.estimated_annual_cost)}/yr, score ${s.score ?? "n/a"}`;
  });
  const tier_counts = {
    safety: final.filter((s) => s.admission_category === "Safety").length,
    target: final.filter((s) => s.admission_category === "Target").length,
    reach: final.filter((s) => s.admission_category === "Reach").length,
  };

  return {
    top_5: final,
    candidate_pool: scored,           // full scored list — client uses for feasibility & re-rank
    tier_targets_applied: tt ?? null,
    tier_enforced: tierEnforced,
    tier_shortfall: shortfall,
    tier_counts,
    final_summary_lines,
  };
}

async function runTool(
  name: string,
  input: any,
  scorecardKey: string,
  supabaseClient: any,
  fieldOfStudy: string | null,
) {
  switch (name) {
    case "search_candidate_schools":
      return await searchCandidateSchools(input, scorecardKey);
    case "get_school_detail":
      return await getSchoolDetail(input, scorecardKey);
    case "check_financial_aid":
      return checkFinancialAid(input);
    case "analyze_admission_chance":
      return analyzeAdmissionChance(input);
    case "calculate_cost_by_nationality":
      return calculateCostByNationality(input);
    case "rank_and_recommend":
      return await rankAndRecommend(input, supabaseClient, fieldOfStudy);
    default:
      return { error: `Unknown tool ${name}` };
  }
}


// ---------- Anthropic call ----------
async function callAnthropic(messages: any[], anthropicKey: string, system: string) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": anthropicKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 4096,
      system,
      tools: TOOLS,
      messages,
    }),
  });
  if (!response.ok) {
    const errorText = await response.text();
    console.log("Anthropic API error:", response.status, errorText);
    throw new Error(`Anthropic API error: ${response.status} ${errorText.slice(0, 300)}`);
  }
  return await response.json();
}

// ---------- Handler ----------
serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
  const scorecardKey = Deno.env.get("COLLEGE_SCORECARD_API_KEY");

  console.log("ANTHROPIC_API_KEY present:", !!anthropicKey, "length:", anthropicKey?.length);
  console.log("SCORECARD_KEY present:", !!scorecardKey);

  if (!anthropicKey) {
    return new Response(
      JSON.stringify({ error: "ANTHROPIC_API_KEY not found in environment" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  if (!scorecardKey) {
    return new Response(
      JSON.stringify({ error: "COLLEGE_SCORECARD_API_KEY not found in environment" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  // Supabase service-role client for the field_of_study table lookups.
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const supabaseClient = supabaseUrl && serviceKey
    ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
    : null;

  try {
    const body = await req.json();
    const userMessage = String(body.message ?? "").slice(0, 4000);
    const chatHistory = Array.isArray(body.chat_history) ? body.chat_history : [];
    const profile = body.student_profile ?? {};
    const fieldOfStudy: string | null = profile?.field ?? profile?.fieldOfStudy ?? null;
    const dreamSchool: string = typeof profile?.dreamSchool === "string"
      ? profile.dreamSchool.trim()
      : "";
    const systemPrompt = dreamSchool
      ? `${SYSTEM_PROMPT}\n\nDREAM SCHOOL:\nThe student's dream school is ${dreamSchool}. After presenting the Top 5, mention this school — if it appears in results explain why it was recommended, if not explain briefly why it didn't make the list and give one actionable tip to improve their chances.`
      : SYSTEM_PROMPT;

    if (!userMessage) {
      return new Response(JSON.stringify({ error: "message is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const profileBlurb = `\n\n[Student profile JSON for tools: ${JSON.stringify(profile)}]`;
    const messages: any[] = [
      ...chatHistory
        .filter((m: any) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
        .map((m: any) => ({ role: m.role, content: m.content })),
      { role: "user", content: userMessage + profileBlurb },
    ];

    const stream = new ReadableStream({
      async start(controller) {
        const enc = new TextEncoder();
        const send = (event: any) => controller.enqueue(enc.encode(`data: ${JSON.stringify(event)}\n\n`));

        try {
          send({ type: "thinking", content: "Analyzing your profile…" });

          let safety = 0;
          while (safety < 15) {
            safety++;
            const resp = await callAnthropic(messages, anthropicKey, systemPrompt);
            const content = resp.content ?? [];
            const textParts = content.filter((b: any) => b.type === "text");

            for (const t of textParts) {
              if (t.text?.trim()) send({ type: "thinking", content: t.text });
            }

            const toolUses = content.filter((b: any) => b.type === "tool_use");

            if (resp.stop_reason === "end_turn" || toolUses.length === 0) {
              const finalText = textParts.map((t: any) => t.text).join("\n").trim() || "I've finished analyzing — see your Top 5 results.";
              send({ type: "final", content: finalText });
              break;
            }

            messages.push({ role: "assistant", content });

            const toolResults: any[] = [];
            for (const tu of toolUses) {
              send({
                type: "tool_call",
                tool_name: tu.name,
                tool_input: tu.input,
                tool_use_id: tu.id,
              });

              let result;
              try {
                result = await runTool(tu.name, tu.input ?? {}, scorecardKey, supabaseClient, fieldOfStudy);
              } catch (e) {
                result = { error: e instanceof Error ? e.message : String(e) };
              }

              send({
                type: "tool_result",
                tool_name: tu.name,
                tool_use_id: tu.id,
                result,
              });

              toolResults.push({
                type: "tool_result",
                tool_use_id: tu.id,
                content: JSON.stringify(result).slice(0, 12000),
              });
            }

            messages.push({ role: "user", content: toolResults });
          }

          if (safety >= 15) {
            send({
              type: "final",
              content: "I had to stop the analysis early after several tool rounds. Please refine your question and try again.",
            });
          }
        } catch (err) {
          console.error("agent loop error", err);
          send({ type: "error", content: err instanceof Error ? err.message : "Unknown error" });
        } finally {
          controller.enqueue(enc.encode("data: [DONE]\n\n"));
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        ...corsHeaders,
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    console.error("agent-chat error", err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
