import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Archive, ArchiveRestore, LoaderCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useClinic } from "@/contexts/ClinicContext";
import { dateBR } from "@/lib/clinicFormat";
import { fichasArquivadas, quandoArquivou } from "@/lib/clinicProtecoes";
import "./protecoes.css";

/** Botão que abre a lista de arquivados. */
export const ArchivedButton = ({ onClick, className = "" }) => (
  <Button
    type="button"
    variant="outline"
    className={`cp-toque min-h-11 gap-2 rounded-full ${className}`}
    onClick={onClick}
  >
    <Archive className="h-4 w-4" /> Arquivados
  </Button>
);

/**
 * Confirmação de arquivar dentro da própria lista (sem janela por cima).
 * O foco vai para "Manter"; Esc também mantém.
 */
export const ArchiveInlineConfirm = ({ rotulo, pergunta, quem, texto, ocupado, compacto, onManter, onArquivar }) => {
  const manterRef = useRef(null);
  useEffect(() => {
    manterRef.current?.focus();
  }, []);

  return (
    <div
      role="alertdialog"
      aria-label={rotulo}
      className={`cp-confirma w-full border border-primary/30 bg-primary-soft/60 text-xs ${
        compacto
          ? "mt-2.5 flex flex-col gap-2 rounded-xl p-3"
          : "mt-3 flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between"
      }`}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !ocupado) {
          e.stopPropagation();
          onManter();
        }
      }}
    >
      <div className="min-w-0 space-y-1 sm:flex-1">
        <p className="flex items-center gap-1.5 font-semibold text-foreground">
          <Archive className="h-4 w-4 shrink-0 text-primary" /> {pergunta}
        </p>
        <p className={`text-muted-foreground ${compacto ? "text-[11px]" : ""}`}>
          {quem} {texto}
        </p>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2">
        <Button
          ref={manterRef}
          type="button"
          variant="outline"
          size="sm"
          className="cp-toque h-11 rounded-full px-4 text-xs"
          disabled={ocupado}
          onClick={onManter}
        >
          Manter
        </Button>
        <Button
          type="button"
          size="sm"
          className="cp-toque h-11 gap-1.5 rounded-full px-4 text-xs"
          disabled={ocupado}
          aria-busy={ocupado || undefined}
          onClick={onArquivar}
        >
          {ocupado ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Archive className="h-3.5 w-3.5" />}
          {ocupado ? "Arquivando..." : "Arquivar"}
        </Button>
      </div>
    </div>
  );
};

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/**
 * Lista de arquivados com "Restaurar".
 * modo "atendimentos": um item por atendimento. modo "pacientes": um item por ficha (pet e tutor).
 */
