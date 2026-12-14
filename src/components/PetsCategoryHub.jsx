import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { PawPrint, Award, ClipboardList, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/**
 * Hub de Navegação Padronizado da Categoria Pets
 * Utilizado de forma idêntica em:
 * 1. Meus Pets (/pets)
 * 2. Pedigree & Linhagem (/pedigree)
 * 3. Tarefas da Rotina (/tasks)
 * 4. Cartão Digital (/cartao)
 *
 * No celular a barra rola na horizontal (não quebra em várias linhas)
 * e cada item tem 44 px de altura (alvo de toque).
 */
const PetsCategoryHub = ({ petsCount = null, className = "" }) => {
  const location = useLocation();
  const pathname = location.pathname;
  const scrollerRef = useRef(null);
  const activeRef = useRef(null);

  const isPetsActive =
    pathname === "/pets" ||
    (pathname.startsWith("/pets/") && pathname !== "/pets/novo");
  const isPedigreeActive = pathname.startsWith("/pedigree");
  const isTasksActive = pathname.startsWith("/tasks");
  const isCartaoActive = pathname.startsWith("/cartao");

  // Deixa o item ativo visível quando a barra rola (sem mexer na rolagem
  // vertical da página).
  useEffect(() => {
    const scroller = scrollerRef.current;
    const active = activeRef.current;
    if (!scroller || !active) return;
    if (scroller.scrollWidth <= scroller.clientWidth) return;
    scroller.scrollLeft =
      active.offsetLeft - (scroller.clientWidth - active.offsetWidth) / 2;
  }, [pathname]);

  const base =
    "inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm transition-smooth focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
  const activeClass = `${base} font-semibold gradient-primary text-primary-foreground shadow-sm`;
  const inactiveClass = `${base} font-medium text-muted-foreground hover:bg-muted hover:text-foreground`;

  const item = (isActive) => ({
    className: isActive ? activeClass : inactiveClass,
    "aria-current": isActive ? "page" : undefined,
    ref: isActive ? activeRef : undefined,
  });

  return (
    <nav
      aria-label="Seções de pets"
      ref={scrollerRef}
      className={`mb-8 max-w-full overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
    >
      <div className="mx-auto flex w-max items-center gap-1 rounded-full border border-border/80 bg-card/80 p-1 shadow-sm backdrop-blur">
        <Link to="/pets" {...item(isPetsActive)}>
          <PawPrint className="h-4 w-4" aria-hidden="true" /> Meus Pets
          {petsCount !== null && (
            <Badge
              variant={isPetsActive ? "secondary" : "outline"}
              className={`ml-1 h-5 rounded-full px-1.5 text-[10px] ${
                isPetsActive
                  ? "bg-white/20 text-white border-transparent"
                  : ""
              }`}
            >
              {petsCount}
            </Badge>
          )}
        </Link>

        <Link to="/pedigree" {...item(isPedigreeActive)}>
          <Award className="h-4 w-4" aria-hidden="true" /> Pedigree & Linhagem
        </Link>

        <Link to="/tasks" {...item(isTasksActive)}>
          <ClipboardList className="h-4 w-4" aria-hidden="true" /> Tarefas da
          Rotina
        </Link>

        <Link to="/cartao" {...item(isCartaoActive)}>
          <FileText className="h-4 w-4" aria-hidden="true" /> Cartão Digital
        </Link>
      </div>
    </nav>
  );
};

export default PetsCategoryHub;
