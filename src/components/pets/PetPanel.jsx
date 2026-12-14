import { useRef } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  BellRing,
  Camera,
  ClipboardList,
  Heart,
  HeartPulse,
  History,
  MoreHorizontal,
  Pencil,
  QrCode,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { needsAttention, vaccineSummary } from "./vaccineStatus";

// Itens do menu "⋯" com 44 px de altura (alvo de toque).
const MENU_ITEM = "min-h-[44px] cursor-pointer gap-2.5";

// Lembrete de vacina: só leitura. Quem registra a dose é o veterinário.
const TONES = {
  overdue: { box: "border-red-600 bg-red-50 dark:bg-red-950/40", icon: "bg-red-700 text-white", text: "text-red-800 dark:text-red-300" },
  "due-soon": { box: "border-orange-600 bg-orange-50 dark:bg-orange-950/40", icon: "bg-orange-700 text-white", text: "text-orange-900 dark:text-orange-300" },
};

// Um destino: ícone, nome e uma linha dizendo o que há lá.
const Destino = ({ icon: Icon, title, text, to, wide = false }) => (
  <Link
    to={to}
    className={`flex min-h-[92px] flex-col justify-start gap-1.5 rounded-2xl border-2 border-border bg-card p-3 text-left transition-colors hover:border-primary hover:bg-primary-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:p-3.5 ${wide ? "col-span-2" : ""}`}
  >
    <span className="flex flex-col items-start gap-1 min-[360px]:flex-row min-[360px]:items-center min-[360px]:gap-2">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="font-display text-base font-extrabold leading-tight text-foreground sm:text-lg">{title}</span>
    </span>
    <span className="text-sm leading-snug text-muted-foreground">{text}</span>
  </Link>
);

// Tudo do pet escolhido em um só quadro.
const PetPanel = ({ pet, isFavorite, onToggleFavorite, onUpdatePhoto, onDelete }) => {
  const fileInputRef = useRef(null);
  const vacina = vaccineSummary(pet.vaccines);
  const lembrete = needsAttention(vacina.status) ? TONES[vacina.status] : null;
  const detalhes = [pet.breed, pet.gender, pet.age, pet.size && `porte ${pet.size.toLowerCase()}`, pet.weight]
    .filter((d) => d && d !== "Não informado" && d !== "Idade não informada")
    .join(" · ");

  return (
    <section aria-label={`Ficha de ${pet.name}`} className="rounded-3xl border border-border bg-card p-4 shadow-card sm:p-5">
      <div className="flex items-center gap-3 sm:gap-5">
        <img
          src={pet.img}
          alt={`${pet.name}, ${pet.species.toLowerCase()} da raça ${pet.breed}`}
          className="h-20 w-20 shrink-0 rounded-2xl object-cover sm:h-24 sm:w-24"
        />
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-display text-2xl font-extrabold text-foreground sm:text-3xl">{pet.name}</h2>
          <p className="text-sm text-muted-foreground sm:text-base">{detalhes}</p>
          {pet.pedigree && (
            <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-primary-foreground">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Pedigree
            </span>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-1.5 self-start sm:flex-row">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-pressed={isFavorite}
            aria-label={`Favoritar ${pet.name}`}
            onClick={onToggleFavorite}
            className={`h-11 w-11 rounded-full ${isFavorite ? "border-accent-warm bg-accent-warm text-accent-warm-foreground hover:bg-accent-warm hover:text-accent-warm-foreground" : "text-accent-warm"}`}
          >
            <Heart className={`h-5 w-5 ${isFavorite ? "fill-current" : ""}`} aria-hidden="true" />
          </Button>
          <input
            type="file"
            ref={fileInputRef}
            accept="image/*"
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="foto-pet-input"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onUpdatePhoto(pet.id, file);
                e.target.value = "";
              }
            }}
          />
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="icon" aria-label={`Mais ações de ${pet.name}`} className="h-11 w-11 rounded-full text-foreground">
                <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem asChild className={MENU_ITEM}>
                <Link to={`/pets/novo?id=${pet.id}`}>
                  <Pencil className="h-4 w-4 text-primary" aria-hidden="true" />
                  Editar dados
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem className={MENU_ITEM} onSelect={() => fileInputRef.current?.click()}>
                <Camera className="h-4 w-4 text-primary" aria-hidden="true" />
                Trocar foto
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className={`${MENU_ITEM} text-destructive focus:bg-destructive/10 focus:text-destructive`} onSelect={onDelete}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Excluir pet
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {lembrete && (
        <Link
          to={`/saude?petId=${pet.id}`}
          className={`mt-4 flex items-center gap-3 rounded-2xl border-2 p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${lembrete.box}`}
        >
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${lembrete.icon}`}>
            <BellRing className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className={`text-sm leading-snug ${lembrete.text}`}>
            <span className="block font-bold">Lembrete: {vacina.text}</span>
            Procure o veterinário do seu pet.
          </span>
        </Link>
      )}

      <h3 className="mb-2 mt-4 font-display text-base font-extrabold text-foreground sm:text-lg">
        Para onde você quer ir?
      </h3>
      <nav aria-label={`Destinos de ${pet.name}`} className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3">
        <Destino icon={HeartPulse} title="Saúde" text="Carteira de saúde" to={`/saude?petId=${pet.id}`} wide />
        <Destino icon={History} title="Histórico" text={pet.consultas} to={`/historico-medico?petId=${pet.id}`} />
        <Destino icon={QrCode} title="Cartão digital" text="QR Code para mostrar" to={`/cartao?id=${pet.id}`} />
        <Destino icon={Award} title="Pedigree" text={pet.lineageLabel || "Informar a linhagem"} to={`/pedigree?petId=${pet.id}`} />
        <Destino icon={ClipboardList} title="Tarefas" text="Rotina de todos os pets" to="/tasks" />
      </nav>
    </section>
  );
};

export default PetPanel;
