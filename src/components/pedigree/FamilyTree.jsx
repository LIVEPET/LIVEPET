import { Clock, PawPrint, PencilLine, Plus, ShieldCheck } from "lucide-react";
import { showRegistry, sideStatus } from "./lineageData";
import ArvoreViva, { Folha, NaArvore, Nome, Parentesco, PlacaDoPet } from "./ArvoreViva";

const STATUS = {
  linked: { icon: ShieldCheck, label: "Aprovado", tone: "bg-[#14532d] text-white" },
  pending: { icon: Clock, label: "Aguardando", tone: "bg-[#8a5300] text-white" },
  typed: { icon: PencilLine, label: "Você informou", tone: "bg-[#e3e9e5] text-[#27352d]" },
};

const Seal = ({ status }) => {
  const { icon: Icon, label, tone } = STATUS[status];
  return (
    <span className={`mt-0.5 inline-flex max-w-full items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold leading-none sm:text-[11px] ${tone}`}>
      <Icon className="hidden h-3 w-3 sm:block" aria-hidden="true" /> {label}
    </span>
  );
};

const Slot = ({ tom, role, name, registry, status, fallback, onAdd }) => {
  if (!name && !status) {
    return (
      <Folha tom="vazio" onClick={onAdd} rotulo={`Adicionar ${role}`}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        <Parentesco>{role}</Parentesco>
      </Folha>
    );
  }
  return (
    <Folha tom={tom}>
      <Parentesco>{role}</Parentesco>
      <Nome>{name || fallback}</Nome>
      {registry && <span className="max-w-full break-all text-[8px] leading-tight text-[#3d5347] sm:text-[10px]">{registry}</span>}
      {status && <Seal status={status} />}
    </Folha>
  );
};

// Três gerações: o pet no tronco, os pais nos galhos e os avós na copa.
const FamilyTree = ({ pet, photo, lineage, sent, onAdd }) => {
  const lado = (side) => {
    const male = side === "pai";
    const status = sideStatus(lineage, side, pet.id, sent);
    const branch = male ? "pat" : "mat";
    const grand = [
      { key: `avo_${branch}_m`, role: male ? "Avô paterno" : "Avô materno" },
      { key: `avo_${branch}_f`, role: male ? "Avó paterna" : "Avó materna" },
    ];
    return [
      <NaArvore key={side} lugar={side}>
        <Slot
          tom={side}
          role={male ? "Pai" : "Mãe"}
          name={lineage?.[`${side}_nome`]}
          registry={showRegistry(lineage?.[`${side}_registro`], status === "linked")}
          status={status}
          fallback={status === "pending" ? "Pedido enviado" : "Pet do LivePet"}
          onAdd={onAdd}
        />
      </NaArvore>,
      ...grand.map(({ key, role }) => (
        <NaArvore key={key} lugar={key}>
          <Slot
            tom={side}
            role={role}
            name={lineage?.[`${key}_nome`]}
            registry={showRegistry(lineage?.[`${key}_registro`])}
            onAdd={onAdd}
          />
        </NaArvore>
      )),
    ];
  };

  return (
    <div className="rounded-3xl bg-gradient-to-b from-[#fdfbf0] to-[#e6f4dd] px-1 py-3 dark:from-[#1a3327] dark:to-[#10211a]">
      <ArvoreViva rotulo={`Árvore genealógica de ${pet.nome}`}>
        {lado("pai")}
        {lado("mae")}
        <NaArvore lugar="pet">
          <PlacaDoPet
            foto={<img src={photo} alt="" className="h-14 w-14 rounded-full border-4 border-[#fff8ea] object-cover shadow-lg sm:h-20 sm:w-20" />}
            nome={pet.nome}
            detalhe={
              <span className="inline-flex items-center gap-1">
                <PawPrint className="h-3 w-3" aria-hidden="true" /> {pet.raca || "Raça não informada"}
              </span>
            }
          />
        </NaArvore>
      </ArvoreViva>
    </div>
  );
};

export default FamilyTree;
