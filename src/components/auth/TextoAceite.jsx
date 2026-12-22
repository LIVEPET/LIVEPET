import { Link } from "react-router-dom";

const LINK =
  "font-medium text-primary underline-offset-2 hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Frase do aceite, com os links dos Termos e da Política.
 * Os links abrem em outra aba: o que já foi digitado na tela continua lá.
 * `avisoId` é o id do texto escondido "Abre em nova aba" de quem usa a frase.
 */
const TextoAceite = ({ avisoId }) => (
  <span>
    Aceito os{" "}
    <Link to="/termos" target="_blank" rel="noopener noreferrer" className={LINK} aria-describedby={avisoId}>
      Termos
    </Link>{" "}
    e a{" "}
    <Link to="/privacidade" target="_blank" rel="noopener noreferrer" className={LINK} aria-describedby={avisoId}>
      Política de Privacidade
    </Link>
    .
  </span>
);

export default TextoAceite;
