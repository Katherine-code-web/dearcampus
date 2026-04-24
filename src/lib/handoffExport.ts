/**
 * Counselor Handoff Pack — JSON + PDF export.
 *
 * The PDF is a simple, printable summary built with jsPDF (no autotable) so
 * it stays light and deterministic.
 */
import jsPDF from "jspdf";
import type { HandoffPack } from "@/lib/readiness";
import { computeQualityBadges } from "@/lib/qualityBadges";
import { formatDreamSchool } from "@/lib/schoolAliases";

/** Translate a 0-100 EC score into a human-readable status line. */
const ecScoreLabel = (score: number): string => {
  if (score <= 0) return "No activities listed yet — recommend adding before applying";
  if (score <= 20) return "Early stage — 1-2 activities listed. Recommend expanding.";
  if (score <= 50) return "Developing profile — some activities on record";
  if (score <= 80) return "Strong activity profile";
  return "Excellent extracurricular profile";
};

/**
 * Replace any "NN% admission rate" / "NN% admit" / "admit chance NN%" style
 * snippets in the LLM-generated Why string with the canonical admit % we
 * already display in the stats row, so the two numbers can never disagree.
 */
const reconcileWhyAdmitPct = (why: string, admitProb?: number): string => {
  if (typeof admitProb !== "number" || !Number.isFinite(admitProb)) return why;
  const canonical = `${Math.round(admitProb * 100)}%`;
  return why.replace(
    /(\d{1,3})\s*%\s*(admission(?:\s+rate)?|admit(?:\s+(?:rate|chance|probability))?)/gi,
    (_m, _pct, kind) => `${canonical} ${kind}`,
  );
};

const triggerDownload = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Revoke after a tick so Safari has time to start the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const downloadHandoffJson = (pack: HandoffPack) => {
  const blob = new Blob([JSON.stringify(pack, null, 2)], {
    type: "application/json",
  });
  triggerDownload(blob, `dearcampus-handoff-${Date.now()}.json`);
};

