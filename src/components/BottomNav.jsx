import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Ellipsis,
  GitBranch,
  Handshake,
  Heart,
  House,
  ListChecks,
  LogIn,
  PawPrint,
  Plus,
  Stethoscope,
  Store,
  Syringe,
  User,
} from "lucide-react";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { isActivePath } from "@/lib/navigation";
import { authService } from "@/services/api";

const visitorTabs = [
  { label: "Início", to: "/", icon: House },
  { label: "Pedigree", to: "/pedigree", icon: GitBranch },
  { label: "Parcerias", to: "/parcerias", icon: Handshake },
  { label: "Entrar", to: "/login", icon: LogIn },
];

const memberTabs = [
  { label: "Início", to: "/", icon: House },
  { label: "Pets", to: "/pets", icon: PawPrint },
  { label: "Saúde", to: "/saude", icon: Syringe },
  { label: "MatchPet", to: "/matchpet", icon: Heart, soon: true },
];

const moreItems = [
  { label: "Vitrine Pet", to: "/vitrine-pet", icon: Store },
  { label: "Parcerias", to: "/parcerias", icon: Handshake },
  { label: "Histórico veterinário", to: "/historico-medico", icon: Stethoscope },
  { label: "Tarefas", to: "/tasks", icon: ListChecks },
  { label: "Meu perfil", to: "/perfil", icon: User },
];

// Estas páginas acendem "Mais", e não "Pets" ou "Saúde".
const morePaths = ["/vitrine-pet", "/filhotes", "/parcerias", "/perfil", "/tasks", "/historico-medico"];

const tabClass = (active) =>
  `relative flex min-h-[64px] w-full flex-col items-center justify-center gap-1 px-0.5 text-xs max-[300px]:text-[11px] font-semibold outline-none transition-transform duration-200 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary motion-safe:active:scale-95 [@media(max-height:500px)]:min-h-[48px] [@media(max-height:500px)]:gap-0 ${
    active ? "text-primary" : "text-muted-foreground"
  }`;

const TabContent = ({ icon: Icon, label, active, soon }) => (
  <>
    {soon && (
      <span className="absolute left-1/2 top-0.5 ml-1 whitespace-nowrap rounded-full bg-[hsl(var(--accent-yellow))] px-1.5 py-0.5 text-[9px] font-bold leading-none text-foreground">
        Em breve
      </span>
    )}
    <span
      className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-300 [@media(max-height:500px)]:h-6 ${
        active ? "bg-primary-soft" : ""
      }`}
    >
      <Icon
        aria-hidden="true"
        className={`h-5 w-5 ${active ? "motion-safe:animate-[bounce-in_0.4s_ease-out]" : ""}`}
      />
    </span>
    <span className="max-w-full truncate leading-none">{label}</span>
  </>
);

/** Barra de navegação fixa embaixo, para celulares e tablets (abaixo de 1024px). */
const BottomNav = () => {
  const { pathname } = useLocation();
  const [isLoggedIn, setIsLoggedIn] = useState(() => Boolean(authService.getCurrentUser()));

  useEffect(() => {
    setIsLoggedIn(Boolean(authService.getCurrentUser()));
    return authService.onAuthStateChange((user) => setIsLoggedIn(Boolean(user)));
  }, []);

  const tabs = isLoggedIn ? memberTabs : visitorTabs;
  const moreActive = isLoggedIn && morePaths.some((path) => pathname.startsWith(path));

  return (
    <nav
      aria-label="Navegação principal"
      className="bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_-12px_rgb(0_0_0/0.18)] backdrop-blur-xl lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl">
        {tabs.map(({ label, to, icon, soon }) => {
          const active = !moreActive && isActivePath(pathname, to);
          return (
            <li key={to} className="min-w-0 flex-1">
              <Link to={to} aria-current={active ? "page" : undefined} className={tabClass(active)}>
                <TabContent icon={icon} label={label} active={active} soon={soon} />
              </Link>
            </li>
          );
        })}

        {isLoggedIn && (
          <li className="min-w-0 flex-1">
            <Sheet>
              <SheetTrigger className={tabClass(moreActive)}>
                <TabContent icon={Ellipsis} label="Mais" active={moreActive} />
              </SheetTrigger>
              <SheetContent
                side="bottom"
                aria-describedby={undefined}
                closeLabel="Fechar mais opções"
                className="mx-auto max-h-[85dvh] max-w-xl overflow-y-auto rounded-t-3xl px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-5"
              >
                <SheetTitle className="mb-3 px-2">Mais opções</SheetTitle>
                <ul className="grid gap-1 min-[420px]:grid-cols-2">
                  {moreItems.map(({ label, to, icon: Icon }) => {
                    const active = isActivePath(pathname, to);
                    return (
                      <li key={to}>
                        <SheetClose asChild>
                          <Link
                            to={to}
                            aria-current={active ? "page" : undefined}
                            className={`flex min-h-[48px] items-center gap-3 rounded-xl px-3 text-base font-medium transition-colors ${
                              active ? "bg-primary-soft text-primary" : "text-foreground hover:bg-muted"
                            }`}
                          >
                            <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-primary" />
                            {label}
                          </Link>
                        </SheetClose>
                      </li>
                    );
                  })}
                </ul>
                <SheetClose asChild>
                  <Link
                    to="/pets/novo"
                    className="gradient-primary mt-3 flex min-h-[48px] items-center justify-center gap-2 rounded-full text-base font-semibold text-primary-foreground shadow-soft"
                  >
                    <Plus aria-hidden="true" className="h-5 w-5" />
                    Adicionar pet
                  </Link>
                </SheetClose>
              </SheetContent>
            </Sheet>
          </li>
        )}
      </ul>
    </nav>
  );
};

export default BottomNav;
