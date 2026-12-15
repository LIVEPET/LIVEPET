import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { Mic, Monitor, Moon, Square, Sun, Volume2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  COMANDOS,
  falar,
  interpretar,
  ouvirUmComando,
  pararLeitura,
  podeLer,
  podeOuvirComandos,
  textoDaTela,
} from "@/lib/voz";
import { ABRIR_ACESSIBILIDADE, abrirAcessibilidade } from "./eventos";

const TEMAS = [
  { valor: "light", nome: "Claro", Icone: Sun },
  { valor: "dark", nome: "Escuro", Icone: Moon },
  { valor: "system", nome: "Do aparelho", Icone: Monitor },
];

const TITULOS = [
  [/^\/login/, "Entrar"],
  [/^\/pets\/novo/, "Adicionar pet"],
  [/^\/pets\/[^/]+\/editar/, "Editar pet"],
  [/^\/pets/, "Meus pets"],
  [/^\/tasks\/nova/, "Nova tarefa"],
  [/^\/tasks/, "Tarefas"],
  [/^\/saude/, "Saúde"],
  [/^\/pedigree/, "Pedigree"],
  [/^\/cartao/, "Cartão do pet"],
  [/^\/parcerias/, "Parcerias"],
  [/^\/matchpet/, "MatchPet"],
  [/^\/perfil\/editar/, "Editar perfil"],
  [/^\/perfil/, "Meu perfil"],
];
const TITULO_PADRAO = "Live Pet — Sistema de gestão para pets";

const AJUDA = `Comandos: ${COMANDOS.map((c) => c.diga).join(", ")}.`;

const irParaConteudo = (evento) => {
  evento.preventDefault();
  const alvo = document.querySelector("main");
  if (!alvo) return;
  if (!alvo.hasAttribute("tabindex")) alvo.setAttribute("tabindex", "-1");
  alvo.focus();
  alvo.scrollIntoView();
};

const CLASSE_ATALHO =
  "sr-only rounded-full bg-primary text-sm font-bold text-primary-foreground shadow-glow focus:not-sr-only focus:fixed focus:top-3 focus:z-[100] focus:px-5 focus:py-3";

