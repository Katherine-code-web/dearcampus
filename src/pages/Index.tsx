import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import StatsBar from "@/components/StatsBar";

const features = [
  {
    icon: "🎓",
    title: "Smart Matching",
    desc: "AI analyzes employment outcomes, tuition, and admission chances.",
  },
  {
    icon: "🌍",
    title: "Nationality-Aware",
    desc: "Cost analysis adjusted for international vs domestic students.",
  },
  {
    icon: "💰",
    title: "Scholarship Finder",
    desc: "Discovers grants and aid you're actually eligible for.",
  },
];

const Index = () => {
  const scrollToFeatures = () => {
    document
      .getElementById("how-it-works")
      ?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-surface">
      <Navbar />

      {/* Hero */}
      <section className="relative min-h-screen gradient-hero flex items-center justify-center overflow-hidden">
        {/* decorative glow */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[600px] rounded-full bg-teal/20 blur-3xl pointer-events-none" />

        <div className="relative max-w-5xl mx-auto px-6 text-center pt-24 pb-16">
          <h1 className="font-display text-5xl md:text-7xl font-bold text-white leading-tight animate-fade-up">
            Dear Future Me, <br className="hidden md:block" />
            <span className="bg-gradient-to-r from-teal-light to-gold bg-clip-text text-transparent">
              I found the perfect university.
            </span>
          </h1>
          <p
            className="mt-6 text-lg md:text-xl text-white/80 max-w-2xl mx-auto animate-fade-up"
            style={{ animationDelay: "150ms" }}
          >
            Tell us your story. We'll find the 5 schools worth applying to.
          </p>

          <div
            className="mt-8 flex justify-center animate-fade-up"
            style={{ animationDelay: "300ms" }}
          >
            <StatsBar />
          </div>

          <div
            className="mt-10 flex flex-col sm:flex-row gap-4 justify-center animate-fade-up"
            style={{ animationDelay: "450ms" }}
          >
            <Link
              to="/match"
              className="gradient-teal text-white text-lg font-semibold px-8 py-4 rounded-xl shadow-glow hover:scale-[1.03] transition-transform"
            >
              Start Matching →
            </Link>
            <button
              onClick={scrollToFeatures}
              className="border border-white/40 text-white text-lg font-semibold px-8 py-4 rounded-xl hover:bg-white/10 transition-colors"
            >
              How It Works ↓
            </button>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="how-it-works" className="py-24 px-6 bg-surface">
        <div className="max-w-6xl mx-auto">
          <h2 className="font-display text-3xl md:text-5xl font-bold text-center text-foreground mb-4">
            How It Works
          </h2>
          <p className="text-center text-muted-foreground mb-14 max-w-2xl mx-auto">
            Three intelligent layers working together to surface your best-fit
            schools.
          </p>

          <div className="grid md:grid-cols-3 gap-6">
            {features.map((f, i) => (
              <div
                key={f.title}
                className="glass-card rounded-2xl p-8 shadow-card hover:-translate-y-1 transition-transform animate-fade-up"
                style={{ animationDelay: `${i * 200}ms` }}
              >
                <div className="text-4xl mb-4">{f.icon}</div>
                <h3 className="font-display text-2xl font-bold text-foreground mb-2">
                  {f.title}
                </h3>
                <p className="text-muted-foreground leading-relaxed">
                  {f.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-8 px-6 bg-background">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3 text-sm text-muted-foreground">
          <p>DearUni — Powered by College Scorecard & Claude AI</p>
          <p className="opacity-70">✦ Made with love for students everywhere</p>
        </div>
      </footer>
    </div>
  );
};

export default Index;
