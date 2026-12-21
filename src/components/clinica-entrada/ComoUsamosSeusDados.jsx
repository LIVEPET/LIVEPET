import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { COMO_USAMOS } from "@/content/clinicaEntrada";

// Resumo de como os dados do cadastro são usados. Abre na própria tela, sem sair do cadastro.
// Sem linhas (falta quem responde pelos dados ou o contato), não mostra nada.
const ComoUsamosSeusDados = ({ linhas = COMO_USAMOS.linhas() }) => {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  if (!linhas?.length) return null;

  return (
    <div className="ec-como">
      <button
        type="button"
        className="ec-como-botao"
        aria-expanded={aberto}
        aria-controls={aberto ? id : undefined}
        onClick={() => setAberto((valor) => !valor)}
      >
        <span>{COMO_USAMOS.titulo}</span>
        <ChevronDown aria-hidden="true" />
      </button>
      {aberto ? (
        <dl id={id} className="ec-como-lista">
          {linhas.map(({ rotulo, texto }) => (
            <div key={rotulo}>
              <dt>{rotulo}:</dt>{" "}
              <dd>{texto}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
};

export default ComoUsamosSeusDados;
