import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  Award,
  Check,
  ClipboardList,
  Copy,
  Download,
  Eye,
  HeartPulse,
  Loader2,
  Maximize2,
  PawPrint,
  Plus,
  Printer,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import PetSelector from "@/components/pets/PetSelector";
import PublicPetCard from "@/components/petcard/PublicPetCard";
import SupportContacts from "@/components/petcard/SupportContacts";
import { AtlasLiberado } from "@/components/atlas/visibilidade";
import { getStoredUser, petsService } from "@/services/api";
import { getPetPhoto } from "@/lib/petPlaceholder";

const PUBLIC_SITE = "https://livepet-1.onrender.com";

const formatAge = (value) => {
  const [year, month] = String(value || "").split("-").map(Number);
  if (!year || !month) return "";
  const now = new Date();
  const months = (now.getFullYear() - year) * 12 + (now.getMonth() + 1 - month);
  if (months < 1) return "Menos de 1 mês";
  if (months < 12) return `${months} ${months === 1 ? "mês" : "meses"}`;
  const years = Math.floor(months / 12);
  return `${years} ${years === 1 ? "ano" : "anos"}`;
};

const SHOWN = ["Foto, nome e espécie", "Vacinas registradas", "Botões para ligar ou chamar no WhatsApp"];
const HIDDEN = ["Seu nome e endereço", "Microchip, peso e prontuário", "Seus contatos de apoio"];