export const ArchivedSheet = ({ open, onOpenChange, modo = "atendimentos" }) => {
  const { patients, listArchivedAppointments, restoreAppointments } = useClinic();
  const dePacientes = modo === "pacientes";
  const [estado, setEstado] = useState("carregando");
  const [itens, setItens] = useState([]);
  const [restaurando, setRestaurando] = useState(null);
  const [aviso, setAviso] = useState("");
  const vez = useRef(0);

  const carregar = useCallback(async () => {
    vez.current += 1;
    const minha = vez.current;
    setEstado("carregando");
    try {
      const lista = await listArchivedAppointments();
      if (minha !== vez.current) return;
      setItens(Array.isArray(lista) ? lista : []);
      setEstado("pronto");
    } catch {
      if (minha !== vez.current) return;
      setItens([]);
      setEstado("erro");
    }
  }, [listArchivedAppointments]);

  useEffect(() => {
    if (open) {
      setAviso("");
      carregar();
    }
  }, [open, carregar]);

  const linhas = useMemo(() => {
    if (dePacientes) {
      return fichasArquivadas(itens, patients).map((f) => ({
        chave: f.chave,
        nome: f.name,
        detalhe: [f.species, f.tutor ? `Tutor: ${f.tutor}` : ""].filter(Boolean).join(" · "),
        extra: plural(f.atendimentos.length, "atendimento guardado", "atendimentos guardados"),
        quando: quandoArquivou(f.arquivadoEm),
        ids: f.atendimentos.map((a) => Number(a.id)),
        rotulo: `Restaurar paciente ${f.name}`,
      }));
    }
    return itens.map((a) => ({
      chave: String(a.id),
      nome: a.petName,
      detalhe: [a.service, [dateBR(a.date), a.time].filter(Boolean).join(" às ")].filter(Boolean).join(" · "),
      extra: a.tutor ? `Tutor: ${a.tutor}` : "",
      quando: quandoArquivou(a.arquivadoEm),
      ids: [Number(a.id)],
      rotulo: `Restaurar atendimento de ${a.petName}`,
    }));
  }, [dePacientes, itens, patients]);

  const restaurar = async (linha) => {
    setRestaurando(linha.chave);
    const resposta = await restoreAppointments(linha.ids, { paciente: dePacientes });
    setRestaurando(null);
    if (!resposta?.ok) {
      carregar();
      return;
    }
    setItens((atual) => atual.filter((a) => !linha.ids.includes(Number(a.id))));
    const texto = dePacientes
      ? `${linha.nome} voltou para a lista de pacientes.`
      : `Atendimento de ${linha.nome} voltou para a agenda.`;
    setAviso(texto);
    toast.success(texto);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md" data-testid="arquivados">
        <SheetHeader className="pr-10 text-left">
          <SheetTitle className="flex items-center gap-2 font-display text-2xl">
            <Archive className="h-5 w-5 text-primary" />
            {dePacientes ? "Pacientes arquivados" : "Atendimentos arquivados"}
          </SheetTitle>
          <SheetDescription>
            {dePacientes
              ? "Saíram das listas, mas os registros continuam guardados. Restaurar não devolve o vínculo com o tutor: faça um novo pedido e espere o tutor aprovar."
              : "Saíram da agenda e das listas, mas continuam guardados. Restaure para voltar a usar."}
          </SheetDescription>
        </SheetHeader>

        <p className="sr-only" role="status" aria-live="polite">
          {aviso}
        </p>

        <div className="mt-5 space-y-3">
          {estado === "carregando" && (
            <div role="status" className="flex items-center gap-2 rounded-2xl border border-border p-4 text-sm text-muted-foreground">
              <LoaderCircle className="h-4 w-4 animate-spin text-primary" /> Carregando arquivados...
            </div>
          )}

          {estado === "erro" && (
            <div role="alert" className="space-y-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
              <p className="font-semibold text-foreground">Não foi possível abrir a lista de arquivados.</p>
              <p className="text-muted-foreground">Nada foi alterado. Verifique a conexão e tente de novo.</p>
              <Button type="button" variant="outline" className="cp-toque h-11 gap-2 rounded-full" onClick={carregar}>
                <RefreshCw className="h-4 w-4" /> Tentar de novo
              </Button>
            </div>
          )}

          {estado === "pronto" && linhas.length === 0 && (
            <div className="rounded-2xl border border-dashed border-border p-6 text-center">
              <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-primary-soft text-primary">
                <Archive className="h-6 w-6" />
              </div>
              <p className="font-semibold">Nada arquivado</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {dePacientes
                  ? "Quando você arquivar um paciente, ele aparece aqui."
                  : "Quando você arquivar um atendimento, ele aparece aqui."}
              </p>
            </div>
          )}

          {estado === "pronto" && linhas.length > 0 && (
            <>
              <p className="text-xs font-medium text-muted-foreground">
                {dePacientes
                  ? plural(linhas.length, "paciente arquivado", "pacientes arquivados")
                  : plural(linhas.length, "atendimento arquivado", "atendimentos arquivados")}
              </p>
              <ul className="space-y-3">
                {linhas.map((linha, i) => {
                  const ocupado = restaurando === linha.chave;
                  return (
                    <li
                      key={linha.chave}
                      className="cp-linha flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-card"
                      style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="truncate font-display text-base font-bold">{linha.nome}</p>
                        {linha.detalhe && <p className="text-sm text-muted-foreground">{linha.detalhe}</p>}
                        {linha.extra && <p className="text-xs text-muted-foreground">{linha.extra}</p>}
                        {linha.quando && <p className="text-xs text-muted-foreground">Arquivado em {linha.quando}</p>}
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        className="cp-toque h-11 gap-2 rounded-full"
                        aria-label={linha.rotulo}
                        aria-busy={ocupado || undefined}
                        disabled={restaurando !== null}
                        onClick={() => restaurar(linha)}
                      >
                        {ocupado ? (
                          <LoaderCircle className="h-4 w-4 animate-spin" />
                        ) : (
                          <ArchiveRestore className="h-4 w-4" />
                        )}
                        {ocupado ? "Restaurando..." : "Restaurar"}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};
