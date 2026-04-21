import { Link } from "react-router-dom";

const Footer = () => (
  <footer className="border-t-2 border-dashed border-navy/10 bg-cream/60 py-6 px-6">
    <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
      <div className="flex items-center gap-3 flex-wrap justify-center">
        <span>© 2025 DearUni</span>
        <span className="text-navy/20">|</span>
        <Link to="/about-data" className="font-bold text-navy hover:text-coral transition-colors">
          📊 About Our Data
        </Link>
        <span className="text-navy/20">|</span>
        <Link to="/about" className="hover:text-coral transition-colors">
          About
        </Link>
      </div>
      <p className="text-center md:text-right max-w-md">
        Data sourced from U.S. Dept of Education College Scorecard. Not affiliated with any university or government agency.
      </p>
    </div>
  </footer>
);

export default Footer;
