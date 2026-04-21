import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Mascot from "@/components/Mascot";
import StatsBar from "@/components/StatsBar";
import cheetahImg from "@/assets/chibi-cheetah.png";
import foxImg from "@/assets/chibi-fox.png";
import bunnyImg from "@/assets/chibi-bunny.png";
import buffaloImg from "@/assets/chibi-buffalo.png";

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
    bg: "hsl(var(--mint-bg) / 0.18)",
    ring: "hsl(var(--mint-bg))",
  },
  {
    icon: "🎁",
    title: "Scholarship Treasure",
    desc: "Discovers grants and aid you're actually eligible for. Free money: found.",
    bg: "hsl(var(--gold) / 0.25)",
    ring: "hsl(var(--gold))",
  },
];

const heroAnimals = [
  { src: cheetahImg, alt: "Cheetah", delay: 0 },
  { src: foxImg, alt: "Fox", delay: 120 },
  { src: bunnyImg, alt: "Bunny", delay: 240 },
  { src: buffaloImg, alt: "Buffalo", delay: 360 },
];

const Index = () => {
  const scrollToFeatures = () => {
    document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-[hsl(var(--mint-bg))]">
      <Navbar />

      {/* Hero — chibi parade */}
      <section className="relative min-h-screen bg-[hsl(var(--mint-bg))] flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0 pattern-dots opacity-60 pointer-events-none" />

        <div className="relative max-w-6xl mx-auto px-6 text-center pt-28 pb-12">
          <div className="inline-block mb-5 px-4 py-1.5 rounded-full bg-white/25 backdrop-blur border-2 border-white/40 text-white text-sm font-extrabold">
            🗺️ Your epic college quest starts here
          </div>
          <h1 className="font-display text-5xl md:text-7xl text-white leading-[1.05] drop-shadow-sm">
            Dear Future Me, <br className="hidden md:block" />
            <span className="bg-gradient-to-r from-[hsl(var(--gold))] via-white to-[hsl(var(--coral))] bg-clip-text text-transparent">
              I found my school.
            </span>
          </h1>
          <p className="mt-5 text-lg md:text-xl text-white/90 max-w-2xl mx-auto font-semibold">
            Tell us your story. We'll find the 5 schools worth applying to.
          </p>

          {/* Chibi parade with speech bubble over the fox */}
          <div className="mt-8 relative">
            {/* speech bubble */}
            <div className="relative inline-block mb-2 bubble-pop">
              <div
                className="bg-white text-navy font-extrabold rounded-2xl px-5 py-3 shadow-bubbly border-2 border-navy/10 inline-block"
                style={{ fontFamily: "Nunito, system-ui, sans-serif" }}
              >
                Hey there! Let's find your perfect school! 🎓
              </div>
              <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-4 h-4 bg-white border-r-2 border-b-2 border-navy/10 rotate-45" />
            </div>

            <div className="flex items-end justify-center gap-2 md:gap-4 flex-wrap">
              {heroAnimals.map((a) => (
                <img
                  key={a.alt}
                  src={a.src}
                  alt={a.alt}
                  className="chibi-in mascot-bob w-24 md:w-36 lg:w-44 h-auto drop-shadow-xl"
                  style={{ animationDelay: `${a.delay}ms` }}
                  draggable={false}
                />
              ))}
            </div>
          </div>

          {/* Search-style CTA */}
          <div className="mt-8 max-w-xl mx-auto">
            <Link
              to="/match"
              className="flex items-center gap-3 bg-white rounded-full pl-5 pr-2 py-2 shadow-bubbly hover:scale-[1.02] transition-transform"
            >
              <span className="text-2xl">🔍</span>
              <span className="flex-1 text-left text-navy/60 font-semibold truncate">
                Tell me about yourself…
              </span>
              <span className="bg-coral text-white font-extrabold px-5 py-3 rounded-full shadow-glow">
                Start →
              </span>
            </Link>
          </div>

          <div className="mt-6 flex justify-center">
            <StatsBar />
          </div>

          <button
            onClick={scrollToFeatures}
            className="mt-6 text-white/90 font-bold underline underline-offset-4 decoration-2 hover:text-white transition"
          >
            How It Works ↓
          </button>
        </div>
      </section>

      {/* Features */}
      <section id="how-it-works" className="py-24 px-6 bg-cream relative overflow-hidden">
        <div className="max-w-6xl mx-auto relative">
          <h2 className="font-display text-3xl md:text-5xl text-navy mb-4 text-center">
            Three Paws, One Perfect Match 🐾
          </h2>
          <p className="text-center text-muted-foreground mb-14 max-w-2xl mx-auto font-semibold">
            Three intelligent layers working together to surface your best-fit schools.
          </p>

          <div className="grid md:grid-cols-3 gap-6">
            {features.map((f, i) => (
              <div
                key={f.title}
                className="rounded-3xl p-8 shadow-bubbly tilt-hover bg-white border-2 chibi-in"
                style={{
                  animationDelay: `${i * 150}ms`,
                  borderColor: f.ring + "55",
                  background: `linear-gradient(180deg, ${f.bg} 0%, white 100%)`,
                }}
              >
                <div className="text-5xl mb-4">{f.icon}</div>
                <h3 className="font-display text-2xl text-navy mb-2">{f.title}</h3>
                <p className="text-foreground/75 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t-2 border-dashed border-navy/10 py-8 px-6 bg-white">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3 text-sm text-muted-foreground">
          <p className="font-bold">✉️ DearUni — Powered by College Scorecard & Claude AI</p>
          <p className="opacity-70">✦ Made with love for students everywhere</p>
        </div>
      </footer>

      <Mascot />
    </div>
  );
};

export default Index;
