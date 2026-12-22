import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Loader2, LockKeyhole, LockKeyholeOpen, LogIn, QrCode, Stethoscope, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { authService } from "@/services/api";
import { esquecerGoogle, googleClientId } from "@/lib/googleLogin";
import { PALAVRA, TEXTOS_EXCLUSAO as T, trechos } from "./excluirContaTextos";

// Vermelho escuro: o texto branco por cima fica legível no tema claro e no escuro.
const VERMELHO = "bg-[hsl(0_68%_40%)] text-white";
const TEXTO_VERMELHO = "text-[hsl(0_68%_40%)] dark:text-destructive";

const BOTAO =
  "flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-5 text-base font-bold transition-[background-color,border-color,color,transform,opacity] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card motion-safe:active:scale-[0.98] disabled:cursor-not-allowed";
const BOTAO_CONTORNO = cn(
  "border border-destructive/60 bg-card [@media(hover:hover)]:hover:bg-destructive/10",
  TEXTO_VERMELHO,
);
const BOTAO_NEUTRO = "text-foreground hover:bg-muted";

// Mostra em negrito os trechos marcados com ** ** no texto.
const Texto = ({ children, className }) => (
  <p className={className}>
    {trechos(children).map((parte, i) =>
      parte.forte ? (
        <strong key={i} className="font-bold text-foreground">
          {parte.texto}
        </strong>
      ) : (
        parte.texto
      ),
    )}
  </p>
);

// Quantas letras do começo já conferem com a palavra.
const letrasCertas = (valor) => {
  let n = 0;
  while (n < PALAVRA.length && valor[n] === PALAVRA[n]) n += 1;
  return n;
};

/**
 * "Excluir conta" do tutor: fica sozinho no fim do perfil, em tom de perigo.
 * Passo 1: digitar EXCLUIR. Passo 2: conferir e confirmar. Passo 3: aviso final.
 * Só o último botão do passo 3 chama o servidor. Depois, a sessão e os dados do
 * navegador são apagados e `onDeleted` leva à despedida.
 * O servidor só exclui a conta de quem entrou há até 10 minutos. Quem entrou antes disso vê,
 * no lugar do passo 1, o pedido para entrar de novo (`onEntrarDeNovo`); ao voltar,
 * `abrirAoChegar` abre a janela direto no passo 1.
 */