const TutorPetCard = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [pets, setPets] = useState([]);
  const [status, setStatus] = useState("loading");
  const [bigQr, setBigQr] = useState(false);
  const [savingPdf, setSavingPdf] = useState(false);
  const printedCard = useRef(null);
  const user = getStoredUser();
  const logged = Boolean(user);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const data = await petsService.list();
      setPets(Array.isArray(data) ? data : []);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    if (!logged) {
      navigate("/login", { replace: true, state: { from: { pathname: "/cartao" } } });
      return;
    }
    load();
  }, [logged, load, navigate]);

  if (status === "loading") {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Carregando o cartão...</p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="container max-w-md py-20 text-center">
        <p className="font-display text-xl font-bold">Não deu para abrir o Cartão Animal</p>
        <p className="mt-2 text-sm text-muted-foreground">Confira a internet e tente de novo.</p>
        <Button type="button" className="mt-5 h-11 rounded-full px-6" onClick={load}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  if (!pets.length) {
    return (
      <div className="container max-w-md py-20 text-center">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-primary-soft">
          <PawPrint className="h-8 w-8 text-primary" />
        </div>
        <p className="font-display text-xl font-bold">Nenhum pet cadastrado ainda</p>
        <Button asChild className="mt-5 h-11 rounded-full gradient-primary px-6 text-primary-foreground">
          <Link to="/pets/novo">
            <Plus className="mr-1.5 h-4 w-4" /> Cadastrar meu pet
          </Link>
        </Button>
      </div>
    );
  }

  const wanted = searchParams.get("id") || searchParams.get("petId");
  const pet = pets.find((p) => String(p.id) === wanted) || pets[0];
  const photo = getPetPhoto(pet.foto_url);
  const path = pet.token_publico ? `/cartao?token=${pet.token_publico}` : "";
  const url = path ? `${PUBLIC_SITE}${path}` : "";
  const summary = [pet.especie, pet.raca, pet.sexo].filter(Boolean).join(" · ");
  // Só o que o tutor informou: sem valores preenchidos por nós.
  const facts = [
    ["Idade", formatAge(pet.data_nascimento)],
    ["Porte", pet.porte],
    ["Peso", pet.peso ? `${String(pet.peso).replace(".", ",")} kg` : ""],
    ["Cor", pet.cor],
    ["Microchip", pet.microchip],
  ].filter(([, value]) => value);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copiado.");
    } catch {
      toast.error("Não deu para copiar. Use o QR Code.");
    }
  };

  // O PDF leva o mesmo que o cartão impresso: foto, nome, resumo e QR Code.
  const downloadPdf = async () => {
    setSavingPdf(true);
    try {
      // A biblioteca de PDF só é baixada quando o tutor pede o arquivo.
      const { downloadPetCardPdf } = await import("@/components/petcard/petCardPdf");
      await downloadPetCardPdf({
        name: pet.nome,
        summary,
        photoUrl: photo,
        qrSvg: printedCard.current?.querySelector("svg"),
      });
      toast.success("PDF do cartão baixado.");
    } catch {
      toast.error("Não deu para gerar o PDF. Tente de novo ou use Imprimir.");
    } finally {
      setSavingPdf(false);
    }
  };

  const updateContacts = (contacts) =>
    setPets((prev) => prev.map((p) => (p.id === pet.id ? { ...p, care_contacts: contacts } : p)));

  return (
    <div className="min-h-screen bg-background pb-12">
      <div className="no-print container max-w-4xl px-3 pt-3 sm:px-8 sm:pt-4">
        <PetSelector
          pets={pets.map((p) => ({ id: p.id, name: p.nome, img: getPetPhoto(p.foto_url), vaccines: p.vaccines }))}
          selectedId={pet.id}
          onSelect={(id) => setSearchParams({ id: String(id) }, { replace: true })}
          title="Cartão Animal"
          subtitle="Mostre, imprima ou copie o QR Code."
          canAdd={false}
          eyebrow={
            <Link to={`/pets?pet=${pet.id}`} className="-ml-1 inline-flex min-h-[44px] items-center gap-1.5 px-1 text-sm font-bold underline-offset-4 hover:underline">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Meus pets
            </Link>
          }
        />

        <div className="relative -mt-8 space-y-3 px-1 sm:-mt-10 sm:px-4">
          <section aria-labelledby="cartao-nome" className="rounded-3xl border border-border bg-card p-4 shadow-card sm:p-5">
            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
              <div className="min-w-0">
                <div className="flex items-center gap-3">
                  <img src={photo} alt={`Foto de ${pet.nome}`} className="h-20 w-20 shrink-0 rounded-2xl object-cover" />
                  <div className="min-w-0">
                    <h2 id="cartao-nome" className="break-words font-display text-2xl font-extrabold text-foreground">
                      {pet.nome}
                    </h2>
                    {summary && <p className="text-sm text-muted-foreground">{summary}</p>}
                  </div>
                </div>
                {facts.length > 0 && (
                  <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-2">
                    {facts.map(([label, value]) => (
                      <div key={label} className={`min-w-0 ${label === "Microchip" ? "col-span-2" : ""}`}>
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="break-words text-sm font-bold text-foreground">{value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              {url ? (
                <button
                  type="button"
                  onClick={() => setBigQr(true)}
                  className="superficie-clara group mx-auto flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-white p-3 hover:border-primary"
                >
                  <QRCodeSVG value={url} size={148} level="M" title="QR Code do cartão do pet" />
                  <span className="flex items-center gap-1 text-xs font-bold text-slate-700">
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" /> Ampliar QR Code
                  </span>
                </button>
              ) : (
                <p className="text-sm text-muted-foreground">Este pet ainda não tem QR Code.</p>
              )}
            </div>

            {!user.telefone && (
              <p className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                Falta o seu telefone: sem ele, quem achar {pet.nome} não consegue falar com você.{" "}
                <Link to="/perfil/editar" className="font-extrabold underline">
                  Adicionar telefone
                </Link>
              </p>
            )}

            {url && (
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 [&>button]:px-2">
                <Button type="button" onClick={() => window.print()} className="h-12 rounded-full gradient-primary text-base font-bold text-primary-foreground">
                  <Printer className="mr-2 h-5 w-5" aria-hidden="true" /> Imprimir
                  <span className="hidden sm:inline">&nbsp;cartão</span>
                </Button>
                <Button type="button" variant="outline" onClick={downloadPdf} disabled={savingPdf} className="h-12 rounded-full text-base font-bold">
                  <Download className="mr-2 h-5 w-5 text-primary" aria-hidden="true" /> Baixar PDF
                </Button>
                <Button type="button" variant="outline" onClick={copyLink} className="col-span-2 h-12 rounded-full text-base font-bold sm:col-span-1">
                  <Copy className="mr-2 h-5 w-5 text-primary" aria-hidden="true" /> Copiar link
                </Button>
              </div>
            )}
          </section>

          <section aria-labelledby="quem-le-titulo" className="rounded-3xl border border-border bg-card p-4 shadow-card sm:p-5">
            <h2 id="quem-le-titulo" className="font-display text-base font-extrabold text-foreground">
              Quem ler o QR Code vê só o básico
            </h2>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <ul aria-label="Aparece no QR Code" className="space-y-1.5">
                {SHOWN.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm text-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> {item}
                  </li>
                ))}
              </ul>
              <ul aria-label="Não aparece no QR Code" className="space-y-1.5">
                {HIDDEN.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <X className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {item}
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Seu número não fica escrito na página, mas aparece no aparelho de quem tocar em ligar.
            </p>
            {path && (
              <Button asChild variant="outline" className="mt-3 h-11 rounded-full">
                <a href={path} target="_blank" rel="noopener noreferrer">
                  <Eye className="mr-1.5 h-4 w-4 text-primary" aria-hidden="true" /> Ver como a pessoa vê
                </a>
              </Button>
            )}
          </section>

          <SupportContacts key={pet.id} pet={pet} onChange={updateContacts} />

          <nav aria-label={`Outras áreas de ${pet.nome}`} className="grid grid-cols-3 gap-2">
            {[
              [`/saude?petId=${pet.id}`, "Saúde", HeartPulse],
              [`/pedigree?petId=${pet.id}`, "Pedigree", Award],
              ["/tasks", "Tarefas", ClipboardList],
            ].map(([to, label, Icon]) => (
              <Link key={label} to={to} className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border border-border bg-card text-sm font-bold text-foreground shadow-soft hover:border-primary">
                <Icon className="h-5 w-5 text-primary" aria-hidden="true" /> {label}
              </Link>
            ))}
          </nav>
        </div>
      </div>

      {url && (
        <>
          <Dialog open={bigQr} onOpenChange={setBigQr}>
            <DialogContent className="max-w-sm">
              <DialogHeader>
                <DialogTitle className="text-center font-display">QR Code de {pet.nome}</DialogTitle>
                <DialogDescription className="text-center">Aponte a câmera do celular.</DialogDescription>
              </DialogHeader>
              <div className="flex justify-center rounded-2xl superficie-clara bg-white p-4">
                <QRCodeSVG value={url} size={264} level="M" title="QR Code do cartão do pet" />
              </div>
            </DialogContent>
          </Dialog>

          {/* Só sai no papel: o cartão para levar junto com o animal, sem dados do tutor. */}
          {createPortal(
            <div ref={printedCard} className="print-card hidden print:flex" data-testid="cartao-impresso">
              <img src={photo} alt="" className="print-photo" />
              <div className="print-text">
                <p className="print-brand">LivePet · Cartão Animal</p>
                <p className="print-name">{pet.nome}</p>
                <p>{summary}</p>
                <p className="print-hint">Achou? Aponte a câmera para o QR Code.</p>
              </div>
              <QRCodeSVG value={url} size={104} level="M" />
            </div>,
            document.body,
          )}
        </>
      )}

      <style>{`
        @media print {
          @page { margin: 12mm; }
          html, body { background: #fff !important; min-height: 0 !important; }
          body > *:not(.print-card) { display: none !important; }
          .print-card {
            box-sizing: border-box;
            width: 130mm; gap: 4mm; align-items: center; padding: 5mm;
            border: 0.5mm solid #0b5d3b; border-radius: 4mm; background: #fff; color: #0f172a;
            -webkit-print-color-adjust: exact; print-color-adjust: exact;
          }
          .print-photo { width: 28mm; height: 28mm; object-fit: cover; border-radius: 3mm; }
          .print-text { flex: 1; min-width: 0; font-size: 10pt; }
          .print-brand { color: #0b5d3b; font-weight: 800; font-size: 8pt; text-transform: uppercase; }
          .print-name { font-weight: 800; font-size: 18pt; line-height: 1.1; overflow-wrap: anywhere; }
          .print-hint { margin-top: 2mm; font-size: 8pt; }
        }
      `}</style>
    </div>
  );
};

// O mesmo endereço serve ao tutor (sem token) e a quem lê o QR Code (com token).
const PetCard = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  // A ajuda (Atlas) só aparece para o tutor. Na página aberta pelo QR Code ela fica escondida.
  return token ? (
    <PublicPetCard key={token} token={token} />
  ) : (
    <>
      <AtlasLiberado />
      <TutorPetCard />
    </>
  );
};

export default PetCard;
