import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarHeart,
  Check,
  ChevronDown,
  ClipboardList,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Users,
} from "lucide-react";

import examplePetShop from "@/assets/parceria-exemplo-petshop.webp";
import exampleClinic from "@/assets/parceria-exemplo-clinica.webp";
import vetPhoto from "@/assets/parceria-veterinario.webp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { clinicService } from "@/services/api";
import {
  formatPrice,
  hoursForDisplay,
  memberMeta,
  normalizeMember,
  normalizeService,
} from "@/lib/clinicProfile";

const PARTNER_PATH = "/clinica/entrar";

// Só promete o que o LivePet já faz hoje.
const GAINS = [
  {
    icon: MapPin,
    title: "Tutores encontram você",
    text: "Seu perfil mostra serviços, preços, horários e o botão do WhatsApp.",
  },
  {
    icon: CalendarHeart,
    title: "O cliente volta",
    text: "Marque o retorno e avise o tutor com a mensagem já pronta no WhatsApp.",
  },
  {
    icon: ClipboardList,
    title: "Menos papel no dia a dia",
    text: "Agenda, histórico do pet, receita e recibo no mesmo painel.",
  },
];

// Nomes inventados, apenas para mostrar como uma parceria funciona.
const EXAMPLES = [
  {
    name: "Clínica Bosque das Patas",
    kind: "Clínica veterinária",
    photo: exampleClinic,
    alt: "Mãos segurando um cachorro pequeno",
    offers: "Consultas, vacinas e retorno",
    gains: ["Retorno marcado sai com aviso pronto", "Histórico do pet à mão na consulta"],
  },
  {
    name: "Pet Shop Quintal da Amora",
    kind: "Pet shop",
    photo: examplePetShop,
    alt: "Cachorro pequeno sendo penteado",
    offers: "Banho, tosa e cuidados",
    gains: ["Serviços e preços visíveis para o tutor", "Contato direto no WhatsApp"],
  },
];

