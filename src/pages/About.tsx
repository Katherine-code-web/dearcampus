import Navbar from "@/components/Navbar";

const About = () => {
  return (
    <div className="min-h-screen bg-surface">
      <Navbar />
      <main className="pt-28 pb-20 px-6">
        <article className="max-w-3xl mx-auto">
          <h1 className="font-display text-4xl md:text-5xl font-bold text-foreground mb-6">
            The Story Behind DearUni
          </h1>
          <div className="space-y-5 text-lg text-foreground/80 leading-relaxed">
            <p>
              DearUni is an AI agent that helps students cut through the
              noise of thousands of universities and find their five best-fit
              schools — based on real outcomes, real costs, and a profile that
              reflects who they actually are.
            </p>
            <p>
              We combine official data from the U.S. Department of Education's
              College Scorecard with reasoning from Anthropic's Claude to weigh
              admission chances, affordability for your situation, scholarship
              eligibility, and post-graduation employment outcomes.
            </p>
            <p className="text-muted-foreground">
              Built for international and domestic students alike. No accounts,
              no spam — just clear matches.
            </p>
          </div>
        </article>
      </main>
    </div>
  );
};

export default About;
