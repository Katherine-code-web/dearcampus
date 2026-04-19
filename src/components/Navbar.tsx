import { Link, NavLink, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";

const Navbar = () => {
  const location = useLocation();
  const isLanding = location.pathname === "/";

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      "text-sm font-medium transition-colors hover:opacity-100",
      isLanding ? "text-white/90" : "text-foreground/80",
      isActive && "opacity-100 underline underline-offset-4"
    );

  return (
    <header
      className={cn(
        "fixed top-0 inset-x-0 z-50 transition-all duration-300",
        isLanding
          ? "bg-transparent"
          : "bg-background/90 backdrop-blur-md border-b border-border"
      )}
    >
      <nav className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link
          to="/"
          className={cn(
            "font-display text-xl font-bold",
            isLanding ? "text-white" : "text-foreground"
          )}
        >
          🎯 CollegeMatch
        </Link>
        <div className="flex items-center gap-8">
          <NavLink to="/" end className={linkClass}>
            Home
          </NavLink>
          <NavLink to="/match" className={linkClass}>
            Match
          </NavLink>
          <NavLink to="/about" className={linkClass}>
            About
          </NavLink>
        </div>
      </nav>
    </header>
  );
};

export default Navbar;