export default function Partnerships() {
  const [query, setQuery] = useState("");
  const [activeClinic, setActiveClinic] = useState(null);
  const [dbClinics, setDbClinics] = useState([]);
  const [loadingClinics, setLoadingClinics] = useState(true);
  const [showList, setShowList] = useState(false);
  const listRef = useRef(null);

  const fetchClinics = async () => {
    try {
      setLoadingClinics(true);
      const data = await clinicService.listPublicClinics();
      if (Array.isArray(data)) {
        setDbClinics(data);
      }
    } catch {
      setDbClinics([]);
    } finally {
      setLoadingClinics(false);
    }
  };

  useEffect(() => {
    fetchClinics();
  }, []);

  // Formata número de WhatsApp e link oficial para conversa
  const getWhatsAppLink = (phoneOrWa, clinicName) => {
    if (!phoneOrWa) return null;
    const digits = String(phoneOrWa).replace(/\D/g, "");
    if (!digits) return null;
    const cleanNumber = digits.length <= 11 ? `55${digits}` : digits;
    const message = encodeURIComponent(
      `Olá! Encontrei o perfil da clínica ${clinicName || ""} no LivePet e gostaria de agendar uma consulta para meu pet.`
    );
    return `https://wa.me/${cleanNumber}?text=${message}`;
  };

  // Mapeia clínicas reais do banco de dados Neon
  const mappedClinics = useMemo(() => {
    const list = Array.isArray(dbClinics) ? [...dbClinics] : [];

    // Se o usuário acabou de cadastrar ou está logado em uma clínica que ainda não retornou na listagem pública da API, adiciona no topo
    const currentClinic = clinicService.getCurrentClinic();
    if (currentClinic && (currentClinic.id || currentClinic.nome)) {
      const alreadyInList = list.some(
        (c) =>
          (c.id && currentClinic.id && String(c.id) === String(currentClinic.id)) ||
          (c.email && currentClinic.email && c.email.toLowerCase() === currentClinic.email.toLowerCase()) ||
          (c.nome && currentClinic.nome && c.nome.trim().toLowerCase() === currentClinic.nome.trim().toLowerCase())
      );
      if (!alreadyInList) {
        list.unshift(currentClinic);
      }
    }

    return list.map((c) => {
      let rawServices = [];
      if (c?.servicos) {
        try {
          const parsed = typeof c.servicos === "string" ? JSON.parse(c.servicos) : c.servicos;
          if (Array.isArray(parsed)) rawServices = parsed;
        } catch {}
      }
      const services = rawServices.map(normalizeService).filter((s) => s?.name);

      let rawHours = [];
      if (c?.horarios) {
        try {
          const parsed = typeof c.horarios === "string" ? JSON.parse(c.horarios) : c.horarios;
          if (Array.isArray(parsed)) rawHours = parsed;
        } catch {}
      }
      const hours = hoursForDisplay(rawHours);

      let rawTeam = [];
      if (c?.equipe) {
        try {
          const parsed = typeof c.equipe === "string" ? JSON.parse(c.equipe) : c.equipe;
          if (Array.isArray(parsed)) rawTeam = parsed;
        } catch {}
      }
      const team = rawTeam.map(normalizeMember).filter((m) => m?.name);

      const clinicName = String(c?.nome || "Clínica Veterinária").trim();
      const initials =
        clinicName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0].toUpperCase())
          .join("") || "CV";

      return {
        id: `clinic-db-${c.id}`,
        realId: c.id,
        name: clinicName,
        city: c.endereco ? c.endereco.split("-")[1]?.trim() || c.endereco : "Brasil",
        address: c.endereco || "Endereço não informado",
        crmv: c.crmv || "CRMV não informado",
        cnpj: c.cnpj,
        phone: c.telefone || c.whatsapp || "",
        whatsapp: c.whatsapp || c.telefone || "",
        photoUrl: c.foto_url || null,
        contract: `VET-${String(c.id).padStart(4, "0")}`,
        accent: "from-emerald-600/25 to-teal-500/10",
        initials,
        description:
          c.sobre ||
          "Clínica cadastrada no LivePet.",
        services,
        hours,
        team,
      };
    });
  }, [dbClinics]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return mappedClinics;
    return mappedClinics.filter((c) => {
      const matchServices = Array.isArray(c.services) && c.services.some((s) => s.name?.toLowerCase().includes(q));
      const matchTeam = Array.isArray(c.team) && c.team.some((m) => m.name?.toLowerCase().includes(q) || (m.crmv && m.crmv.toLowerCase().includes(q)));
      return (
        c.name.toLowerCase().includes(q) ||
        c.contract.toLowerCase().includes(q) ||
        (c.city && c.city.toLowerCase().includes(q)) ||
        (c.address && c.address.toLowerCase().includes(q)) ||
        (c.description && c.description.toLowerCase().includes(q)) ||
        (c.crmv && c.crmv.toLowerCase().includes(q)) ||
        matchServices ||
        matchTeam
      );
    });
  }, [mappedClinics, query]);

  const openList = () => {
    setShowList(true);
    requestAnimationFrame(() => listRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" }));
  };

  return (
    <div className="min-h-screen bg-background">
      <main>
        <section className="gradient-soft">
          <div className="container grid items-center gap-6 py-8 lg:grid-cols-[1.15fr_1fr] lg:gap-12 lg:py-10">
            <div className="animate-fade-up">
              <span className="rounded-full bg-primary-soft px-4 py-1 text-xs font-bold uppercase tracking-[0.2em] text-primary">
                Parcerias LivePet
              </span>
              <h1 className="mt-4 font-display text-3xl font-bold leading-tight text-foreground sm:text-4xl lg:text-5xl">
                Sua clínica ou pet shop <span className="text-primary">perto de quem cuida de pet.</span>
              </h1>
              <p className="mt-3 max-w-xl text-base text-muted-foreground sm:text-lg">
                Parceiro ganha um perfil no LivePet, e o tutor chama direto no WhatsApp.
              </p>
              <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                <Button asChild size="lg" className="rounded-full font-bold shadow-soft">
                  <Link to={PARTNER_PATH}>
                    Quero ser parceiro <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <button
                  type="button"
                  onClick={openList}
                  className="min-h-[44px] text-sm font-semibold text-foreground underline-offset-4 hover:underline"
                >
                  Sou tutor, procuro uma clínica
                </button>
              </div>
            </div>
            <img
              src={vetPhoto}
              alt="Veterinário examinando um cachorro no colo"
              width="1100"
              height="825"
              className="aspect-[16/9] w-full rounded-3xl object-cover object-top shadow-card lg:aspect-[16/10]"
            />
          </div>
        </section>

        <section className="container py-8" aria-labelledby="ganhos">
          <h2 id="ganhos" className="font-display text-2xl font-bold text-foreground">
            O que você ganha
          </h2>
          <ul className="mt-4 grid gap-4 md:grid-cols-3">
            {GAINS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-bold text-foreground">{title}</h3>
                  <p className="text-sm text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="border-t border-border/60 bg-muted/30 py-8" aria-labelledby="exemplos">
          <div className="container">
            <h2 id="exemplos" className="font-display text-2xl font-bold text-foreground">
              Dois exemplos de parceria
            </h2>
            <p className="text-sm text-muted-foreground">
              Nomes e situações são ilustrativos, para mostrar como funciona.
            </p>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              {EXAMPLES.map((example) => (
                <article
                  key={example.name}
                  className="grid overflow-hidden rounded-3xl border border-border/60 bg-card shadow-card sm:grid-cols-[180px_1fr]"
                >
                  <img
                    src={example.photo}
                    alt={example.alt}
                    width="800"
                    height="600"
                    loading="lazy"
                    className="h-40 w-full object-cover sm:h-full"
                  />
                  <div className="p-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-primary">
                      Exemplo · {example.kind}
                    </p>
                    <h3 className="mt-1 font-display text-xl font-bold text-foreground">{example.name}</h3>
                    <p className="text-sm text-muted-foreground">{example.offers}</p>
                    <ul className="mt-3 space-y-1.5">
                      {example.gains.map((gain) => (
                        <li key={gain} className="flex gap-2 text-sm text-foreground">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                          {gain}
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Clínicas reais, recolhidas para a tela ficar curta */}
        <section ref={listRef} className="container scroll-mt-[var(--header-h)] py-6">
          <button
            type="button"
            aria-expanded={showList}
            aria-controls="lista-clinicas"
            onClick={() => setShowList((open) => !open)}
            className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card px-5 text-left font-bold text-foreground shadow-card"
          >
            <span>
              Clínicas cadastradas{loadingClinics ? "" : ` (${mappedClinics.length})`}
            </span>
            <ChevronDown className={`h-5 w-5 shrink-0 text-primary transition-transform ${showList ? "rotate-180" : ""}`} />
          </button>

          {showList && (
            <div id="lista-clinicas" className="mt-3">
              {mappedClinics.length > 4 && (
                <div className="relative mb-3 sm:max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="partner-search"
                    aria-label="Buscar clínica"
                    placeholder="Buscar por nome, serviço ou cidade..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
              )}

              {loadingClinics ? (
                <p className="py-4 text-center text-sm text-muted-foreground">Carregando clínicas...</p>
              ) : filtered.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  {query ? `Nenhuma clínica encontrada para "${query}".` : "Ainda não há clínicas cadastradas."}
                </p>
              ) : (
                <ul className="grid gap-2 lg:grid-cols-2">
                  {filtered.map((clinic) => {
                    const waUrl = getWhatsAppLink(clinic.whatsapp || clinic.phone, clinic.name);
                    return (
                      <li
                        key={clinic.id}
                        className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/60 bg-card p-3"
                      >
                        <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-primary text-sm font-bold text-primary-foreground">
                          {clinic.photoUrl ? (
                            <img src={clinic.photoUrl} alt="" className="h-full w-full object-cover" />
                          ) : (
                            clinic.initials
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate font-bold text-foreground">{clinic.name}</h3>
                          <p className="truncate text-xs text-muted-foreground">{clinic.address}</p>
                        </div>
                        <div className="flex w-full gap-2 sm:w-auto">
                          {waUrl && (
                            <Button asChild size="sm" className="flex-1 rounded-full">
                              <a href={waUrl} target="_blank" rel="noopener noreferrer">
                                <MessageCircle className="h-4 w-4" /> WhatsApp
                              </a>
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setActiveClinic(clinic)}
                            className="flex-1 rounded-full"
                          >
                            Ver detalhes
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="mt-3 text-xs text-muted-foreground">
                Dados informados pela própria clínica. O LivePet não confere o CRMV; consulte o conselho do seu estado.
              </p>
            </div>
          )}
        </section>
      </main>

      {/* Modal de Detalhes da Clínica */}
      <Dialog open={!!activeClinic} onOpenChange={(o) => !o && setActiveClinic(null)}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          {activeClinic && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-primary text-lg font-bold text-primary-foreground">
                    {activeClinic.photoUrl ? (
                      <img
                        src={activeClinic.photoUrl}
                        alt={activeClinic.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span>{activeClinic.initials}</span>
                    )}
                  </div>
                  <div>
                    <DialogTitle className="font-display text-2xl">
                      {activeClinic.name}
                    </DialogTitle>
                    <DialogDescription className="flex items-center gap-2 mt-0.5">
                      <span className="font-semibold text-foreground">{activeClinic.crmv}</span>
                      <span>·</span>
                      <span>{activeClinic.address}</span>
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-5 py-2">
                {/* Sobre a clínica */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                    Sobre a Clínica
                  </h4>
                  <p className="text-sm text-foreground/90 leading-relaxed bg-muted/40 p-3 rounded-2xl border border-border/60">
                    {activeClinic.description}
                  </p>
                </div>

                {/* Serviços e procedimentos */}
                {activeClinic.services.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                      Serviços & Procedimentos Cadastrados
                    </h4>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {activeClinic.services.map((srv, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between p-2.5 rounded-xl border border-border/70 bg-card text-xs"
                        >
                          <span className="font-medium text-foreground">{srv.name}</span>
                          <span className="text-muted-foreground font-mono">
                            {srv.price != null
                              ? formatPrice(srv.price)
                              : typeof srv.price === "string" && srv.price
                              ? srv.price
                              : "Sob consulta"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Horários de Atendimento */}
                {activeClinic.hours && activeClinic.hours.length > 0 && (
                  <div>
                    <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                      <Clock className="h-3.5 w-3.5 text-primary" /> Horários de Atendimento
                    </h4>
                    <div className="grid gap-1.5 sm:grid-cols-2 text-xs">
                      {activeClinic.hours.map((h) => (
                        <div
                          key={h.day}
                          className="flex items-center justify-between rounded-xl bg-muted/40 border border-border/60 px-3 py-1.5"
                        >
                          <span className="text-muted-foreground font-medium">{h.day}</span>
                          <span className="font-semibold text-foreground">{h.time}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Corpo Clínico & Profissionais */}
                {activeClinic.team && activeClinic.team.length > 0 && (
                  <div>
                    <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                      <Users className="h-3.5 w-3.5 text-primary" /> Corpo Clínico
                    </h4>
                    <div className="grid gap-2 sm:grid-cols-2 text-xs">
                      {activeClinic.team.map((m, idx) => (
                        <div
                          key={idx}
                          className="flex flex-col p-2.5 rounded-xl border border-border/70 bg-card"
                        >
                          <span className="font-semibold text-foreground">{m.name}</span>
                          <span className="text-muted-foreground text-[11px]">
                            {memberMeta(m) || "Médico Veterinário"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Informações de contato direto */}
                <div className="rounded-2xl border border-border/70 bg-card p-4 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Canais de Atendimento
                  </h4>
                  <div className="space-y-1.5 text-xs text-foreground">
                    {activeClinic.address && (
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-primary shrink-0" />
                        <span>{activeClinic.address}</span>
                      </div>
                    )}
                    {activeClinic.phone && (
                      <div className="flex items-center gap-2">
                        <Phone className="h-4 w-4 text-primary shrink-0" />
                        <span>{activeClinic.phone}</span>
                      </div>
                    )}
                    {activeClinic.whatsapp && (
                      <div className="flex items-center gap-2">
                        <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>WhatsApp: {activeClinic.whatsapp}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <DialogFooter className="flex-col sm:flex-row gap-2">
                <Button
                  variant="outline"
                  onClick={() => setActiveClinic(null)}
                  className="rounded-full w-full sm:w-auto"
                >
                  Fechar
                </Button>

                {getWhatsAppLink(activeClinic.whatsapp || activeClinic.phone, activeClinic.name) && (
                  <a
                    href={getWhatsAppLink(activeClinic.whatsapp || activeClinic.phone, activeClinic.name)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto flex-1"
                  >
                    <Button className="w-full gap-2 rounded-full">
                      <MessageCircle className="h-4 w-4" />
                      Conversar no WhatsApp
                    </Button>
                  </a>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
