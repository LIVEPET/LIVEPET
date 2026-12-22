import { useRef, useState } from "react";
import { CheckCircle2, Loader2, Stethoscope, Unlink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DESFAZER_VINCULO } from "@/lib/clinicProtecoes";
import { petsService } from "@/services/api";

const nomeDaClinica = (v) => v?.clinic_name || "Clínica";

/**
 * Clínicas com acesso aprovado ao pet, com o botão de desfazer o vínculo.
 * O tutor só retira a permissão: nada de saúde é gravado por aqui.
 * A linha só some depois que o servidor confirma.
 */
const ClinicAccess = ({ pet, vinculos, onRecarregar }) => {
  const [alvo, setAlvo] = useState(null);
  const [aberto, setAberto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [desfeita, setDesfeita] = useState("");
  const aviso = useRef(null);
  const cabecalho = useRef(null);
  // Para onde o foco volta quando a confirmação fecha.
  const voltarPara = useRef(null);

  if (!vinculos.length && !desfeita) return null;

  const titulo = `clinicas-com-acesso-${pet.id}`;

  const perguntar = (vinculo, botao) => {
    voltarPara.current = botao;
    setAlvo(vinculo);
    setAberto(true);
  };

  const desfazer = async () => {
    if (!alvo || ocupado) return;
    setOcupado(true);
    try {
      await petsService.undoClinicLink(alvo.id);
      const nome = nomeDaClinica(alvo);
      setDesfeita(nome);
      voltarPara.current = "aviso";
      toast.success(`Vínculo com ${nome} desfeito`, {
        description: `A clínica não vê mais o cadastro nem o histórico de ${pet.name} no painel.`,
      });
      await onRecarregar?.();
    } catch (err) {
      // "Not Found" sem texto do servidor é rota que ainda não existe: nada mudou.
      const sumiu = err?.status === 404 && err?.message !== "Not Found";
      if (err?.status !== 409 && !sumiu) {
        // A confirmação fica aberta para o tutor tentar de novo.
        toast.error(DESFAZER_VINCULO.falhou);
        setOcupado(false);
        return;
      }
      toast(err.status === 409 ? DESFAZER_VINCULO.jaMudou : DESFAZER_VINCULO.naoAchado);
      voltarPara.current = "titulo";
      await onRecarregar?.();
    }
    setOcupado(false);
    setAberto(false);
  };

  return (
    <section
      aria-labelledby={titulo}
      className="animate-fade-up rounded-3xl border border-border bg-card p-4 shadow-card sm:p-5"
    >
      <div className="flex items-start gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary">
          <Stethoscope className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h3
            id={titulo}
            ref={cabecalho}
            tabIndex={-1}
            className="font-display text-base font-bold text-foreground outline-none"
          >
            Clínicas com acesso a {pet.name}
          </h3>
          <p className="text-sm text-muted-foreground">
            {vinculos.length
              ? `Cada clínica desta lista vê no painel o seu nome, o cadastro e o histórico de saúde de ${pet.name}.`
              : `Nenhuma clínica tem acesso ao cadastro e ao histórico de ${pet.name} no painel agora.`}
          </p>
        </div>
      </div>

      {desfeita && (
        <p
          ref={aviso}
          tabIndex={-1}
          role="status"
          className="animate-pop-in mt-3 flex items-center gap-2 rounded-2xl bg-primary-soft px-3 py-2 text-sm font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          Vínculo com {desfeita} desfeito.
        </p>
      )}

      {vinculos.length > 0 && (
        <ul className="mt-3 space-y-2">
          {vinculos.map((v) => (
            <li
              key={v.id}
              className="animate-fade-up flex flex-col gap-2 rounded-2xl border border-border bg-background px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="min-w-0 break-words text-sm font-semibold text-foreground">{nomeDaClinica(v)}</p>
              <Button
                type="button"
                variant="outline"
                aria-label={`Desfazer vínculo de ${pet.name} com ${nomeDaClinica(v)}`}
                className="h-11 shrink-0 gap-2 rounded-full transition-transform active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
                onClick={(e) => perguntar(v, e.currentTarget)}
              >
                <Unlink className="h-4 w-4" aria-hidden="true" />
                Desfazer vínculo
              </Button>
            </li>
          ))}
        </ul>
      )}

      <AlertDialog
        open={aberto}
        onOpenChange={(abrir) => {
          if (!abrir && !ocupado) setAberto(false);
        }}
      >
        <AlertDialogContent
          className="w-[calc(100%-2rem)] max-w-md rounded-2xl"
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            const para = voltarPara.current;
            const destino = para === "aviso" ? aviso.current : para === "titulo" ? cabecalho.current : para;
            (destino?.isConnected ? destino : cabecalho.current)?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 font-display">
              <Unlink className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              Desfazer o vínculo com {nomeDaClinica(alvo)}?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>{DESFAZER_VINCULO.oQueMuda}</p>
                <p>{DESFAZER_VINCULO.novoAcesso}</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:space-x-0">
            <AlertDialogCancel className="mt-0 h-11 rounded-full" disabled={ocupado}>
              Manter vínculo
            </AlertDialogCancel>
            <Button
              type="button"
              className="h-11 gap-2 rounded-full transition-transform active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
              disabled={ocupado}
              aria-busy={ocupado || undefined}
              onClick={desfazer}
            >
              {ocupado ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Unlink className="h-4 w-4" aria-hidden="true" />
              )}
              {ocupado ? "Desfazendo..." : "Desfazer vínculo"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
};

export default ClinicAccess;
