import { Camera, MapPin, PawPrint, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { vaccineAlerts } from "@/components/home/memberSummary";
import { formatTutorCity } from "@/lib/petBadges";
import { initialsFrom } from "./profileUtils";

// Capa simples na cor da marca: deixa o destaque para a foto e o nome do tutor.
const CapaDaMarca = () => (
  <div className="relative isolate h-24 overflow-hidden bg-[linear-gradient(135deg,hsl(155_70%_14%),hsl(152_76%_23%),hsl(150_72%_30%))] sm:h-40">
    <PawPrint className="absolute -right-3 -top-4 h-24 w-24 rotate-[28deg] text-white/10 sm:h-36 sm:w-36" aria-hidden="true" />
    <PawPrint className="absolute bottom-3 right-24 h-10 w-10 -rotate-[18deg] text-white/10 sm:right-52 sm:h-16 sm:w-16" aria-hidden="true" />
    <PawPrint className="absolute -bottom-3 left-6 h-16 w-16 -rotate-[25deg] text-white/10 sm:left-1/3 sm:h-20 sm:w-20" aria-hidden="true" />
  </div>
);

const Numero = ({ valor, rotulo, para }) => (
  <a href={para} className="flex flex-col items-center px-2 py-2 hover:bg-muted sm:py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
    <strong className="font-display text-2xl font-extrabold text-primary">{valor}</strong>
    <span className="text-center text-sm leading-tight text-muted-foreground">{rotulo}</span>
  </a>
);

// Cabeçalho com cara de perfil: capa, foto do tutor, nome e os números da conta.
const ProfileHeader = ({ currentUser, pets, photoCount, fileInputRef, onPhotoChange, onEdit }) => {
  const cidade = formatTutorCity(currentUser);
  const ano = currentUser?.criado_em ? new Date(currentUser.criado_em).getFullYear() : null;
  const textoFoto = currentUser?.foto_url ? "Trocar foto" : "Adicionar foto";
  const lembretes = vaccineAlerts(pets).length;

  return (
    <header className="container max-w-5xl px-4 pt-3 sm:px-8 sm:pt-8">
      <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-card">
        <CapaDaMarca />

        <div className="flex flex-col items-center gap-1 px-4 pb-3 text-center sm:flex-row sm:items-start sm:gap-5 sm:px-8 sm:pb-6 sm:text-left">
          <div className="relative -mt-12 shrink-0 sm:-mt-16">
            <Avatar className="h-24 w-24 border-4 border-card shadow-card sm:h-36 sm:w-36">
              <AvatarImage src={currentUser?.foto_url} alt="Sua foto de perfil" className="object-cover" />
              <AvatarFallback className="bg-primary-soft text-3xl font-bold text-primary">
                {initialsFrom(currentUser?.nome || currentUser?.email)}
              </AvatarFallback>
            </Avatar>
            {/* Um botão de verdade: funciona com Tab + Enter e é lido pelo leitor de tela (#157) */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label={`${textoFoto} de perfil`}
              className="absolute bottom-0 right-0 flex h-11 w-11 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Camera className="h-5 w-5" aria-hidden="true" />
            </button>
            <input type="file" ref={fileInputRef} accept="image/*" className="hidden" onChange={onPhotoChange} data-testid="foto-cabecalho-input" />
          </div>

          <div className="min-w-0 flex-1 sm:pt-4">
            <h1 className="break-words font-display text-2xl font-extrabold text-foreground sm:text-4xl">
              {currentUser?.nome || "Meu perfil"}
            </h1>
            <p className="mt-0.5 flex flex-wrap items-center justify-center gap-x-1.5 text-sm text-muted-foreground sm:justify-start sm:text-base">
              {cidade && <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />}
              {[cidade, currentUser?.nome_canil, ano && `No LivePet desde ${ano}`].filter(Boolean).join(" · ")}
            </p>
            {currentUser?.bio && (
              <p className="mt-2 line-clamp-3 max-w-xl whitespace-pre-line break-words text-base text-foreground">{currentUser.bio}</p>
            )}
          </div>

          <Button type="button" onClick={onEdit} variant="outline" className="mt-1 h-11 w-full rounded-full border-primary px-6 text-base font-bold text-primary hover:bg-primary-soft hover:text-primary sm:mt-4 sm:w-auto">
            <Pencil className="mr-2 h-4 w-4" aria-hidden="true" />
            Editar perfil
          </Button>
        </div>

        <div className="grid grid-cols-3 divide-x divide-border border-t border-border">
          <Numero valor={pets.length} rotulo={pets.length === 1 ? "pet" : "pets"} para="#meus-pets" />
          <Numero valor={photoCount ?? "–"} rotulo={photoCount === 1 ? "foto" : "fotos"} para="#minhas-fotos" />
          <Numero valor={lembretes} rotulo={lembretes === 1 ? "vacina para ver" : "vacinas para ver"} para="#meus-pets" />
        </div>
      </div>
    </header>
  );
};

export default ProfileHeader;
