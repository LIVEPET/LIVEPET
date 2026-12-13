import { BadgeCheck, GitBranch, PawPrint, QrCode, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";

const prefersReducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

const useCountUp = (target, start, duration = 1000) => {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!start) return;

    if (prefersReducedMotion()) {
      setValue(target);
      return;
    }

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

const StatNumber = ({ value, visible }) => {
  const n = useCountUp(value, visible);

  if (n === value) return n.toLocaleString("pt-BR");

  // Durante a contagem, o leitor de tela recebe o valor final, e não o "0".
  return (
    <>
      <span aria-hidden="true">{n.toLocaleString("pt-BR")}</span>
      <span className="sr-only">{value.toLocaleString("pt-BR")}</span>
    </>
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

  // Sem nenhuma linhagem aceita, o item mostra o recurso em vez de "0".
  const confirmed = stats?.pedigrees ?? 0;
  const pedigreeItem =
    confirmed > 0
      ? {
          value: confirmed,
          label:
            confirmed === 1 ? "Linhagem informada" : "Linhagens informadas",
          icon: BadgeCheck,
        }
      : {
          text: "3 gerações",
          label: "Árvore de pedigree",
          icon: GitBranch,
        };

  const allItems = [
    { id: "pedigrees", ...pedigreeItem },
    {
      id: "pets",
      value: stats?.pets ?? 0,
      label: stats?.pets === 1 ? "Pet cadastrado" : "Pets cadastrados",
      icon: PawPrint,
    },
    {
      id: "tutores",
      value: stats?.tutores ?? 0,
      label: stats?.tutores === 1 ? "Tutor na LivePet" : "Tutores na LivePet",
      icon: Users,
    },
    {
      id: "qr",
      text: "QR Code",
      label: "Identificação do pet",
      icon: QrCode,
    },
  ];
  // Se a API falhar, ficam só os recursos, sem números vazios.
  const items = error ? allItems.filter((item) => item.text) : allItems;

  return (
    <section
      aria-label="A LivePet em dados"
      className="container relative px-3 sm:px-6 lg:-mt-6 lg:px-8"
    >
      <ul
        ref={ref}
        aria-busy={loading}
        className={`grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border/60 bg-border/60 shadow-card ${error ? "" : "md:grid-cols-4"}`}
      >
        {items.map(({ id, value, text, label, icon: Icon }) => (
          <li
            key={id}
            className="flex min-w-0 items-center gap-2 bg-card px-2 py-2.5 sm:px-3 md:px-2 lg:justify-center lg:gap-3 lg:px-4 lg:py-3"
          >
            {loading ? (
              <div
                className="flex items-center gap-2 lg:gap-3"
                role="status"
                aria-label={`Carregando ${label}`}
              >
                <Skeleton className="h-8 w-8 max-[340px]:hidden shrink-0 rounded-lg lg:h-10 lg:w-10 lg:rounded-xl" />
                <div className="space-y-1.5">
                  <Skeleton className="h-5 w-12" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
            ) : (
              <>
                <span
                  aria-hidden="true"
                  className="grid h-8 w-8 max-[340px]:hidden shrink-0 place-items-center rounded-lg bg-primary/10 text-primary lg:h-10 lg:w-10 lg:rounded-xl"
                >
                  <Icon className="h-4 w-4 lg:h-5 lg:w-5" strokeWidth={2} />
                </span>
                <p className="min-w-0">
                  <span className="block font-display text-lg font-extrabold leading-tight tabular-nums text-foreground lg:text-2xl">
                    {text ?? <StatNumber value={value} visible={visible} />}
                  </span>
                  <span className="block text-xs font-medium leading-snug text-muted-foreground lg:text-sm">
                    {label}
                  </span>
                </p>
              </>
            )}
          </li>
        ))}
      </ul>
      {!loading && !error && confirmed > 0 && (
        <p className="mt-1.5 text-center text-xs text-muted-foreground">
          Linhagens declaradas pelos tutores. A LivePet não confere registros
          nem documentos.
        </p>
      )}
    </section>
  );
};

export default Stats;