const DeleteAccount = ({ nome, onDeleted, onSessionEnded, onEntrarDeNovo, abrirAoChegar = false }) => {
  const [aberto, setAberto] = useState(false);
  const [passo, setPasso] = useState(1);
  const [valor, setValor] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const titulo = useRef(null);
  const secao = useRef(null);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  // Quem acabou de entrar de novo para excluir a conta cai direto no passo 1, sem nova conferência.
  useEffect(() => {
    if (!abrirAoChegar) return;
    setPasso(1);
    setValor("");
    setErro("");
    setAberto(true);
    secao.current?.scrollIntoView?.({ block: "center" });
  }, [abrirAoChegar]);

  // A cada passo o foco vai para o título: o leitor de tela anuncia a mudança
  // e a tecla Enter não aciona nenhum botão sem a pessoa escolher.
  useEffect(() => {
    if (aberto) titulo.current?.focus();
  }, [aberto, passo]);

  const digitado = valor.trim();
  const palavraCerta = digitado === PALAVRA;
  const certas = palavraCerta ? PALAVRA.length : letrasCertas(digitado);
  const desviou = digitado !== "" && !PALAVRA.startsWith(digitado);
  const comGoogle = googleClientId() !== "";

  const abrir = () => {
    // Passo 0 não é um dos 3 passos: é só o pedido para entrar de novo.
    setPasso(authService.loginRecente() ? 1 : 0);
    setValor("");
    setErro("");
    setAberto(true);
  };

  const fechar = () => {
    if (enviando) return;
    setAberto(false);
  };

  const entrarDeNovo = () => {
    setAberto(false);
    onEntrarDeNovo?.();
  };

  const continuar = (e) => {
    e.preventDefault();
    if (palavraCerta) setPasso(2);
  };

  const excluir = async () => {
    if (enviando || passo !== 3 || !palavraCerta) return;
    setErro("");
    setEnviando(true);
    try {
      await authService.deleteAccount();
      esquecerGoogle();
      onDeleted?.();
    } catch (err) {
      if (!vivo.current) return;
      if (err?.status === 401) {
        setAberto(false);
        // O prazo de 10 minutos venceu no meio dos passos: o servidor pede para entrar de novo.
        if (err.codigo === "login_recente_obrigatorio") {
          onSessionEnded?.(err.message || T.entrarDeNovo.texto, { voltar: true });
        } else {
          onSessionEnded?.(T.erroSessao);
        }
        return;
      }
      // Sem resposta do servidor não dá para saber o que houve: a tela não afirma nada além disso.
      setErro(err?.status && err.message ? err.message : T.erroRede);
    } finally {
      if (vivo.current) setEnviando(false);
    }
  };

  const tituloDoPasso = {
    0: T.entrarDeNovo.titulo,
    1: T.passo1.titulo,
    2: T.passo2.titulo,
    3: T.passo3.titulo,
  }[passo];
  const MarcaDagua = passo === 0 ? LockKeyhole : TriangleAlert;

  return (
    <section
      ref={secao}
      aria-labelledby="excluir-conta"
      className="rounded-3xl border border-dashed border-destructive/40 bg-destructive/[0.04] p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-destructive/10",
              TEXTO_VERMELHO,
            )}
          >
            <TriangleAlert className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id="excluir-conta" className="font-display text-lg font-extrabold text-foreground">
              {T.secao.titulo}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{T.secao.texto}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={abrir}
          aria-haspopup="dialog"
          className={cn(
            BOTAO,
            "border border-destructive/50 bg-card sm:w-auto sm:shrink-0",
            TEXTO_VERMELHO,
            "[@media(hover:hover)]:hover:border-transparent [@media(hover:hover)]:hover:bg-[hsl(0_68%_40%)] [@media(hover:hover)]:hover:text-white dark:[@media(hover:hover)]:hover:text-white",
          )}
        >
          {T.secao.titulo}
        </button>
      </div>

      <Dialog.Root open={aberto} onOpenChange={(next) => !next && fechar()}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-foreground/60 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0 dark:bg-black/75" />
          <Dialog.Content
            aria-describedby={undefined}
            // Um toque fora não fecha nem confirma nada: só os botões da janela.
            onInteractOutside={(e) => e.preventDefault()}
            onEscapeKeyDown={(e) => enviando && e.preventDefault()}
            // O foco começa no título, não no campo: no celular o teclado não cobre o aviso.
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              titulo.current?.focus();
            }}
            className={cn(
              "fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-[28px] bg-card shadow-glow",
              "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-8",
              "sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100vw-2rem)] sm:max-w-[460px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[28px]",
            )}
          >
            <header
              className={cn(
                "relative shrink-0 overflow-hidden px-6 pt-5",
                // O pedido para entrar de novo não é o aviso de perigo: usa o verde do LivePet.
                passo === 0 ? "bg-primary pb-5 text-primary-foreground" : cn("pb-4", VERMELHO),
              )}
            >
              <MarcaDagua
                aria-hidden="true"
                className="absolute -right-4 -top-4 h-28 w-28 rotate-12 opacity-[0.12]"
              />
              <Dialog.Close
                aria-label="Fechar"
                disabled={enviando}
                className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-40"
              >
                <X className="h-5 w-5" />
              </Dialog.Close>
              <Dialog.Title
                ref={titulo}
                tabIndex={-1}
                className="pr-12 text-[22px] font-black leading-tight outline-none"
              >
                {tituloDoPasso}
              </Dialog.Title>
              {passo > 0 && (
                <div className="mt-3 flex gap-1.5" role="img" aria-label={`Passo ${passo} de 3`}>
                  {[1, 2, 3].map((n) => (
                    <span
                      key={n}
                      className={cn(
                        "h-1.5 flex-1 rounded-full motion-safe:transition-colors motion-safe:duration-300",
                        n <= passo ? "bg-white" : "bg-white/30",
                      )}
                    />
                  ))}
                </div>
              )}
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-5 sm:px-6">
              {passo === 0 && (
                <div className="flex flex-col gap-4">
                  <div className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary-soft p-4">
                    <LockKeyhole aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                    <p className="text-base font-semibold leading-snug text-foreground">{T.entrarDeNovo.texto}</p>
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground">{T.entrarDeNovo.depois}</p>

                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={entrarDeNovo}
                      className={cn(
                        BOTAO,
                        "bg-primary text-primary-foreground [@media(hover:hover)]:hover:bg-[hsl(152_76%_20%)] dark:[@media(hover:hover)]:hover:bg-primary-glow",
                      )}
                    >
                      <LogIn aria-hidden="true" className="h-4 w-4" />
                      {T.entrarDeNovo.entrar}
                    </button>
                    <button type="button" onClick={fechar} className={cn(BOTAO, BOTAO_NEUTRO)}>
                      {T.entrarDeNovo.voltar}
                    </button>
                  </div>
                </div>
              )}

              {passo === 1 && (
                <form noValidate onSubmit={continuar} className="flex flex-col gap-4">
                  <Texto className="text-sm leading-relaxed text-muted-foreground">{T.passo1.apaga}</Texto>
                  <div className="flex items-start gap-3 rounded-2xl border border-border bg-muted/50 p-3.5">
                    <Stethoscope aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                    <Texto className="text-sm leading-relaxed text-muted-foreground">{T.passo1.fica}</Texto>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="excluir-palavra" className="block text-sm text-foreground">
                      <Texto>{T.passo1.pedido}</Texto>
                    </label>
                    <input
                      id="excluir-palavra"
                      type="text"
                      value={valor}
                      onChange={(e) => setValor(e.target.value)}
                      placeholder={T.passo1.campo}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      maxLength={20}
                      aria-invalid={desviou}
                      aria-describedby="excluir-palavra-ajuda"
                      className={cn(
                        "h-14 w-full rounded-xl border-2 bg-background px-4 text-center text-xl font-black tracking-[0.25em] text-foreground outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-base placeholder:font-semibold placeholder:tracking-normal placeholder:text-muted-foreground/60 focus-visible:ring-4",
                        palavraCerta
                          ? "border-destructive focus-visible:ring-destructive/20"
                          : "border-input focus-visible:border-foreground/40 focus-visible:ring-foreground/10",
                      )}
                    />

                    {/* As letras acendem conforme a palavra vai ficando certa. */}
                    <div aria-hidden="true" className="flex justify-center gap-1.5 pt-1">
                      {PALAVRA.split("").map((letra, i) => (
                        <span
                          key={i}
                          className={cn(
                            "flex h-8 w-8 items-center justify-center rounded-lg border text-sm font-black motion-safe:transition-[background-color,border-color,color,transform] motion-safe:duration-200",
                            i < certas
                              ? "border-transparent bg-[hsl(0_68%_40%)] text-white motion-safe:scale-105"
                              : "border-border bg-muted/50 text-muted-foreground/60",
                          )}
                        >
                          {letra}
                        </span>
                      ))}
                    </div>

                    <p
                      id="excluir-palavra-ajuda"
                      role="status"
                      className={cn("min-h-[20px] text-center text-sm font-semibold", TEXTO_VERMELHO)}
                    >
                      {desviou ? T.passo1.erro : null}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <button
                      type="submit"
                      disabled={!palavraCerta}
                      className={cn(
                        BOTAO,
                        palavraCerta ? BOTAO_CONTORNO : "border border-border bg-muted text-muted-foreground",
                      )}
                    >
                      {palavraCerta ? (
                        <LockKeyholeOpen aria-hidden="true" className="h-4 w-4" />
                      ) : (
                        <LockKeyhole aria-hidden="true" className="h-4 w-4" />
                      )}
                      {T.passo1.continuar}
                    </button>
                    <button type="button" onClick={fechar} className={cn(BOTAO, BOTAO_NEUTRO)}>
                      {T.passo1.voltar}
                    </button>
                  </div>
                </form>
              )}

              {passo === 2 && (
                <div className="flex flex-col gap-4 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-right-4 motion-safe:duration-300">
                  <p className="text-base leading-snug text-foreground">
                    {T.passo2.contaDe} <strong className="break-words font-bold">{nome || "você"}</strong>.
                  </p>
                  <div className="flex items-start gap-3 rounded-2xl border border-border bg-muted/50 p-3.5">
                    <QrCode aria-hidden="true" className={cn("mt-0.5 h-5 w-5 shrink-0", TEXTO_VERMELHO)} />
                    <Texto className="text-sm leading-relaxed text-muted-foreground">{T.passo2.qr}</Texto>
                  </div>
                  {comGoogle && (
                    <Texto className="text-sm leading-relaxed text-muted-foreground">{T.passo2.google}</Texto>
                  )}

                  <div className="flex flex-col gap-2">
                    <button type="button" onClick={() => setPasso(3)} className={cn(BOTAO, BOTAO_CONTORNO)}>
                      {T.passo2.confirmar}
                    </button>
                    <button type="button" onClick={() => setPasso(1)} className={cn(BOTAO, BOTAO_NEUTRO)}>
                      {T.passo2.voltar}
                    </button>
                  </div>
                </div>
              )}

              {passo === 3 && (
                <div className="flex flex-col gap-4 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-right-4 motion-safe:duration-300">
                  <div className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/[0.06] p-4">
                    <TriangleAlert aria-hidden="true" className={cn("mt-0.5 h-5 w-5 shrink-0", TEXTO_VERMELHO)} />
                    <Texto className="text-base leading-snug text-foreground">{T.passo3.aviso}</Texto>
                  </div>
                  <Texto className="text-sm leading-relaxed text-muted-foreground">{T.passo3.saida}</Texto>

                  {erro && (
                    <p role="alert" className={cn("text-center text-sm font-semibold", TEXTO_VERMELHO)}>
                      {erro}
                    </p>
                  )}

                  {/* "Não excluir" fica onde estava o Confirmar: um toque repetido não exclui. */}
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={fechar}
                      disabled={enviando}
                      className={cn(
                        BOTAO,
                        "bg-primary text-primary-foreground disabled:opacity-60 [@media(hover:hover)]:hover:bg-[hsl(152_76%_20%)] dark:[@media(hover:hover)]:hover:bg-primary-glow",
                      )}
                    >
                      {T.passo3.manter}
                    </button>
                    <button
                      type="button"
                      onClick={excluir}
                      disabled={enviando}
                      aria-busy={enviando}
                      className={cn(
                        BOTAO,
                        VERMELHO,
                        "disabled:opacity-80 [@media(hover:hover)]:hover:bg-[hsl(0_68%_34%)]",
                      )}
                    >
                      {enviando ? (
                        <>
                          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:hidden" />
                          {T.passo3.enviando}
                        </>
                      ) : (
                        T.passo3.excluir
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
};

export default DeleteAccount;
