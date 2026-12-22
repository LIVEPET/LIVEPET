import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { formatPhone } from "@/lib/phone";
import {
  DIGITOS_DO_CRMV, errosDoPasso, formatarCnpj, PASSO_DO_CAMPO, TAMANHO_MAXIMO_DA_SENHA, UFS,
} from "@/lib/clinicaCadastro";
import { AVISO_DE_DADOS, CADASTRO, CAMPOS, ENDERECO_DA_POLITICA, ERROS, PASSOS } from "@/content/clinicaEntrada";
import { CampoDeSenha, CampoDeTexto, Erro, Estados, Grupo, RegrasDaSenha } from "./Campo";
import ComoUsamosSeusDados from "./ComoUsamosSeusDados";
import Patinhas from "./Patinhas";

const CAIXA_DO_CAMPO = {
  nome: "ec-nome", cnpj: "ec-cnpj", cidade: "ec-cidade", uf: "ec-uf", telefone: "ec-telefone",
  responsavel: "ec-responsavel", crmvUf: "ec-crmv-uf", crmvNumero: "ec-crmv-numero",
  email: "ec-email", senha: "ec-senha",
};
const ORDEM_DOS_CAMPOS = Object.keys(CAIXA_DO_CAMPO);

/**
 * Formulário da clínica em passos curtos. Serve ao cadastro (passos 1, 2 e 3)
 * e à correção de um cadastro recusado (passos 1 e 2).
 * Guarda só em que passo está e os erros; os dados ficam com quem usa.
 */
