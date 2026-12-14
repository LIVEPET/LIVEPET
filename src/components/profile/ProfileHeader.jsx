import { ArrowRight, Camera, PawPrint } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatTutorCity } from "@/lib/petBadges";
import fotoPadrao from "@/assets/pedigree-adulto-filhote.webp";
import { initialsFrom } from "./profileUtils";

// Abertura no mesmo padrão das outras telas: faixa suave, título em duas cores e foto real.
// A foto é a do primeiro pet que tiver uma; sem isso, uma foto real do site (ver src/assets/CREDITOS.md).
const ProfileHeader = ({ currentUser, pets, fileInputRef, onPhotoChange, onEdit }) => {
  const cidade = formatTutorCity(currentUser);
  const ano = currentUser?.criado_em ? new Date(currentUser.criado_em).getFullYear() : null;
  const detalhes = [cidade, currentUser?.nome_canil, ano && `No LivePet desde ${ano}`].filter(Boolean);
  const textoFoto = currentUser?.foto_url ? "Trocar foto" : "Adicionar foto";
  const primeiroNome = currentUser?.nome?.trim().split(/\s+/)[0];
  const petComFoto = pets.find((pet) => pet.foto_url);

  return (
    <header className="relative overflow-hidden gradient-soft">
      <div className="container grid max-w-5xl gap-6 px-4 pb-16 pt-6 sm:px-8 sm:pt-10 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-12">
        <div className="flex flex-col items-start gap-4">
          <p className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-4 py-1.5 text-sm font-extrabold uppercase tracking-wider text-primary">
            <PawPrint className="h-4 w-4" aria-hidden="true" />
            Perfil do tutor
          </p>
          <h1 className="break-words font-display text-4xl font-extrabold leading-[1.05] text-foreground text-balance lg:text-5xl">
            {primeiroNome ? `Olá, ${primeiroNome}.` : "Olá!"}{" "}
            <span className="block text-primary">
              Este é o seu{" "}
              <span className="relative whitespace-nowrap">
                cantinho.
                <svg
                  aria-hidden="true"
                  viewBox="0 0 120 12"
                  preserveAspectRatio="none"
                  className="absolute -bottom-2 left-0 h-3 w-full text-yellow"
                >
                  <path d="M2 9C28 3 74 2 118 6" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
                </svg>
              </span>
            </span>
          </h1>
          <p className="max-w-md text-pretty text-base text-muted-foreground sm:text-lg">
            Seus pets, as vacinas e o seu contato, tudo num lugar só.
          </p>
          <Button
            type="button"
            onClick={onEdit}
            className="group h-14 w-full rounded-full px-8 text-base font-bold shadow-soft sm:w-auto"
          >
            Editar meus dados
            <ArrowRight className="ml-2 h-5 w-5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </Button>
        </div>

        <div className="relative mx-auto w-full max-w-md lg:max-w-none">
          <div className="aspect-[6/5] overflow-hidden rounded-3xl shadow-card">
            <img
              src={petComFoto?.foto_url || fotoPadrao}
              alt={petComFoto ? `Foto de ${petComFoto.nome}` : "Filhote apoiado sobre um cachorro adulto no gramado"}
              className="h-full w-full object-cover"
            />
          </div>

          {/* Crachá do tutor sobre a foto */}
          <div className="relative mx-3 -mt-12 flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-card">
            {/* Um botão de verdade: funciona com Tab + Enter e é lido pelo leitor de tela (#157) */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label={`${textoFoto} de perfil`}
              className="group flex shrink-0 flex-col items-center gap-1 rounded-xl p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Avatar className="h-16 w-16 ring-2 ring-primary ring-offset-2 ring-offset-card">
                <AvatarImage src={currentUser?.foto_url} alt="" className="object-cover" />
                <AvatarFallback className="bg-primary-soft text-xl font-bold text-primary">
                  {initialsFrom(currentUser?.nome || currentUser?.email)}
                </AvatarFallback>
              </Avatar>
              <span className="inline-flex items-center gap-1 text-sm font-bold text-primary group-hover:underline">
                <Camera className="h-4 w-4" aria-hidden="true" />
                {textoFoto}
              </span>
            </button>
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              className="hidden"
              onChange={onPhotoChange}
              data-testid="foto-cabecalho-input"
            />

            <div className="min-w-0 flex-1">
              <p className="break-words font-display text-xl font-extrabold text-foreground">
                {currentUser?.nome || "Meu perfil"}
              </p>
              {detalhes.length > 0 && <p className="text-sm text-muted-foreground">{detalhes.join(" · ")}</p>}
              {currentUser?.bio && (
                <p className="mt-1 line-clamp-3 whitespace-pre-line break-words text-sm text-foreground">
                  {currentUser.bio}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default ProfileHeader;
