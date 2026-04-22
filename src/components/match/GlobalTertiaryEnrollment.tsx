import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchTertiaryEnrollment,
  type EnrollmentDataset,
} from "@/lib/internationalProgression";

const DEFAULT_COUNTRY = "USA";

const GlobalTertiaryEnrollment = () => {
  const [data, setData] = useState<EnrollmentDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [country, setCountry] = useState<string>(DEFAULT_COUNTRY);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchTertiaryEnrollment()
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError(null);
        if (!d.byCountry[country]) {
          // fallback to USA if available, else first country
          setCountry(d.byCountry[DEFAULT_COUNTRY] ? DEFAULT_COUNTRY : d.countries[0]?.code ?? "");
        }
      })
      .catch(() => {
        if (!alive) return;
        setError(
          "⚠️ Couldn't load global enrollment data. / 無法載入全球升學率資料,請稍後再試。",
        );
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const series = useMemo(
    () => (data && country ? data.byCountry[country] ?? [] : []),
    [data, country],
  );
  const latest = data && country ? data.latest[country] : undefined;

  return (
    <section
      className="rounded-3xl border-2 border-navy/10 bg-white p-4 shadow-bubbly"
      aria-label="Global Tertiary Enrollment Benchmark"
    >
      <header className="mb-3">
        <h3 className="font-display text-base text-navy leading-tight">
          🌍 Global Tertiary Enrollment Benchmark
        </h3>
        <p className="text-xs text-muted-foreground font-semibold">
          全球高等教育升學率基準
        </p>
        <p className="text-[11px] text-muted-foreground mt-1">
          Source: World Bank · Indicator SE.TER.ENRR (Gross enrollment ratio, tertiary, %)
        </p>
      </header>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : error ? (
        <p className="text-sm text-coral font-semibold">{error}</p>
      ) : !data ? null : (
        <>
          <div className="mb-3">
            <Select value={country} onValueChange={setCountry}>
              <SelectTrigger className="rounded-full">
                <SelectValue placeholder="Select a country / 選擇國家" />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {data.countries.map((c) => (
                  <SelectItem key={c.code} value={c.code}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {series.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No data available for this country. / 此國家暫無資料。
            </p>
          ) : (
            <>
              <div className="mb-3 rounded-2xl bg-[hsl(var(--mint-soft))] p-3 border border-navy/10">
                <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-foreground">
                  Latest tertiary enrollment rate
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-navy">
                    {latest ? `${latest.tertiary_enrollment_rate.toFixed(1)}%` : "—"}
                  </span>
                  {latest && (
                    <span className="text-xs text-muted-foreground font-semibold">
                      ({latest.year})
                    </span>
                  )}
                </div>
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={series} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="year"
                      tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                      tickFormatter={(v) => `${v}%`}
                      width={44}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid hsl(var(--border))",
                        fontSize: 12,
                      }}
                      formatter={(v: number) => [`${v.toFixed(1)}%`, "Enrollment"]}
                    />
                    <Line
                      type="monotone"
                      dataKey="tertiary_enrollment_rate"
                      stroke="hsl(var(--coral))"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: "hsl(var(--coral))" }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
};

export default GlobalTertiaryEnrollment;