const FormularioDaClinica = ({
  dados,
  aoMudar,
  passos = [1, 2, 3],
  aoEnviar,
  enviando = false,
  erroGeral = "",
  demora = false,
  errosDoServidor = null,
  aoSairDoInicio,
  tituloDoInicio = CADASTRO.titulo,
  apoioDoInicio = "",
  botaoFinal,
  avisaPorEmail = false,
  focarAoAbrir = false,
  antesDosCampos = null,
}) => {
  const [indice, setIndice] = useState(0);
  const [erros, setErros] = useState({});
  const [focar, setFocar] = useState(focarAoAbrir ? { titulo: true } : null);
  // O aviso de um envio que falhou some quando a pessoa muda algo ou troca de passo.
  const [erroGeralVisto, setErroGeralVisto] = useState(false);
  const tituloRef = useRef(null);
  const passo = passos[indice];
  const ultimo = indice === passos.length - 1;

  // Depois de trocar de passo ou de achar um erro, leva o foco para o lugar certo.
  useEffect(() => {
    if (!focar) return;
    const alvo = focar.titulo ? tituloRef.current : document.getElementById(CAIXA_DO_CAMPO[focar.campo]);
    alvo?.focus();
    setFocar(null);
  }, [focar]);

  // Campos que o servidor recusou: mostra o texto no campo e volta ao passo dele.
  useEffect(() => {
    if (!errosDoServidor) return;
    const recusados = ORDEM_DOS_CAMPOS.filter((campo) => errosDoServidor[campo] && passos.includes(PASSO_DO_CAMPO[campo]));
    if (recusados.length === 0) return;
    setErros(Object.fromEntries(recusados.map((campo) => [campo, errosDoServidor[campo]])));
    setIndice(passos.indexOf(PASSO_DO_CAMPO[recusados[0]]));
    setFocar({ campo: recusados[0] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errosDoServidor]);

  const mudar = (campo, valor) => {
    aoMudar({ [campo]: valor });
    setErroGeralVisto(true);
    if (erros[campo]) setErros((antes) => ({ ...antes, [campo]: undefined }));
  };

  const irPara = (novoIndice) => {
    setErros({});
    setErroGeralVisto(true);
    setIndice(novoIndice);
    setFocar({ titulo: true });
  };

  const voltar = () => (indice === 0 ? aoSairDoInicio?.() : irPara(indice - 1));

  const continuar = (evento) => {
    evento.preventDefault();
    if (enviando) return;
    const faltas = errosDoPasso(passo, dados);
    const comFalta = ORDEM_DOS_CAMPOS.filter((campo) => faltas[campo]);
    if (comFalta.length > 0) {
      setErros(Object.fromEntries(comFalta.map((campo) => [campo, ERROS[faltas[campo]]])));
      setFocar({ campo: comFalta[0] });
      return;
    }
    if (ultimo) {
      setErroGeralVisto(false);
      aoEnviar();
    } else irPara(indice + 1);
  };

  const nomesDosPassos = passos.map((numero) => PASSOS[numero - 1]);
  const titulo = passo === 1 ? tituloDoInicio : PASSOS[passo - 1];

  return (
    <>
      <Patinhas passos={nomesDosPassos} atual={indice} rotulo={CADASTRO.passoDe(indice + 1, nomesDosPassos)} />
      <div key={passo} className="ec-passo">
        <h1 ref={tituloRef} tabIndex={-1} className="ec-titulo font-display">{titulo}</h1>
        {passo === 1 && apoioDoInicio ? <p className="ec-apoio">{apoioDoInicio}</p> : null}
        {antesDosCampos}

        <form className="ec-form" onSubmit={continuar} noValidate>
          {passo === 1 && (
            <>
              <CampoDeTexto
                id="ec-nome"
                rotulo={CAMPOS.nome.rotulo}
                ajuda={CAMPOS.nome.ajuda}
                erro={erros.nome}
                type="text"
                autoComplete="organization"
                placeholder={CAMPOS.nome.exemplo}
                maxLength={120}
                value={dados.nome}
                onChange={(e) => mudar("nome", e.target.value)}
              />

              <Grupo id="ec-atende" rotulo={CAMPOS.atende.rotulo} ajuda={CAMPOS.atende.ajuda}>
                <div className="ec-esc">
                  <label>
                    <input
                      type="radio"
                      name="ec-atende"
                      checked={!dados.semCnpj}
                      onChange={() => mudar("semCnpj", false)}
                    />
                    {CAMPOS.atende.comCnpj}
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="ec-atende"
                      checked={dados.semCnpj}
                      onChange={() => {
                        aoMudar({ semCnpj: true });
                        setErroGeralVisto(true);
                        setErros((antes) => ({ ...antes, cnpj: undefined }));
                      }}
                    />
                    {CAMPOS.atende.semCnpj}
                  </label>
                </div>
              </Grupo>

              {!dados.semCnpj && (
                <CampoDeTexto
                  id="ec-cnpj"
                  rotulo={CAMPOS.cnpj.rotulo}
                  ajuda={CAMPOS.cnpj.ajuda}
                  erro={erros.cnpj}
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={CAMPOS.cnpj.exemplo}
                  maxLength={18}
                  value={dados.cnpj}
                  onChange={(e) => mudar("cnpj", formatarCnpj(e.target.value))}
                />
              )}

              <Grupo
                id="ec-onde"
                rotulo={CAMPOS.cidade.rotulo}
                ajuda={CAMPOS.cidade.ajuda}
                erros={<><Erro id="ec-cidade-erro">{erros.cidade}</Erro>{!erros.cidade && <Erro id="ec-uf-erro">{erros.uf}</Erro>}</>}
              >
                <div className="ec-dois">
                  <input
                    id="ec-cidade"
                    type="text"
                    aria-label={CAMPOS.cidade.cidadeParaLeitor}
                    aria-invalid={erros.cidade ? "true" : undefined}
                    aria-describedby={erros.cidade ? "ec-cidade-erro" : "ec-onde-ajuda"}
                    autoComplete="address-level2"
                    placeholder={CAMPOS.cidade.exemplo}
                    maxLength={80}
                    value={dados.cidade}
                    onChange={(e) => mudar("cidade", e.target.value)}
                  />
                  <Estados
                    id="ec-uf"
                    opcoes={UFS}
                    vazio={CAMPOS.cidade.ufVazio}
                    erro={erros.uf}
                    descritoPor={erros.uf ? "ec-uf-erro" : undefined}
                    aria-label={CAMPOS.cidade.ufParaLeitor}
                    autoComplete="address-level1"
                    value={dados.uf}
                    onChange={(e) => mudar("uf", e.target.value)}
                  />
                </div>
              </Grupo>

              <CampoDeTexto
                id="ec-telefone"
                rotulo={CAMPOS.telefone.rotulo}
                ajuda={CAMPOS.telefone.ajuda}
                erro={erros.telefone}
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder={CAMPOS.telefone.exemplo}
                value={dados.telefone}
                onChange={(e) => mudar("telefone", formatPhone(e.target.value))}
              />
            </>
          )}

          {passo === 2 && (
            <>
              <CampoDeTexto
                id="ec-responsavel"
                rotulo={CAMPOS.responsavel.rotulo}
                ajuda={CAMPOS.responsavel.ajuda()}
                erro={erros.responsavel}
                type="text"
                autoComplete="name"
                placeholder={CAMPOS.responsavel.exemplo}
                maxLength={120}
                value={dados.responsavel}
                onChange={(e) => mudar("responsavel", e.target.value)}
              />

              <Grupo
                id="ec-crmv"
                rotulo={CAMPOS.crmv.rotulo}
                ajuda={CAMPOS.crmv.ajuda()}
                erros={<><Erro id="ec-crmv-uf-erro">{erros.crmvUf}</Erro><Erro id="ec-crmv-numero-erro">{erros.crmvNumero}</Erro></>}
              >
                <div className="ec-uf">
                  <Estados
                    id="ec-crmv-uf"
                    opcoes={UFS}
                    vazio={CAMPOS.crmv.ufVazio}
                    erro={erros.crmvUf}
                    descritoPor={erros.crmvUf ? "ec-crmv-uf-erro" : undefined}
                    aria-label={CAMPOS.crmv.ufParaLeitor}
                    value={dados.crmvUf}
                    onChange={(e) => mudar("crmvUf", e.target.value)}
                  />
                  <input
                    id="ec-crmv-numero"
                    type="text"
                    inputMode="numeric"
                    aria-label={CAMPOS.crmv.numeroParaLeitor}
                    aria-invalid={erros.crmvNumero ? "true" : undefined}
                    aria-describedby={erros.crmvNumero ? "ec-crmv-numero-erro" : "ec-crmv-ajuda"}
                    autoComplete="off"
                    placeholder={CAMPOS.crmv.exemplo}
                    maxLength={DIGITOS_DO_CRMV}
                    value={dados.crmvNumero}
                    onChange={(e) => mudar("crmvNumero", e.target.value.replace(/\D/g, "").slice(0, DIGITOS_DO_CRMV))}
                  />
                </div>
              </Grupo>
            </>
          )}

          {passo === 3 && (
            <>
              <CampoDeTexto
                id="ec-email"
                rotulo={CAMPOS.email.rotulo}
                ajuda={CAMPOS.email.ajuda(avisaPorEmail)}
                erro={erros.email}
                type="email"
                inputMode="email"
                autoCapitalize="none"
                autoComplete="email"
                placeholder={CAMPOS.email.exemplo}
                maxLength={254}
                value={dados.email}
                onChange={(e) => mudar("email", e.target.value)}
              />
              <CampoDeSenha
                id="ec-senha"
                rotulo={CAMPOS.senha.rotulo}
                erro={erros.senha}
                descritoPor="ec-senha-regras"
                autoComplete="new-password"
                placeholder={CAMPOS.senha.exemplo}
                maxLength={TAMANHO_MAXIMO_DA_SENHA}
                value={dados.senha}
                onChange={(e) => mudar("senha", e.target.value)}
              >
                <RegrasDaSenha id="ec-senha-regras" senha={dados.senha} />
              </CampoDeSenha>
            </>
          )}

          {ultimo && (
            <div className="ec-aviso">
              <p>
                {AVISO_DE_DADOS.texto()}
                {ENDERECO_DA_POLITICA ? <>{" "}<Link to={ENDERECO_DA_POLITICA}>{AVISO_DE_DADOS.politica}</Link></> : null}
              </p>
              <ComoUsamosSeusDados />
            </div>
          )}

          {erroGeral && !erroGeralVisto ? <p role="alert" className="ec-alerta">{erroGeral}</p> : null}
          <p role="status" className={demora && enviando ? "ec-nota" : "sr-only"}>{demora && enviando ? ERROS.demora : ""}</p>

          <div className="ec-acoes">
            <button type="button" className="ec-btn ec-sec" onClick={voltar} disabled={enviando}>{CADASTRO.voltar}</button>
            <button type="submit" className="ec-btn" disabled={enviando}>
              {enviando ? <Loader2 className="ec-gira" aria-hidden="true" /> : null}
              {ultimo ? (enviando ? CADASTRO.enviando : botaoFinal) : CADASTRO.continuar}
            </button>
          </div>
        </form>
      </div>
    </>
  );
};

export default FormularioDaClinica;
