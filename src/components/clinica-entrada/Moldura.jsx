import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, PawPrint, Stethoscope } from "lucide-react";
import Logo from "@/components/Logo";
import { FOTO, PAINEL, TOPO } from "@/content/clinicaEntrada";
import "./entrada.css";

/**
 * Moldura das telas de entrada da clínica.
 * Topo preso com a volta para o tutor, foto (faixa no celular, painel alto no computador) e o miolo.
 * `faixa`: "alta" (entrar), "baixa" (passos do cadastro) ou "sem" (sala de espera, só no celular).
 */
const Moldura = ({ faixa = "alta", children }) => {
  const { pathname } = useLocation();
  const classeDaFaixa = faixa === "baixa" ? " ec-baixa" : faixa === "sem" ? " ec-sem" : "";

  return (
    <div className="ec-pagina superficie-clara">
      <div className="ec-coluna">
        <header className="ec-topo">
          <div className="ec-topo-logo"><Logo /></div>
          <Link to="/" className="ec-voltar">
            <ArrowLeft aria-hidden="true" />
            {TOPO.voltarAoSite}
          </Link>
          <nav className="ec-chave" aria-label={TOPO.rotuloDaChave}>
            <Link to="/login" title={TOPO.tutorAjuda} aria-describedby="ec-tutor-ajuda">
              <PawPrint aria-hidden="true" />
              {TOPO.tutor}
            </Link>
            <Link to={pathname} aria-current="page">
              <Stethoscope aria-hidden="true" />
              {TOPO.clinica}
            </Link>
            <span id="ec-tutor-ajuda" className="sr-only">{TOPO.tutorAjuda}</span>
          </nav>
        </header>
        <main className="ec-miolo">
          <div className="ec-cartao">{children}</div>
        </main>
      </div>

      <section className={`ec-foto${classeDaFaixa}`}>
        <div className="ec-chip ec-so-pc"><Logo /></div>
        <div className="ec-foto-img">
          <picture>
            <source media="(min-width: 1024px)" srcSet={FOTO.computador} />
            <img src={FOTO.celular} alt={FOTO.alt} decoding="async" />
          </picture>
          <svg className="ec-fio ec-so-pc" viewBox="0 0 700 74" preserveAspectRatio="none" fill="none" aria-hidden="true" focusable="false">
            <path
              vectorEffect="non-scaling-stroke"
              d="M-10 52C90 66 180 60 250 50L276 50L290 24L308 66L324 38L334 50H372C470 50 590 40 710 12"
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <div className="ec-foto-txt">
          <p className="ec-foto-titulo font-display">{PAINEL.titulo}</p>
          <svg className="ec-risco" viewBox="0 0 104 20" fill="none" aria-hidden="true" focusable="false">
            <path d="M2 12H34L40 3L49 18L56 8L60 12H102" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <p className="ec-foto-frase ec-so-pc">{PAINEL.frase}</p>
        </div>
      </section>
    </div>
  );
};

export default Moldura;
