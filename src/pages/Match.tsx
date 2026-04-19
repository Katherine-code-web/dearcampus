import { useState } from "react";
import Navbar from "@/components/Navbar";

const Match = () => {
  const [form, setForm] = useState({
    nationality: "",
    gpa: "",
    sat: "",
    budget: "",
    field: "",
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // TODO: wire up to AI matching edge function
    console.log("Match request:", form);
  };

  return (
    <div className="min-h-screen bg-surface">
      <Navbar />
      <main className="pt-28 pb-20 px-6">
        <div className="max-w-3xl mx-auto">
          <h1 className="font-display text-4xl md:text-5xl font-bold text-foreground mb-3">
            Tell us about yourself
          </h1>
          <p className="text-muted-foreground mb-10">
            We'll analyze 15,000+ U.S. schools and return your Top 5 best-fit
            matches.
          </p>

          <form
            onSubmit={handleSubmit}
            className="bg-card rounded-2xl p-8 shadow-card space-y-6 border border-border"
          >
            <div className="grid md:grid-cols-2 gap-6">
              <Field label="Nationality">
                <select
                  name="nationality"
                  value={form.nationality}
                  onChange={handleChange}
                  className="input"
                  required
                >
                  <option value="">Select…</option>
                  <option>United States</option>
                  <option>India</option>
                  <option>China</option>
                  <option>Nigeria</option>
                  <option>Brazil</option>
                  <option>Mexico</option>
                  <option>Other</option>
                </select>
              </Field>

              <Field label="Field of Study">
                <input
                  name="field"
                  value={form.field}
                  onChange={handleChange}
                  placeholder="e.g. Computer Science"
                  className="input"
                  required
                />
              </Field>

              <Field label="GPA (4.0 scale)">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="4"
                  name="gpa"
                  value={form.gpa}
                  onChange={handleChange}
                  placeholder="3.8"
                  className="input"
                  required
                />
              </Field>

              <Field label="SAT Score">
                <input
                  type="number"
                  min="400"
                  max="1600"
                  name="sat"
                  value={form.sat}
                  onChange={handleChange}
                  placeholder="1450"
                  className="input"
                  required
                />
              </Field>

              <Field label="Annual Budget (USD)" className="md:col-span-2">
                <input
                  type="number"
                  min="0"
                  name="budget"
                  value={form.budget}
                  onChange={handleChange}
                  placeholder="40000"
                  className="input"
                  required
                />
              </Field>
            </div>

            <button
              type="submit"
              className="w-full gradient-teal text-white text-lg font-semibold py-4 rounded-xl shadow-glow hover:scale-[1.01] transition-transform"
            >
              Find My Top 5 Matches →
            </button>
          </form>

          <p className="mt-6 text-sm text-muted-foreground text-center">
            🔒 Your data is processed securely and never stored.
          </p>
        </div>
      </main>

      <style>{`
        .input {
          width: 100%;
          padding: 0.75rem 1rem;
          border-radius: 0.625rem;
          border: 1px solid hsl(var(--border));
          background: hsl(var(--background));
          color: hsl(var(--foreground));
          outline: none;
          transition: border-color 0.15s, box-shadow 0.15s;
        }
        .input:focus {
          border-color: hsl(var(--teal));
          box-shadow: 0 0 0 3px hsl(var(--teal) / 0.15);
        }
      `}</style>
    </div>
  );
};

const Field = ({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) => (
  <label className={`block ${className}`}>
    <span className="block text-sm font-medium text-foreground mb-2">
      {label}
    </span>
    {children}
  </label>
);

export default Match;
