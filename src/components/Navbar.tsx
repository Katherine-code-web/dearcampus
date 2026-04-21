import { Link, NavLink, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";

const Navbar = () => {
  const location = useLocation();
  const isLanding = location.pathname === "/";

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      "text-sm font-semibold transition-all hover:scale-105",
      isLanding ? "text-white/90 hover:text-white" : "text-navy/80 hover:text-coral",
      isActive && (isLanding ? "text-white underline underline-offset-4 decoration-2 decoration-gold" : "text-coral underline underline-offset-4 decoration-2")
    );

  return (
    <header
      className={cn(
        "fixed top-0 inset-x-0 z-50 transition-all duration-300",
        isLanding
          ? "bg-transparent"
          : "bg-cream/90 backdrop-blur-md border-b-2 border-dashed border-navy-deep/10"
      )}
    >
      <nav className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link
          to="/"
          className={cn(
            "font-display text-2xl font-bold flex items-center gap-1 hover:scale-105 transition-transform",
            isLanding ? "text-white" : "text-navy"
          )}
        >
          <span className="text-2xl">✉️</span>
          <span>Dear<span className="text-coral">Uni</span></span>
        </Link>
        <div className="flex items-center gap-6 md:gap-8">
          <NavLink to="/" end className={linkClass}>
            Home
          </NavLink>
          <NavLink to="/match" className={linkClass}>
            Match
          </NavLink>
          <NavLink to="/about" className={linkClass}>
            About
          </NavLink>
          <NavLink to="/about-data" className={linkClass}>
            📊 Data
          </NavLink>
        </div>
      </nav>
    </header>
  );
};

export default Navbar;
