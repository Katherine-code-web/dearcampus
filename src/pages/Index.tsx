import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import StatsBar from "@/components/StatsBar";
import Mascot, { MascotImage } from "@/components/Mascot";
import Particles from "@/components/Particles";

const features = [
  {
    icon: "🦊",
    title: "Smart Sniffing",
    desc: "Our AI sniffs out employment outcomes, tuition, and admission chances so you don't have to.",
    bg: "hsl(var(--coral) / 0.12)",
    ring: "hsl(var(--coral))",
  },
  {
    icon: "🌍",
    title: "Globe-Trotter Friendly",
    desc: "Cost analysis tuned for international or domestic students — no surprises.",
    bg: "hsl(var(--mint) / 0.18)",
    ring: "hsl(var(--mint))",
  },
  {
    icon: "🎁",
    title: "Scholarship Treasure",
    desc: "Discovers grants and aid you're actually eligible for. Free money: found.",
    bg: "hsl(var(--gold) / 0.18)",
    ring: "hsl(var(--gold))",
  },
];

const Index = () => {
  const scrollToFeatures = () => {
    document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-cream">
      <Navbar />

      {/* Hero */}
      <section className="relative min-h-screen gradient-hero flex items-center justify-center overflow-hidden">
        <Particles count={22} />
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[600px] rounded-full bg-coral/20 blur-3xl pointer-events-none" />
        <div className="absolute bottom-6 left-6 opacity-90 hidden md:block drop-shadow-2xl mascot-bob">
          <MascotImage size={200} />
        </div>

        <div className="relative max-w-5xl mx-auto px-6 text-center pt-24 pb-16">
          <div className="inline-block mb-6 px-4 py-1.5 rounded-full bg-white/15 backdrop-blur border border-white/30 text-white/90 text-sm font-semibold animate-fade-up">
            🗺️ Your epic college quest starts here
          </div>
          <h1 className="font-display text-5xl md:text-7xl font-bold text-white leading-tight animate-fade-up">
            Dear Future Me, <br className="hidden md:block" />
            <span className="bg-gradient-to-r from-gold via-coral-soft to-mint bg-clip-text text-transparent">
              I found the perfect university.
            </span>
          </h1>
          <p
            className="mt-6 text-lg md:text-xl text-white/85 max-w-2xl mx-auto animate-fade-up"
            style={{ animationDelay: "150ms" }}
          >
            Tell us your story. We'll find the 5 schools worth applying to.
          </p>

          <div className="mt-8 flex justify-center animate-fade-up" style={{ animationDelay: "300ms" }}>
            <StatsBar />
          </div>

          <div
            className="mt-10 flex flex-col sm:flex-row gap-4 justify-center animate-fade-up"
            style={{ animationDelay: "450ms" }}
          >
            <Link
              to="/match"
              className="gradient-sunrise text-white text-lg font-bold px-8 py-4 rounded-full shadow-glow hover:scale-[1.05] hover:rotate-[-1deg] transition-transform"
            >
              ✨ Start the Quest →
            </Link>
            <button
              onClick={scrollToFeatures}
              className="border-2 border-white/40 text-white text-lg font-semibold px-8 py-4 rounded-full hover:bg-white/10 transition-colors"
            >
              How It Works ↓
            </button>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="how-it-works" className="py-24 px-6 bg-cream relative overflow-hidden">
        <div className="absolute -top-20 -right-20 w-80 h-80 rounded-full bg-coral/10 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-20 w-80 h-80 rounded-full bg-mint/10 blur-3xl pointer-events-none" />

        <div className="max-w-6xl mx-auto relative">
          <h2 className="font-display text-3xl md:text-5xl font-bold text-center text-navy mb-4">
            Three Paws, One Perfect Match 🐾
          </h2>
          <p className="text-center text-muted-foreground mb-14 max-w-2xl mx-auto">
            Three intelligent layers working together to surface your best-fit schools.
          </p>

          <div className="grid md:grid-cols-3 gap-6">
            {features.map((f, i) => (
              <div
                key={f.title}
                className="rounded-3xl p-8 shadow-bubbly tilt-hover animate-fade-up bg-white border-2"
                style={{ animationDelay: `${i * 200}ms`, borderColor: f.ring + "55", background: `linear-gradient(180deg, ${f.bg} 0%, white 100%)` }}
              >
                <div className="text-5xl mb-4">{f.icon}</div>
                <h3 className="font-display text-2xl font-bold text-navy mb-2">{f.title}</h3>
                <p className="text-foreground/75 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t-2 border-dashed border-navy-deep/10 py-8 px-6 bg-white">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3 text-sm text-muted-foreground">
          <p className="font-semibold">✉️ DearUni — Powered by College Scorecard & Claude AI</p>
          <p className="opacity-70">✦ Made with love for students everywhere</p>
        </div>
      </footer>

      <Mascot />
    </div>
  );
};

export default Index;
