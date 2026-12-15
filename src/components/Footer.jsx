import { Link } from "react-router-dom";
import { ArrowUp, ChevronRight, Heart, PawPrint } from "lucide-react";
import Logo from "./Logo";
import { VITRINE_ATIVA } from "@/lib/navigation";

const productLinks = [
  { label: "Meus Pets", to: "/pets" },
  ...(VITRINE_ATIVA ? [{ label: "Vitrine Pet", to: "/vitrine-pet" }] : []),
  { label: "Pedigree", to: "/pedigree" },
  { label: "MatchPet", to: "/matchpet" },
  { label: "Cartão Pet", to: "/cartao" },
];

const communityLinks = [
  ...(VITRINE_ATIVA ? [{ label: "Adoção", to: "/vitrine-pet?tipo=adocao" }] : []),
  { label: "Parcerias", to: "/parcerias" },
  { label: "Histórico Veterinário", to: "/historico-medico" },
];

const supportLinks = [{ label: "Central de Ajuda", to: "/#faq" }];

const FooterCol = ({ title, links, className = "" }) => (
  <nav aria-label={title} className={className}>
    <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-warm">{title}</h2>
    <ul className="text-[15px]">
      {links.map((link) => (
        <li key={link.label}>
          <Link
            to={link.to}
            className="group inline-flex min-h-[44px] items-center gap-1 rounded-lg text-primary-foreground/80 outline-none transition-smooth hover:translate-x-1 hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-warm lg:min-h-[36px]"
          >
            {link.label}
            <ChevronRight
              aria-hidden="true"
              className="h-4 w-4 -translate-x-1 text-warm opacity-0 transition-smooth group-hover:translate-x-0 group-hover:opacity-100"
            />
          </Link>
        </li>
      ))}
    </ul>
  </nav>
);

const backToTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

const Footer = () => {
  return (
    <footer className="rodape relative isolate mt-16 overflow-hidden bg-foreground text-primary-foreground">
      <div aria-hidden="true" className="h-1.5 bg-gradient-to-r from-primary via-[hsl(var(--accent-yellow))] to-warm animate-gradient" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-10 bottom-10 -z-10">
        <PawPrint className="h-56 w-56 -rotate-12 text-white/[0.04]" />
      </div>

      <div className="container py-12 lg:py-16">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div className="col-span-2 flex flex-col items-center gap-4 text-center lg:col-span-1 lg:items-start lg:text-left">
            <Logo className="superficie-clara rounded-2xl bg-white px-4 py-2 shadow-soft transition-bounce hover:-translate-y-1" />
            <p className="max-w-xs text-base leading-relaxed text-primary-foreground/80">
              Cuidar nunca foi tão fácil. Toda a saúde do seu pet, organizada com carinho.
            </p>
          </div>

          <FooterCol title="Produto" links={productLinks} />
          <FooterCol title="Comunidade" links={communityLinks} />
          <FooterCol title="Suporte" links={supportLinks} className="col-span-2 lg:col-span-1" />
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="container flex flex-col items-center justify-between gap-3 py-5 text-sm text-primary-foreground/70 sm:flex-row">
          <p>© {new Date().getFullYear()} Live Pet. Todos os direitos reservados.</p>
          <p className="flex items-center gap-1.5">
            Feito com
            <Heart aria-label="amor" role="img" className="h-4 w-4 fill-warm text-warm motion-safe:animate-heartbeat" />
            para o seu pet.
          </p>
          <button
            type="button"
            onClick={backToTop}
            className="group inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/20 px-4 font-semibold text-primary-foreground outline-none transition-smooth hover:border-warm hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-warm"
          >
            Voltar ao topo
            <ArrowUp aria-hidden="true" className="h-4 w-4 transition-smooth group-hover:-translate-y-1" />
          </button>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
