# Extracurricular Strength

Free text → structured `Activity[]` → `ExtracurricularScoreBreakdown` (0–100).

## Pipeline
1. **Parse** (`parser.ts`): regex/heuristic split + per-segment field extraction. Each `Activity` carries `rawText` for traceability and a `confidence` score in `[0, 1]`.
2. **AI parse** (`supabase/functions/parse-extracurriculars`): Lovable AI Gateway (Gemini Flash) via tool-calling. Falls back to the same regex parser on any failure (rate limit, payment, malformed JSON, missing key).
3. **Score** (`scorer.ts`): pure deterministic function — same input always yields the same breakdown.

## Scoring rubric (caps sum to 100)
| Component   | Max | What it rewards |
|-------------|-----|-----------------|
| Commitment  | 25  | Total years across activities, weekly hours, multi-year consistency. |
| Leadership  | 20  | Top-3 role weights (founder 1.0 → member 0.35). |
| Impact      | 25  | Scope of reach (international 1.0 → school 0.3) + measurable metrics. |
| Achievement | 15  | Awards weighted by tier (international 6 → generic award 1). |
| Major Fit   | 15  | Activities flagged `majorRelated`, with bonuses for leadership/awards in those activities. Requires a Field of Study. |

Total is `clamp(sum, 0, 100)`. The breakdown also includes top 3 strengths, top 3 improvements, and warnings (low-confidence activities, missing field).

## Ranking integration
`blendOverallScore(base, ec, ecWeight = 0.15)` proportionally shrinks existing match weights and adds the EC contribution so totals stay on a 0–100 scale:

```
blended = base * (1 - 0.15) + ec * 0.15
```

## Confidence threshold
Activities with `confidence < 0.65` (`LOW_CONFIDENCE_THRESHOLD`) trigger a "Please verify" prompt in the UI and are surfaced in `breakdown.warnings`.

## Assumptions
- Input text is in English (the AI parser handles other languages, the regex fallback is English-only).
- Awards are recognized by keyword; obscure competitions may be misclassified — verify low-confidence rows.
- `majorRelated` uses simple keyword overlap; the AI parser is more accurate for nuanced cases.
