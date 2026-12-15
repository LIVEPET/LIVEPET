import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import Logo from "./Logo";
import UserMenu from "./UserMenu";
import BotoesDoTopo from "./acessibilidade/BotoesDoTopo";
import { isActivePath, memberNavItems, publicNavItems } from "@/lib/navigation";
import { authService } from "@/services/api";

const Header = () => {
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    setCurrentUser(authService.getCurrentUser());
    const unsubscribe = authService.onAuthStateChange((user) => {
      setCurrentUser(user);
    });
    return unsubscribe;
  }, []);

  const isLoggedIn = Boolean(currentUser);
  const navItems = isLoggedIn ? memberNavItems : publicNavItems;

  // Folga entre os dois limites para a barra não ficar piscando ao encolher.
  useEffect(() => {
    const onScroll = () => setScrolled((was) => window.scrollY > (was ? 8 : 48));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Quem gruda logo abaixo do topo (ex.: filtros de Parcerias) usa --header-h.
  useEffect(() => {
    document.documentElement.toggleAttribute("data-header-compact", scrolled);
    return () => document.documentElement.removeAttribute("data-header-compact");
  }, [scrolled]);

  return (
    <header
      className={`sticky top-0 z-50 border-b transition-all duration-300 [@media(max-height:500px)]:relative ${
        scrolled
          ? "border-border/60 bg-background/85 shadow-sm backdrop-blur-xl"
          : "border-transparent bg-background/60 backdrop-blur-lg"
      }`}
    >
      <div
        className={`container flex items-center justify-between gap-3 transition-[height] duration-300 ${
          scrolled ? "h-14 lg:h-16" : "h-16 lg:h-20"
        }`}
      >
        <Logo
          className={`min-h-[44px] shrink-0 [&_img]:transition-[height] [&_img]:duration-300 ${
            scrolled ? "[&_img]:h-9 lg:[&_img]:h-11" : ""
          }`}
        />

        {/* Computador: links no topo. No celular e tablet eles ficam na barra de baixo. */}
        <nav aria-label="Navegação principal" className="hidden items-center gap-0.5 lg:flex">
          {navItems.map((item) => {
            const active = isActivePath(pathname, item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? "page" : undefined}
                className={`group relative inline-flex min-h-[44px] items-center whitespace-nowrap rounded-full px-3 text-sm font-medium outline-none transition-smooth focus-visible:ring-2 focus-visible:ring-primary xl:px-3.5 ${
                  active
                    ? "bg-primary-soft text-primary"
                    : "text-muted-foreground hover:text-primary"
                }`}
              >
                {item.label}
                {item.soon && (
                  <span className="ml-1.5 rounded-full bg-[hsl(var(--accent-yellow))] px-1.5 py-0.5 text-[10px] font-bold leading-none text-foreground dark:text-[hsl(155_30%_8%)]">
                    Em breve
                  </span>
                )}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute bottom-1 left-1/2 h-0.5 -translate-x-1/2 rounded-full bg-primary transition-all duration-300 ${
                    active ? "w-5 opacity-100" : "w-0 opacity-0 group-hover:w-3 group-hover:opacity-60"
                  }`}
                />
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {isLoggedIn && (
            <Button
              asChild
              className="hidden h-11 rounded-full gradient-primary px-4 text-primary-foreground shadow-soft transition-bounce hover:scale-[1.03] hover:shadow-glow md:inline-flex"
            >
              <Link to="/pets/novo" aria-label="Adicionar pet">
                <Plus aria-hidden="true" className="h-4 w-4" />
                <span className="lg:hidden xl:inline">Adicionar pet</span>
                <span className="hidden lg:inline xl:hidden">Pet</span>
              </Link>
            </Button>
          )}
          <BotoesDoTopo />
          <UserMenu />
        </div>
      </div>
    </header>
  );
};

export default Header;
