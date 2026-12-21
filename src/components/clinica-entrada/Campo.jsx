// Peças dos formulários da entrada da clínica.
// Cada campo liga o rótulo, a ajuda e o erro, para o leitor de tela ler tudo junto.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowBigUpDash, Check, Eye, EyeOff } from "lucide-react";
import { regrasDaSenha } from "@/lib/clinicaCadastro";
import { SENHA } from "@/content/clinicaEntrada";

const juntar = (...ids) => ids.filter(Boolean).join(" ") || undefined;

export const Ajuda = ({ id, children }) => (children ? <small id={id} className="ec-ajuda">{children}</small> : null);

export const Erro = ({ id, children }) => (children ? <span id={id} className="ec-erro">{children}</span> : null);

/** Campo de texto simples: rótulo, caixa, ajuda e erro. */
export const CampoDeTexto = ({ id, rotulo, ajuda, erro, ...caixa }) => (
  <div className="ec-campo">
    <label className="ec-rotulo" htmlFor={id}>{rotulo}</label>
    <input
      id={id}
      aria-invalid={erro ? "true" : undefined}
      aria-describedby={juntar(ajuda && `${id}-ajuda`, erro && `${id}-erro`)}
      {...caixa}
    />
    <Ajuda id={`${id}-ajuda`}>{ajuda}</Ajuda>
    <Erro id={`${id}-erro`}>{erro}</Erro>
  </div>
);

/**
 * Campo de senha com o botão de mostrar ou esconder.
 * Começa escondida e volta a ficar escondida quando o formulário é enviado.
 * O botão fica ao lado da caixa de digitar, não por cima: não cobre o texto
 * nem o ícone do gerenciador de senhas.
 */
export const CampoDeSenha = ({ id, rotulo, erro, avisaCapsLock = false, descritoPor, children, ...caixa }) => {
  const caixaRef = useRef(null);
  const cursor = useRef(null);
  const [visivel, setVisivel] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [dito, setDito] = useState("");

  useEffect(() => {
    const formulario = caixaRef.current?.form;
    if (!formulario) return undefined;
    const esconder = () => { setVisivel(false); setDito(""); };
    formulario.addEventListener("submit", esconder);
    return () => formulario.removeEventListener("submit", esconder);
  }, []);

  // Trocar o tipo da caixa pode tirar o cursor do lugar: ele volta para onde estava.
  useLayoutEffect(() => {
    const caixaAtual = caixaRef.current;
    if (!cursor.current || !caixaAtual) return;
    try {
      caixaAtual.setSelectionRange(...cursor.current);
    } catch {
      /* navegador sem seleção neste tipo de caixa */
    }
    cursor.current = null;
  }, [visivel]);

  const alternar = () => {
    const caixaAtual = caixaRef.current;
    cursor.current = caixaAtual && document.activeElement === caixaAtual
      ? [caixaAtual.selectionStart, caixaAtual.selectionEnd, caixaAtual.selectionDirection || "none"]
      : null;
    setDito(visivel ? SENHA.ficouEscondida : SENHA.ficouVisivel);
    setVisivel(!visivel);
  };

  const verCapsLock = avisaCapsLock
    ? (evento) => setCapsLock(Boolean(evento.getModifierState?.("CapsLock")))
    : undefined;

  return (
    <div className="ec-campo">
      <label className="ec-rotulo" htmlFor={id}>{rotulo}</label>
      <div className="ec-senha">
        <input
          ref={caixaRef}
          id={id}
          aria-invalid={erro ? "true" : undefined}
          aria-describedby={juntar(descritoPor, erro && `${id}-erro`)}
          {...caixa}
          type={visivel ? "text" : "password"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          onKeyDown={verCapsLock}
          onKeyUp={verCapsLock}
          onClick={verCapsLock}
          onBlur={avisaCapsLock ? () => setCapsLock(false) : undefined}
        />
        <button
          type="button"
          className="ec-olho"
          aria-label={visivel ? SENHA.esconder : SENHA.mostrar}
          aria-controls={id}
          // Com o ponteiro ou o dedo, o foco continua na caixa de digitar.
          onMouseDown={(evento) => evento.preventDefault()}
          onClick={alternar}
        >
          {visivel ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      </div>
      <p aria-live="polite" className="sr-only">{dito}</p>
      {avisaCapsLock ? (
        <p aria-live="polite" className={capsLock ? "ec-caps" : "sr-only"}>
          {capsLock ? <><ArrowBigUpDash aria-hidden="true" />{SENHA.capsLock}</> : ""}
        </p>
      ) : null}
      {children}
      <Erro id={`${id}-erro`}>{erro}</Erro>
    </div>
  );
};

/** Regras da senha, marcadas uma a uma enquanto a pessoa digita. */
export const RegrasDaSenha = ({ id, senha }) => {
  const regras = regrasDaSenha(senha);
  const feitas = SENHA.regras.filter(({ chave }) => regras[chave]).length;
  return (
    <div className="ec-regras">
      <div id={id}>
        <p>{SENHA.regrasTitulo}</p>
        <ul>
          {SENHA.regras.map(({ chave, texto }) => (
            <li key={chave} data-ok={regras[chave] ? "true" : "false"}>
              <i aria-hidden="true"><Check /></i>
              <span>{texto}</span>
              <span className="sr-only">{" "}{regras[chave] ? SENHA.cumprida : SENHA.falta}</span>
            </li>
          ))}
        </ul>
      </div>
      <p aria-live="polite" className="sr-only">{senha ? SENHA.contagem(feitas, SENHA.regras.length) : ""}</p>
    </div>
  );
};

/** Grupo de caixas sob um mesmo rótulo (cidade e estado, CRMV, escolha do CNPJ). */
export const Grupo = ({ id, rotulo, ajuda, erros = null, children }) => (
  <fieldset className="ec-campo" aria-describedby={ajuda ? `${id}-ajuda` : undefined}>
    <legend className="ec-rotulo">{rotulo}</legend>
    {children}
    <Ajuda id={`${id}-ajuda`}>{ajuda}</Ajuda>
    {erros}
  </fieldset>
);

/** Lista de estados. */
export const Estados = ({ id, opcoes, vazio, erro, descritoPor, ...caixa }) => (
  <select id={id} aria-invalid={erro ? "true" : undefined} aria-describedby={descritoPor} {...caixa}>
    <option value="">{vazio}</option>
    {opcoes.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
  </select>
);
