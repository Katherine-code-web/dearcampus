import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Mascot from "@/components/Mascot";
import Footer from "@/components/Footer";
import { ExternalLink } from "lucide-react";

const Card = ({
  id,
  emoji,
  title,
  accent = "hsl(var(--coral))",
  children,
}: {
  id?: string;
  emoji: string;
  title: string;
  accent?: string;
  children: React.ReactNode;
}) => (
  <section
    id={id}
    className="bg-white rounded-3xl p-6 shadow-bubbly border-2 border-navy/10 scroll-mt-24"
    style={{ borderLeft: `6px solid ${accent}` }}
  >
    <h2 className="font-display text-2xl text-navy mb-3 flex items-center gap-2">
      <span>{emoji}</span> {title}
    </h2>
    <div className="text-sm text-foreground/85 leading-relaxed space-y-3">{children}</div>
  </section>
);

const AboutData = () => {
  const { hash } = useLocation();

  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0 });
      return;
    }
    const id = hash.replace("#", "");
    setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }, [hash]);

  return (
    <div className="min-h-screen bg-cream">
      <Navbar />
      <main className="pt-28 pb-20 px-6">
        <div className="max-w-3xl mx-auto space-y-6">
          {/* Header */}
          <header className="text-center mb-4">
            <div className="inline-block mb-4 px-4 py-1.5 rounded-full bg-coral/15 border-2 border-coral/40 text-coral text-sm font-bold">
              📊 Transparency
            </div>
            <h1 className="font-display text-4xl md:text-5xl font-bold text-navy mb-3">
              About Our <span className="text-coral">Data</span>
            </h1>
            <p className="text-lg text-muted-foreground italic">
              "We believe you deserve to know exactly how our scores are made."
            </p>
          </header>

          {/* Section 1: Sources */}
          <Card emoji="🏛️" title="Where does our data come from?" accent="hsl(var(--mint-bg))">
            <p>
              All school data comes from the <b>U.S. Department of Education's College Scorecard</b> — a public dataset updated annually.
            </p>
            <a
              href="https://collegescorecard.ed.gov"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-extrabold text-mint-bg hover:underline"
            >
              🔗 View College Scorecard <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <div className="bg-cream rounded-2xl p-4 border-2 border-dashed border-navy/15">
              <b className="text-navy">Data includes:</b>
              <ul className="mt-2 space-y-1 list-disc list-inside text-sm">
                <li>Tuition & net price</li>
                <li>Graduation rates</li>
                <li>Median 10-year earnings</li>
                <li>Admission rates</li>
                <li>School size & location</li>
              </ul>
            </div>
            <p className="text-xs text-muted-foreground">
              Academic year: <b>2022–23</b> · Last refreshed when our backend last queried the API.
            </p>
          </Card>

          {/* Section 2: Scores */}
          <Card id="vibe" emoji="💘" title="Vibe Check Score" accent="hsl(var(--coral))">
            <p>Your personal match score (0–10) calculated using your <b>Priority Weight</b> sliders.</p>
            <div className="rounded-2xl bg-cream p-4 font-mono text-xs text-navy border-2 border-dashed border-navy/15 leading-relaxed">
              (cost_score × cost_weight)<br />
              + (earn_score × earn_weight)<br />
              + (prestige_score × pres_weight)<br />
              + (admit_score × admit_weight)<br />
              ÷ (sum of all weights) × 10 = <b className="text-coral">Vibe Score</b>
            </div>
            <p>Each sub-score is normalized 0–1 using min-max scaling across all schools in our dataset.</p>
            <div className="rounded-2xl bg-coral/10 p-3 text-xs border-2 border-coral/30">
              ⚠️ This score is <b>personal</b> — the same school can score 8/10 for one student and 5/10 for another based on their weights.
            </div>
          </Card>

          <Card id="roi" emoji="🚀" title="ROI Score" accent="hsl(var(--mint-bg))">
            <p>Return on Investment (0–10) measures earnings relative to total 4-year cost.</p>
            <div className="rounded-2xl bg-cream p-4 font-mono text-xs text-navy border-2 border-dashed border-navy/15 text-center leading-relaxed">
              median_10yr_earnings<br />
              ÷ (annual_cost × 4) = raw_ratio<br />
              <span className="text-muted-foreground">→ normalized to 0–10 (capped at 10, floored at 0)</span>
            </div>
            <div className="rounded-2xl bg-mint-bg/15 p-3 text-xs border-2 border-mint-bg/40">
              <b>Example:</b> $90,768 ÷ ($31,892 × 4) = $90,768 ÷ $127,568 = 0.71 → <b className="text-coral">ROI 7.1/10</b>
            </div>
            <p className="text-xs">
              <b>Earnings source:</b> College Scorecard median earnings 10 years after entry (all students, all majors).
            </p>
            <div className="rounded-2xl bg-gold/15 p-3 text-xs border-2 border-gold/40">
              ⚠️ <b>Limitation:</b> earnings data covers all majors combined. A CS major will likely earn more than the school median.
            </div>
          </Card>

          <Card id="admit" emoji="🚪" title="Admission Rate" accent="hsl(var(--gold))">
            <p>
              <b>Source:</b> <code className="bg-cream px-1.5 py-0.5 rounded text-xs">latest.admissions.admission_rate.overall</code>
            </p>
            <p>This is the <b>overall</b> admit rate for all applicants in the most recent reported year.</p>
            <div className="rounded-2xl bg-gold/15 p-4 text-xs border-2 border-gold/40 space-y-2">
              <b>⚠️ Three important caveats:</b>
              <ol className="list-decimal list-inside space-y-1.5">
                <li>Your personal odds depend on GPA, SAT, major, essays, extracurriculars, and more. This is a starting point, not your actual chance.</li>
                <li>International student admit rates are <b>not</b> reported by College Scorecard and may differ from the overall rate.</li>
                <li>Some schools have strategic admits (ED, athletics, legacy) that affect the overall rate but may not apply to you.</li>
              </ol>
            </div>
            <a
              href="https://www.collegevine.com/admissions-calculator"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-extrabold text-coral hover:underline"
            >
              🔗 Try CollegeVine Chancing for personal odds <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </Card>

          <Card id="tiers" emoji="🐯" title="CP Value Animal Tiers" accent="hsl(var(--grape))">
            <p>Tier classification based on combined ROI Score + Vibe Score:</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-cream p-3 border-2 border-navy/10"><b>🐯 Tiger</b> — ROI &gt; 7 AND Vibe &gt; 7</div>
              <div className="rounded-xl bg-cream p-3 border-2 border-navy/10"><b>🦊 Fox</b> — ROI &gt; 6 OR Vibe &gt; 7</div>
              <div className="rounded-xl bg-cream p-3 border-2 border-navy/10"><b>🐰 Bunny</b> — ROI &gt; 5 AND Vibe &gt; 5</div>
              <div className="rounded-xl bg-cream p-3 border-2 border-navy/10"><b>🐌 Sloth</b> — ROI ≤ 5 OR Vibe ≤ 5</div>
            </div>
            <p className="text-xs italic text-muted-foreground">These are fun indicators only. Always read the full data.</p>
          </Card>

          {/* Section 3: Limitations */}
          <Card emoji="⚠️" title="What our data can't tell you" accent="hsl(var(--coral))">
            <ul className="space-y-2 text-sm">
              <li>❌ <b>Your personal admission odds</b> — use CollegeVine for this.</li>
              <li>❌ <b>Major-specific earnings</b> — all majors are averaged.</li>
              <li>❌ <b>International student tuition</b> — we use out-of-state as a proxy for public schools.</li>
              <li>❌ <b>Campus culture & social life</b> — use Niche for this.</li>
              <li>❌ <b>Real-time scholarship amounts</b> — scholarship data is curated manually and may be outdated.</li>
            </ul>
            <p className="italic text-muted-foreground pt-2 border-t-2 border-dashed border-navy/10">
              We believe being honest about limitations builds more trust than pretending we know everything 🦊
            </p>
          </Card>

          {/* Section 4: Freshness */}
          <Card emoji="🗓️" title="How current is our data?" accent="hsl(var(--sky))">
            <p>College Scorecard releases new data annually (usually Oct–Nov).</p>
            <div className="rounded-2xl bg-cream p-4 border-2 border-dashed border-navy/15 text-sm">
              <div><b>Current dataset:</b> 2022–23</div>
              <div><b>Next update expected:</b> Late 2025</div>
            </div>
            <p className="text-xs text-muted-foreground">
              Tuition figures may not reflect the most recent academic year. Always verify with the school's official website before applying.
            </p>
            <a
              href="https://collegescorecard.ed.gov"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-extrabold text-sky hover:underline"
            >
              🔗 Check College Scorecard for the most current data <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </Card>
        </div>
      </main>
      <Footer />
      <Mascot />
    </div>
  );
};

export default AboutData;