const Acessibilidade = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const [aberto, setAberto] = useState(false);
  const [lendo, setLendo] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [aviso, setAviso] = useState("");
  const ouvinte = useRef(null);
  const primeiraTela = useRef(true);
  const naClinica = pathname.startsWith("/clinica");

  const parar = useCallback(() => {
    pararLeitura();
    ouvinte.current?.abort?.();
    setLendo(false);
    setOuvindo(false);
  }, []);

  const lerTela = useCallback(() => {
    setAberto(false);
    // Espera a janela fechar para ler a tela, e não a própria janela.
    window.setTimeout(() => {
      const texto = textoDaTela();
      setLendo(falar(texto || "Não há texto nesta tela.", { aoTerminar: () => setLendo(false) }));
    }, 250);
  }, []);

  const responder = useCallback((texto) => {
    setAviso(texto);
    falar(texto);
  }, []);

  const executar = useCallback(
    (frase) => {
      const comando = interpretar(frase);
      if (!comando) {
        responder(`Não entendi "${frase}". Diga ajuda para ouvir os comandos.`);
        return;
      }
      if (comando.acao === "parar") parar();
      else if (comando.acao === "ler") lerTela();
      else if (comando.acao === "ajuda") responder(AJUDA);
      else if (comando.acao === "tema") {
        setTheme(comando.valor);
        responder(comando.valor === "dark" ? "Tema escuro ativado." : "Tema claro ativado.");
      } else {
        setAberto(false);
        if (comando.acao === "rolar") {
          window.scrollBy({ top: comando.valor * window.innerHeight * 0.8, behavior: "smooth" });
        } else if (comando.acao === "voltar") {
          navigate(-1);
          responder("Voltando.");
        } else {
          navigate(comando.valor);
          responder(`Abrindo ${comando.nome}.`);
        }
      }
    },
    [lerTela, navigate, parar, responder, setTheme],
  );

  const ouvir = useCallback(() => {
    if (!podeOuvirComandos()) {
      setAberto(true);
      responder("Este navegador não entende comandos de voz. A leitura da tela continua disponível.");
      return;
    }
    parar();
    setAviso("Ouvindo. Diga um comando.");
    setOuvindo(true);
    try {
      ouvinte.current = ouvirUmComando({
        aoEntender: executar,
        aoErro: (erro) => {
          if (erro === "aborted") return;
          responder(
            erro === "not-allowed" || erro === "service-not-allowed"
              ? "O microfone não foi liberado. Permita o microfone no navegador para usar os comandos."
              : "Não consegui ouvir. Tente de novo.",
          );
        },
        aoTerminar: () => setOuvindo(false),
      });
    } catch {
      setOuvindo(false);
    }
  }, [executar, parar, responder]);

  useEffect(() => {
    const abrir = () => setAberto(true);
    window.addEventListener(ABRIR_ACESSIBILIDADE, abrir);
    return () => window.removeEventListener(ABRIR_ACESSIBILIDADE, abrir);
  }, []);

  useEffect(() => {
    if (naClinica) return undefined;
    const tecla = (e) => {
      if (e.key === "Escape") return parar();
      if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return undefined;
      const acao = { KeyA: () => setAberto(true), KeyL: lerTela, KeyV: ouvir }[e.code];
      if (!acao) return undefined;
      e.preventDefault();
      return acao();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [naClinica, lerTela, ouvir, parar]);

  // Cada tela ganha um título próprio, que o leitor de tela anuncia.
  useEffect(() => {
    if (naClinica) return;
    const nome = TITULOS.find(([re]) => re.test(pathname))?.[1];
    document.title = nome ? `${nome} | Live Pet` : TITULO_PADRAO;
    if (primeiraTela.current) {
      primeiraTela.current = false;
      return;
    }
    pararLeitura();
    setLendo(false);
    setAviso(`Tela: ${nome || "Início"}.`);
  }, [pathname, naClinica]);

  useEffect(() => () => pararLeitura(), []);

  if (naClinica) return null;

  return (
    <>
      {/* Só aparecem para quem navega pelo teclado ou leitor de tela. */}
      <a href="#conteudo" onClick={irParaConteudo} className={`${CLASSE_ATALHO} focus:left-3`}>
        Pular para o conteúdo
      </a>
      <button type="button" onClick={abrirAcessibilidade} className={`${CLASSE_ATALHO} focus:right-3`}>
        Abrir acessibilidade e voz
      </button>

      <div role="status" aria-live="polite" className="sr-only">
        {aviso}
      </div>

      {(lendo || ouvindo) && (
        <button
          type="button"
          onClick={parar}
          className="fixed bottom-24 left-4 z-[60] inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-5 font-bold text-primary-foreground shadow-glow lg:bottom-6"
        >
          <Square aria-hidden="true" className="h-4 w-4 fill-current" />
          {ouvindo ? "Ouvindo… cancelar" : "Parar leitura"}
        </button>
      )}

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent
          data-acessibilidade=""
          className="max-h-[92vh] w-[calc(100%-1.5rem)] max-w-md gap-5 overflow-y-auto rounded-2xl p-5 sm:p-6"
        >
          <DialogHeader>
            <DialogTitle>Acessibilidade</DialogTitle>
            <DialogDescription>Aparência e uso por voz.</DialogDescription>
          </DialogHeader>

          <fieldset>
            <legend className="mb-2 text-sm font-bold">Tema</legend>
            <div className="grid grid-cols-3 gap-2">
              {TEMAS.map(({ valor, nome, Icone }) => (
                <label
                  key={valor}
                  className="flex min-h-[72px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-input p-2 text-center text-xs font-semibold has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:text-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
                >
                  <input
                    type="radio"
                    name="tema"
                    value={valor}
                    checked={theme === valor}
                    onChange={() => setTheme(valor)}
                    className="sr-only"
                  />
                  <Icone aria-hidden="true" className="h-5 w-5" />
                  {nome}
                </label>
              ))}
            </div>
          </fieldset>

          <section aria-labelledby="voz-titulo" className="space-y-2">
            <h3 id="voz-titulo" className="text-sm font-bold">Voz</h3>
            <button
              type="button"
              onClick={lerTela}
              disabled={!podeLer()}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border-2 border-input px-4 text-left text-sm font-semibold hover:border-primary disabled:opacity-60"
            >
              <Volume2 aria-hidden="true" className="h-5 w-5 text-primary" />
              <span className="flex-1">Ouvir esta tela</span>
              <kbd className="text-xs font-normal text-muted-foreground">Alt+Shift+L</kbd>
            </button>
            <button
              type="button"
              onClick={ouvir}
              disabled={!podeOuvirComandos()}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl bg-primary px-4 text-left text-sm font-semibold text-primary-foreground disabled:bg-muted disabled:text-muted-foreground"
            >
              <Mic aria-hidden="true" className="h-5 w-5" />
              <span className="flex-1">{ouvindo ? "Ouvindo…" : "Falar um comando"}</span>
              <kbd className="text-xs font-normal">Alt+Shift+V</kbd>
            </button>
            {aviso && <p aria-hidden="true" className="text-sm font-medium">{aviso}</p>}
            {!podeOuvirComandos() && (
              <p className="text-xs text-muted-foreground">
                Este navegador não entende comandos de voz. A leitura da tela continua funcionando.
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Diga: {COMANDOS.map((c) => c.diga).join(", ")}.
            </p>
            <p className="text-xs text-muted-foreground">
              O microfone só liga quando você pede. Para entender a fala, alguns navegadores
              enviam o áudio a um serviço on-line do próprio navegador. O LivePet não grava o áudio.
            </p>
          </section>

          <p className="text-xs text-muted-foreground">
            Quem usa leitor de tela (NVDA, TalkBack ou VoiceOver) pode continuar com ele. Alt+Shift+A
            abre esta janela e Esc para a leitura.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default Acessibilidade;
