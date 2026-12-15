import { Building2, Mail, MapPin, PawPrint, Phone } from "lucide-react";
import { formatTutorCity } from "@/lib/petBadges";

// Uma linha dos dados. Se estiver vazia e der para completar aqui, oferece "Adicionar".
const Linha = ({ Icone, rotulo, valor, onAdd, nomeDoBotao }) => (
  <div className="flex items-center gap-3 rounded-2xl border border-white/20 bg-black/15 p-3">
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl superficie-clara bg-white text-primary">
      <Icone className="h-5 w-5" aria-hidden="true" />
    </span>
    <div className="min-w-0 flex-1">
      <p className="text-sm text-white/85">{rotulo}</p>
      <div className="break-words text-base font-bold text-white">
        {valor || (onAdd ? null : "Não informado")}
        {!valor && onAdd && (
          <button
            type="button"
            onClick={onAdd}
            aria-label={nomeDoBotao}
            className="rounded py-0.5 font-bold underline decoration-yellow decoration-2 underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Adicionar
          </button>
        )}
      </div>
    </div>
  </div>
);

// "Meus dados": cartão verde da marca, com o contato do tutor sempre à vista.
const MyData = ({ user, onComplete }) => (
  <section
    aria-labelledby="meus-dados"
    className="relative isolate overflow-hidden rounded-3xl bg-[linear-gradient(135deg,hsl(155_70%_14%),hsl(152_76%_23%),hsl(150_72%_27%))] p-5 shadow-card"
  >
    <PawPrint className="pointer-events-none absolute -right-4 -top-3 -z-10 h-24 w-24 rotate-[30deg] text-white/10" aria-hidden="true" />
    <PawPrint className="pointer-events-none absolute -bottom-3 -left-2 -z-10 h-16 w-16 -rotate-[25deg] text-white/10" aria-hidden="true" />
    <h2 id="meus-dados" className="font-display text-xl font-extrabold text-white">
      Meus dados
    </h2>
    <div className="mt-3 space-y-2">
      {/* Sem botão aqui: quando falta telefone, o aviso no topo já tem o botão. */}
      <Linha Icone={Phone} rotulo="Telefone" valor={user?.telefone} />
      <Linha Icone={Mail} rotulo="E-mail" valor={user?.email} />
      <Linha
        Icone={MapPin}
        rotulo="Cidade"
        valor={formatTutorCity(user)}
        onAdd={() => onComplete("cidade")}
        nomeDoBotao="Adicionar cidade"
      />
      {user?.nome_canil && <Linha Icone={Building2} rotulo="Canil ou gatil" valor={user.nome_canil} />}
    </div>
    <p className="mt-3 text-sm text-white">
      O telefone é o contato que aparece para quem ler o QR Code do seu pet.
    </p>
  </section>
);

export default MyData;
