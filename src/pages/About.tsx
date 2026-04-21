import Navbar from "@/components/Navbar";
import Mascot from "@/components/Mascot";

const About = () => {
  return (
    <div className="min-h-screen bg-cream">
      <Navbar />
      <main className="pt-28 pb-20 px-6 relative overflow-hidden">
        <div className="absolute -top-10 -right-10 w-72 h-72 rounded-full bg-coral/10 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 -left-10 w-72 h-72 rounded-full bg-mint/15 blur-3xl pointer-events-none" />

        <article className="max-w-3xl mx-auto relative">
          <div className="inline-block mb-4 px-4 py-1.5 rounded-full bg-coral/15 border-2 border-coral/40 text-coral text-sm font-bold">
            🦊 Our Story
          </div>
          <h1 className="font-display text-4xl md:text-6xl font-bold text-navy mb-6">
            The Story Behind <span className="text-coral">DearUni</span>
          </h1>
          <div className="space-y-5 text-lg text-foreground/80 leading-relaxed">
            <p className="bg-white rounded-3xl p-6 shadow-bubbly border-2 border-navy-deep/10">
              DearUni is an AI agent that helps students cut through the noise of thousands of universities and find their five best-fit schools — based on real outcomes, real costs, and a profile that reflects who they actually are.
            </p>
            <p className="bg-white rounded-3xl p-6 shadow-bubbly border-2 border-navy-deep/10">
              We combine official data from the U.S. Department of Education's College Scorecard with reasoning from Anthropic's Claude to weigh admission chances, affordability for your situation, scholarship eligibility, and post-graduation employment outcomes.
            </p>
            <p className="text-muted-foreground italic text-center pt-2">
              Built for international and domestic students alike. No accounts, no spam — just clear matches. ✨
            </p>
          </div>
        </article>
      </main>
      <Mascot />
    </div>
  );
};

export default About;
