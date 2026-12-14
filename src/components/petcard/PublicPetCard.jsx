import { useCallback, useEffect, useState } from "react";
import { Loader2, MessageCircle, PawPrint, Phone, ShieldCheck, Syringe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { petsService } from "@/services/api";
import { getPetPhoto } from "@/lib/petPlaceholder";
import { onlyDigits, toWhatsappNumber } from "@/lib/phone";

const formatDate = (value) => {
  const [year, month, day] = String(value || "").split("T")[0].split("-");
  return day ? `${day}/${month}/${year}` : "";
};

// Página aberta pelo QR Code. LGPD: só o básico do animal e um jeito de chamar o tutor.
// Não mostre aqui nome, telefone escrito, endereço, microchip, prontuário nem outros contatos.
const PublicPetCard = ({ token }) => {
  const [pet, setPet] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setPet(await petsService.getPublicEmergency(token));
    } catch {
      setFailed(true);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  if (failed) {
    return (
      <div className="container max-w-md px-4 py-20 text-center">
        <p className="font-display text-xl font-bold text-foreground">Não foi possível abrir este cartão</p>
        <p className="mt-2 text-sm text-muted-foreground">Confira a internet e tente de novo.</p>
        <Button type="button" className="mt-5 h-11 rounded-full px-6" onClick={load}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  if (!pet) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Abrindo o cartão...</p>
      </div>
    );
  }

  const phone = onlyDigits(pet.tutor_telefone);
  const message = encodeURIComponent(`Olá! Encontrei ${pet.nome} e li o QR Code do LivePet.`);
  const vaccines = pet.vacinas_principais || [];

  return (
    <div className="min-h-screen bg-background px-3 pb-12 pt-3 sm:pt-6">
      <article className="mx-auto max-w-md overflow-hidden rounded-3xl border border-border bg-card shadow-card">
        <header className="bg-[linear-gradient(135deg,hsl(155_70%_14%),hsl(152_76%_23%),hsl(150_72%_30%))] px-4 py-3 text-center text-white">
          <p className="font-display text-lg font-extrabold">Você encontrou este animal?</p>
          <p className="text-sm text-white/90">Avise o tutor. Leva um toque.</p>
        </header>

        <div className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-col items-center text-center">
            <img
              src={getPetPhoto(pet.foto_url)}
              alt={`Foto de ${pet.nome}`}
              className="h-44 w-44 rounded-3xl object-cover shadow-soft"
            />
            <h1 className="mt-3 break-words font-display text-3xl font-extrabold text-foreground">{pet.nome}</h1>
            <p className="text-sm font-semibold text-muted-foreground">{pet.especie}</p>
          </div>

          {phone ? (
            <div className="grid gap-2">
              <Button asChild className="h-12 rounded-full gradient-primary text-base font-bold text-primary-foreground">
                <a href={`tel:${phone}`}>
                  <Phone className="mr-2 h-5 w-5" aria-hidden="true" /> Ligar para o tutor
                </a>
              </Button>
              <Button asChild variant="outline" className="h-12 rounded-full text-base font-bold">
                <a
                  href={`https://wa.me/${toWhatsappNumber(phone)}?text=${message}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle className="mr-2 h-5 w-5 text-primary" aria-hidden="true" /> Chamar no WhatsApp
                </a>
              </Button>
            </div>
          ) : (
            <p className="rounded-2xl bg-muted p-3 text-center text-sm font-semibold text-foreground">
              O tutor ainda não cadastrou um telefone.
            </p>
          )}

          <section aria-labelledby="vacinas-titulo" className="rounded-2xl border border-border p-3">
            <h2 id="vacinas-titulo" className="flex items-center gap-2 text-sm font-extrabold text-foreground">
              <Syringe className="h-4 w-4 text-primary" aria-hidden="true" /> Vacinas registradas
            </h2>
            {vaccines.length ? (
              <ul className="mt-2 divide-y divide-border">
                {vaccines.map((v, i) => (
                  <li key={`${v.nome}-${i}`} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                    <span className="min-w-0 break-words font-semibold text-foreground">{v.nome}</span>
                    <span className="shrink-0 text-muted-foreground">{formatDate(v.data_aplicacao)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">Nenhuma vacina registrada no LivePet.</p>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              O LivePet não confere estas informações. Confirme com um veterinário.
            </p>
          </section>

          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            Mostramos só o básico para proteger os dados do tutor (LGPD, Lei 13.709/2018).
          </p>
        </div>
      </article>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <PawPrint className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Cartão Animal LivePet
      </p>
    </div>
  );
};

export default PublicPetCard;
