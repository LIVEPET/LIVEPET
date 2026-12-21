// Peças dos formulários da entrada da clínica.
// Cada campo liga o rótulo, a ajuda e o erro, para o leitor de tela ler tudo junto.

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