/** Build a deterministic, paginated PDF report. */
export const downloadHandoffPdf = (pack: HandoffPack) => {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const writeWrapped = (text: string, fontSize = 10, indent = 0) => {
    doc.setFontSize(fontSize);
    const lines = doc.splitTextToSize(text, maxWidth - indent);
    for (const line of lines) {
      ensureSpace(fontSize + 4);
      doc.text(line, margin + indent, y);
      y += fontSize + 3;
    }
  };

  const heading = (text: string, size = 14) => {
    ensureSpace(size + 16);
    y += 8;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(size);
    doc.text(text, margin, y);
    y += size + 6;
    doc.setFont("helvetica", "normal");
  };

  const kv = (key: string, value: string) => {
    ensureSpace(14);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(`${key}:`, margin, y);
    doc.setFont("helvetica", "normal");
    const keyWidth = doc.getTextWidth(`${key}: `);
    const lines = doc.splitTextToSize(value, maxWidth - keyWidth);
    doc.text(lines[0] ?? "", margin + keyWidth, y);
    y += 14;
    for (let i = 1; i < lines.length; i++) {
      ensureSpace(12);
      doc.text(lines[i], margin + keyWidth, y);
      y += 12;
    }
  };

  // ── Title ──
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("DearCampus — Counselor Handoff Pack", margin, y);
  y += 26;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text(`Generated ${new Date(pack.generatedAt).toLocaleString()}`, margin, y);
  y += 16;
  doc.setTextColor(0);

  // ── Disclaimer ──
  doc.setFillColor(252, 244, 220);
  doc.rect(margin, y, maxWidth, 0, "F"); // placeholder, actual draw below
  const discLines = doc.splitTextToSize(pack.disclaimer, maxWidth - 16);
  const boxHeight = discLines.length * 12 + 14;
  doc.setFillColor(252, 244, 220);
  doc.rect(margin, y, maxWidth, boxHeight, "F");
  doc.setFontSize(9);
  let dy = y + 14;
  for (const line of discLines) {
    doc.text(line, margin + 8, dy);
    dy += 12;
  }
  y += boxHeight + 12;

  // ── Student ──
  heading("Student Profile");
  kv("Nationality", pack.student.nationality);
  kv("Home State", pack.student.homeState);
  kv("GPA", pack.student.gpa > 0 ? pack.student.gpa.toFixed(2) : "—");
  kv("SAT", pack.student.sat > 0 ? String(pack.student.sat) : "—");
  kv(
    "Annual Budget",
    pack.student.annualBudget > 0
      ? `$${pack.student.annualBudget.toLocaleString()}`
      : "—",
  );
  kv("Field of Study", pack.student.fieldOfStudy);
  kv(
    "Dream School",
    pack.student.dreamSchool && pack.student.dreamSchool !== "Not specified"
      ? formatDreamSchool(pack.student.dreamSchool)
      : "Not specified",
  );
  kv("Extracurriculars", pack.student.extracurriculars);
  const w = pack.student.priorityWeights;
  kv(
    "Priority Weights",
    `Cost ${w.cost} · Employment ${w.employment} · Prestige ${w.prestige} · Admission Fit ${w.admission}`,
  );

  // ── Strategy ──
  heading("Application Strategy");
  kv("Requested Mix", pack.strategy.summary);

  // ── Readiness ──
  heading("Readiness Snapshot");
  kv("Profile Completeness", `${pack.readiness.completeness}/100`);
  kv("Overall Readiness", `${pack.readiness.total}/100`);
  kv(
    "Confidence",
    `${Math.round(pack.readiness.confidence * 100)}% (based on data completeness)`,
  );
  y += 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  ensureSpace(16);
  doc.text("Subscores", margin, y);
  y += 14;
  doc.setFont("helvetica", "normal");
  for (const s of pack.readiness.subscores) {
    ensureSpace(14);
    doc.setFontSize(10);
    doc.text(
      `• ${s.label}: ${s.score}/100  (confidence ${Math.round(s.confidence * 100)}%)`,
      margin,
      y,
    );
    y += 13;
    // For the EC subscore, prefer a human-readable status over the raw score
    // text — counselors and parents find "4/100" alarming and meaningless.
    const rationale =
      s.key === "extracurricular"
        ? `Extracurricular Profile: ${ecScoreLabel(s.score)}`
        : s.rationale;
    writeWrapped(rationale, 9, 14);
  }

  // ── Top schools ──
  heading("Top Recommended Schools");
  if (pack.topSchools.length === 0) {
    writeWrapped("No top-5 generated yet.", 10);
  } else {
    pack.topSchools.forEach((s, i) => {
      ensureSpace(20);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      const normalizeTier = (t: unknown): string => {
        if (!t) return "";
        if (Array.isArray(t)) return t.map(normalizeTier).filter(Boolean).join(", ");
        if (typeof t === "object") {
          const obj = t as { label?: unknown; name?: unknown };
          return String(obj.label ?? obj.name ?? "");
        }
        return String(t);
      };
      const tierStr = normalizeTier(s.tier);
      const tierLabel = tierStr ? ` — ${tierStr.toUpperCase()}` : "";
      doc.text(`${i + 1}. ${s.name}${tierLabel}`, margin, y);
      y += 14;
      doc.setFont("helvetica", "normal");
      const loc = [s.city, s.state].filter(Boolean).join(", ");
      const bits: string[] = [];
      if (loc) bits.push(loc);
      if (typeof s.estimated_annual_cost === "number")
        bits.push(`Cost: $${Math.round(s.estimated_annual_cost).toLocaleString()}/yr`);
      if (typeof s.median_earnings_10yr === "number")
        bits.push(`10-yr earnings: $${Math.round(s.median_earnings_10yr).toLocaleString()}`);
      if (typeof s.admission_probability === "number")
        bits.push(`Admit chance: ${Math.round(s.admission_probability * 100)}%`);
      if (bits.length) writeWrapped(bits.join("  ·  "), 9, 14);
      // Data-quality flags — same logic as the in-app badge pills, rendered
      // as plain text since the PDF is colorless. Keep stable ordering so
      // counselors can scan multiple schools quickly.
      const flags = computeQualityBadges(
        {
          completion_rate: s.completion_rate,
          estimated_annual_cost: s.estimated_annual_cost,
          median_earnings_10yr: s.median_earnings_10yr,
        },
        pack.student.annualBudget > 0 ? pack.student.annualBudget : undefined,
      );
      if (flags.length) {
        writeWrapped(`Flags: ${flags.map((f) => f.pdfLabel).join("  ·  ")}`, 9, 14);
      }
      if (s.why_recommended)
        writeWrapped(`Why: ${reconcileWhyAdmitPct(s.why_recommended, s.admission_probability)}`, 9, 14);
      y += 4;
    });
  }

  // ── Missing checklist ──
  heading("Missing Data Checklist");
  const grouped: Record<string, typeof pack.missingChecklist> = {
    high: [],
    medium: [],
    low: [],
  };
  for (const m of pack.missingChecklist) grouped[m.priority].push(m);
  for (const prio of ["high", "medium", "low"] as const) {
    const items = grouped[prio];
    if (!items.length) continue;
    ensureSpace(16);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(`${prio.toUpperCase()} priority`, margin, y);
    y += 12;
    doc.setFont("helvetica", "normal");
    for (const m of items) {
      ensureSpace(12);
      doc.setFontSize(10);
      doc.text(`• ${m.label}  (~${m.estMinutes} min)`, margin + 8, y);
      y += 12;
      writeWrapped(m.hint, 9, 22);
    }
    y += 4;
  }

  // ── Timeline ──
  heading("Suggested Timeline");
  for (const t of pack.suggestedTimeline) {
    ensureSpace(14);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(`${t.window}:`, margin, y);
    doc.setFont("helvetica", "normal");
    const w = doc.getTextWidth(`${t.window}: `);
    const lines = doc.splitTextToSize(t.milestone, maxWidth - w);
    doc.text(lines[0] ?? "", margin + w, y);
    y += 14;
    for (let i = 1; i < lines.length; i++) {
      ensureSpace(12);
      doc.text(lines[i], margin + w, y);
      y += 12;
    }
  }

  // Footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(140);
    doc.text(
      `DearCampus Handoff Pack · Page ${i} of ${pageCount}`,
      pageWidth / 2,
      pageHeight - 24,
      { align: "center" },
    );
  }

  doc.save(`dearcampus-handoff-${Date.now()}.pdf`);
};
