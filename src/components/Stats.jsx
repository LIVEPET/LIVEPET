import { PawPrint, Syringe, Users, Building2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";

const useCountUp = (target, start, duration = 1400) => {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!start) return;

    let raf = 0;
    const t0 = performance.now();

    const tick = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);

      setValue(Math.round(target * eased));

      if (p < 1) {
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(raf);
  }, [target, start, duration]);

  return value;
};

const StatCard = ({ stat, index, visible, isLast, error }) => {
  const Icon = stat.icon;
  const n = useCountUp(stat.value, visible && !error);

  return (
    <div
      className="group relative flex flex-col items-center gap-3 rounded-2xl p-4 transition-bounce hover:-translate-y-1 hover:bg-background/60"
      style={{
        animation: visible
          ? `fade-up 0.6s ease-out ${index * 100}ms both`
          : undefined,
      }}
    >
      <div
        className={`relative grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br ${stat.accent} ring-1 ring-border/50 transition-bounce`}
      >
        <Icon
          className={`h-7 w-7 ${stat.iconClass} transition-bounce ${stat.anim}`}
        />

        <span className="pointer-events-none absolute inset-0 rounded-2xl bg-current opacity-0 blur-xl transition-opacity duration-500 group-hover:opacity-20" />
      </div>

      <div className="text-center">
        <p className="font-display text-3xl font-extrabold leading-none text-foreground tabular-nums sm:text-4xl">
          {error ? "—" : n}
        </p>

        <p className="mt-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:text-sm sm:normal-case sm:tracking-normal">
          {stat.label}
        </p>
      </div>

      {!isLast && (
        <span className="pointer-events-none absolute right-0 top-1/2 hidden h-12 w-px -translate-y-1/2 bg-gradient-to-b from-transparent via-border to-transparent lg:block" />
      )}
    </div>
  );
};

const Stats = ({ stats, loading, error }) => {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.3 },
    );

    io.observe(el);

    return () => io.disconnect();
  }, []);

  const statItems = [
    {
      value: stats?.pets ?? 0,
      label: "Pets cadastrados",
      icon: PawPrint,
      accent: "from-primary/20 to-primary/5",
      iconClass: "text-primary",
      anim: "group-hover:rotate-12",
    },
    {
      value: stats?.vacinas ?? 0,
      label: "Vacinas registradas",
      icon: Syringe,
      accent: "from-warm/25 to-warm/5",
      iconClass: "text-warm",
      anim: "group-hover:-rotate-12",
    },
    {
      value: stats?.tutores ?? 0,
      label: "Tutores cadastrados",
      icon: Users,
      accent: "from-yellow/30 to-yellow/5",
      iconClass: "text-accent-yellow",
      anim: "group-hover:scale-110",
    },
    {
      value: stats?.clinicas ?? 0,
      label: "Clínicas cadastradas",
      icon: Building2,
      accent: "from-primary/20 to-warm/10",
      iconClass: "text-primary",
      anim: "group-hover:scale-110",
    },
  ];

  return (
    <section className="container relative pb-4 lg:-mt-6 lg:pb-8">
      <div
        ref={ref}
        aria-busy={loading}
        className="relative overflow-hidden rounded-3xl border border-border/60 bg-card/90 p-3 shadow-card backdrop-blur-sm sm:p-8"
      >
        <div className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-warm/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-16 -bottom-16 h-48 w-48 rounded-full bg-primary/20 blur-3xl" />

        <div className="relative grid grid-cols-2 gap-1 sm:gap-6 lg:grid-cols-4">
          {loading
            ? statItems.map((stat, index) => (
                <div
                  key={stat.label}
                  className="flex flex-col items-center gap-3 rounded-2xl p-4"
                  role="status"
                  aria-label={`Carregando ${stat.label}`}
                >
                  <Skeleton className="h-14 w-14 rounded-2xl" />
                  <div className="flex w-full flex-col items-center gap-2">
                    <Skeleton className="h-9 w-20" />
                    <Skeleton className="h-3 w-28" />
                  </div>
                </div>
              ))
            : statItems.map((stat, index) => (
                <StatCard
                  key={stat.label}
                  stat={stat}
                  index={index}
                  visible={visible}
                  isLast={index === statItems.length - 1}
                  error={error}
                />
              ))}
        </div>
      </div>
    </section>
  );
};

export default Stats;