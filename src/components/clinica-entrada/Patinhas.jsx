import { PawPrint } from "lucide-react";

/** Trilha dos passos: uma patinha para cada passo, que se preenche conforme a pessoa avança. */
const Patinhas = ({ passos, atual, rotulo }) => (
  <ol className={`ec-trilha${passos.length === 2 ? " ec-de-dois" : ""}`} aria-label={rotulo}>
    {passos.map((nome, indice) => {
      const situacao = indice === atual ? "ec-agora" : indice < atual ? "ec-feito" : "";
      return (
        <li key={nome} className={situacao} aria-current={indice === atual ? "step" : undefined}>
          <i aria-hidden="true"><PawPrint fill="currentColor" strokeWidth={0} /></i>
          {nome}
        </li>
      );
    })}
  </ol>
);

export default Patinhas;
