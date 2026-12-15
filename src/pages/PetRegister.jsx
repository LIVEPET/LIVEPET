import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useOutletContext, useParams, useSearchParams } from "react-router-dom";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import fotoCadastro from "@/assets/pedigree-adulto-filhote.webp";
import FormPopup from "@/components/form/FormPopup";
import {
  Chips,
  InfoTip,
  PopupField,
  inputClass,
  linkButtonClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/form/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authService, petsService } from "@/services/api";
import { compressImage } from "@/lib/image";
import { loadPetExtras } from "@/lib/petExtras";
import { formatPhone } from "@/lib/phone";
import { getPetPhoto } from "@/lib/petPlaceholder";

// Só o que ajuda a cuidar do pet. Porte e peso ficam de fora: quem mede é o veterinário.
export const petSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome do pet").max(60),
  species: z.string().trim().min(1, "Selecione a espécie").max(40),
  breed: z.string().trim().max(60).optional().or(z.literal("")),
  color: z.string().trim().max(80).optional().or(z.literal("")),
  microchip: z
    .string()
    .trim()
    .max(50, "Microchip deve ter no máximo 50 caracteres")
    .optional()
    .or(z.literal("")),
  data_nascimento: z.string().optional().or(z.literal("")),
  // zod 4: o antigo `errorMap` foi substituído por `error`. Sem isso a tela
  // mostraria a mensagem padrão em inglês no lugar do texto abaixo.
  gender: z.enum(["Macho", "Fêmea"], {
    error: () => "Selecione o sexo",
  }),
  // Vazio quando o tutor já tem telefone no perfil; a tela exige quando ele não tem.
  tutorPhone: z
    .string()
    .trim()
    .refine((v) => !v || [10, 11].includes(v.replace(/\D/g, "").length), {
      message: "Telefone inválido. Use DDD + número, ex.: (62) 91234-5678",
    })
    .optional(),
});

const SPECIES = ["Cachorro", "Gato", "Ave", "Roedor", "Réptil", "Outro"];
// "Cão" e "Cachorro" são o mesmo bicho: aparece uma opção só.
const sameSpecies = (name) => (name === "Cão" ? "Cachorro" : name);
const speciesList = (extra) => [...new Set([...SPECIES.slice(0, -1), ...extra.map(sameSpecies), "Outro"])];
const BIRTH_SOURCE = "Resolução CFMV 1.321/2020, art. 3º, VI · Decreto 12.439/2025, art. 9º";
const COLOR_SOURCE = "Resolução CFMV 1.321/2020, art. 3º, VI";

const EMPTY = {
  name: "",
  species: "Cachorro",
  breed: "",
  color: "",
  microchip: "",
  data_nascimento: "",
  gender: "",
  tutorPhone: "",
};

const article = (gender) => (gender === "Fêmea" ? "a" : "o");

const readAsDataURL = (file) =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target?.result || "");
    reader.onerror = () => resolve("");
    reader.readAsDataURL(file);
  });

const fieldErrorsOf = (parsed) =>
  Object.fromEntries((parsed.error?.issues || []).map((issue) => [issue.path[0], issue.message]));

// Cadastro em 2 passos; edição em uma janela só. Abre por cima de "Meus pets".
const PetForm = ({ editId }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const outlet = useOutletContext();
  const isEditing = Boolean(editId);
  const fileInputRef = useRef(null);

  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [loadingPet, setLoadingPet] = useState(isEditing);
  const [photo, setPhoto] = useState("");
  const [photoChanged, setPhotoChanged] = useState(false);
  const [askPhone, setAskPhone] = useState(() => !authService.getCurrentUser()?.telefone);
  const [monthOnly, setMonthOnly] = useState(false);
  const [showExtras, setShowExtras] = useState(Boolean(location.state?.extras));
  const [created, setCreated] = useState(null);
  const [speciesOptions, setSpeciesOptions] = useState(SPECIES);

  const set = (field) => (value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  useEffect(() => {
    if (!authService.isAuthenticated() || !authService.getCurrentUser()) {
      toast.error("Você precisa estar logado para cadastrar um pet.");
      navigate("/login");
      return undefined;
    }
    let mounted = true;
    // O telefone guardado no aparelho pode estar velho: confere no servidor.
    authService
      .getMe?.()
      ?.then((user) => mounted && user && setAskPhone(!user.telefone))
      .catch(() => {});
    const unsubscribe = authService.onAuthStateChange?.((user) => {
      if (!user) {
        toast.error("Sessão expirada. Faça login novamente.");
        navigate("/login");
      }
    });
    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, [navigate]);

  useEffect(() => {
    if (!editId) return undefined;
    let mounted = true;
    petsService
      .get(editId)
      .then((pet) => {
        if (!mounted || !pet) return;
        const oldPhone = loadPetExtras(pet).phone;
        setForm({
          name: pet.nome || "",
          species: sameSpecies(pet.especie || "Cachorro"),
          breed: pet.raca || "",
          color: pet.cor || "",
          microchip: pet.microchip || "",
          data_nascimento: (pet.data_nascimento || "").split("T")[0],
          gender: pet.sexo || "",
          tutorPhone: oldPhone ? formatPhone(oldPhone) : "",
        });
        setPhoto(pet.foto_url || "");
        if (pet.microchip) setShowExtras(true);
      })
      .catch((err) => {
        console.error("Erro ao carregar dados do pet para edição:", err);
        toast.error("Não foi possível carregar os dados do pet para edição.");
        navigate("/pets");
      })
      .finally(() => mounted && setLoadingPet(false));
    return () => {
      mounted = false;
    };
  }, [editId, navigate]);

  useEffect(() => {
    let mounted = true;
    petsService
      .getSpecies?.()
      ?.then((data) => mounted && Array.isArray(data) && data.length > 0 && setSpeciesOptions(speciesList(data)))
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const handlePhoto = async (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Selecione um arquivo de imagem.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 10MB.");
      return;
    }
    let data = "";
    try {
      data = await compressImage(file, 600, 600, 0.75);
    } catch (err) {
      console.error("Erro ao comprimir foto:", err);
    }
    data = data || (await readAsDataURL(file));
    if (!data) {
      toast.error("Não foi possível abrir essa foto.");
      return;
    }
    setPhoto(data);
    setPhotoChanged(true);
  };

  const removePhoto = () => {
    setPhoto("");
    setPhotoChanged(true);
  };

  const close = () => {
    const id = editId || created?.id;
    navigate(id ? `/pets?pet=${id}` : "/pets");
  };

  const goNext = (e) => {
    e.preventDefault();
    const { name, species } = fieldErrorsOf(petSchema.safeParse(form));
    if (name || species) {
      setErrors({ name, species });
      return;
    }
    setErrors({});
    setStep(2);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const parsed = petSchema.safeParse(form);
    const found = fieldErrorsOf(parsed);
    if (askPhone && !isEditing && !form.tutorPhone.trim()) found.tutorPhone = "Informe o telefone do tutor";
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    setSaving(true);

    // Porte e peso não vão no envio: o que já estiver gravado continua.
    const payload = {
      nome: parsed.data.name,
      especie: parsed.data.species,
      raca: parsed.data.breed || null,
      cor: parsed.data.color || null,
      sexo: parsed.data.gender,
      data_nascimento: form.data_nascimento || null,
      microchip: parsed.data.microchip || null,
      ...(!isEditing || photoChanged ? { foto_url: photo || null } : {}),
    };

    try {
      const saved = isEditing
        ? await petsService.update(editId, payload)
        : await petsService.create(payload);

      // O telefone fica no perfil: é ele que aparece para quem lê o QR Code.
      let phoneFailed = false;
      if (askPhone && parsed.data.tutorPhone) {
        try {
          await authService.updateMe({ telefone: formatPhone(parsed.data.tutorPhone) });
          setAskPhone(false);
        } catch {
          phoneFailed = true;
          toast.warning(`${payload.nome} foi salvo, mas o telefone não.`, {
            description: "Adicione o telefone em Editar perfil.",
          });
        }
      }
      outlet?.reload?.();

      if (isEditing) {
        if (!phoneFailed) toast.success(`Dados de ${payload.nome} salvos.`);
        navigate(`/pets?pet=${editId}`);
      } else {
        setCreated({ id: saved?.id, nome: payload.nome, sexo: payload.sexo, foto: photo });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao salvar";
      toast.error(isEditing ? "Não foi possível atualizar o pet." : "Não foi possível cadastrar o pet.", {
        description: msg,
      });
    } finally {
      setSaving(false);
    }
  };

  const another = () => {
    setForm(EMPTY);
    setErrors({});
    setPhoto("");
    setPhotoChanged(false);
    setMonthOnly(false);
    setCreated(null);
    setStep(1);
  };

  const name = form.name.trim() || "seu pet";
  const options = speciesOptions.includes(form.species) ? speciesOptions : [...speciesOptions, form.species];

  const speciesField = (
    <Chips label="Que bichinho é?" options={options} value={form.species} onChange={set("species")} error={errors.species} />
  );

  const nameField = (
    <PopupField id="pet-nome" label="Como ele se chama?" error={errors.name}>
      <Input
        id="pet-nome"
        className={inputClass}
        value={form.name}
        onChange={(e) => set("name")(e.target.value)}
        placeholder="Ex.: Thor"
        maxLength={60}
        aria-invalid={Boolean(errors.name)}
      />
    </PopupField>
  );

  const photoField = (
    <div className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-primary/30 p-2.5">
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 text-left text-sm font-extrabold text-primary"
      >
        {photo ? (
          <img src={photo} alt="Pré-visualização" className="h-14 w-14 shrink-0 rounded-2xl object-cover" />
        ) : (
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary-soft">
            <Camera className="h-6 w-6" aria-hidden="true" />
          </span>
        )}
        <span>{photo ? "Trocar foto" : "Colocar uma foto (se quiser)"}</span>
      </button>
      {photo && (
        <button type="button" onClick={removePhoto} className={linkButtonClass}>
          Remover foto
        </button>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        data-testid="pet-foto-input"
        onChange={(e) => {
          handlePhoto(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );

  const today = new Date().toLocaleDateString("sv-SE");
  const detailFields = (
    <>
      <Chips label="Sexo" options={["Macho", "Fêmea"]} value={form.gender} onChange={set("gender")} error={errors.gender} />

      <PopupField
        id="pet-nascimento"
        label="Quando nasceu?"
        hint="opcional"
        info={
          <InfoTip label="nascimento" source={BIRTH_SOURCE}>
            A idade, certa ou aproximada, é um dos dados que identificam o animal nos documentos do veterinário.
          </InfoTip>
        }
      >
        <Input
          id="pet-nascimento"
          className={inputClass}
          type={monthOnly ? "month" : "date"}
          value={monthOnly ? form.data_nascimento.slice(0, 7) : form.data_nascimento}
          max={monthOnly ? today.slice(0, 7) : today}
          // Sem o dia, guardamos o dia 1º do mês escolhido.
          onChange={(e) =>
            set("data_nascimento")(monthOnly && e.target.value ? `${e.target.value}-01` : e.target.value)
          }
        />
        <button type="button" className={linkButtonClass} aria-pressed={monthOnly} onClick={() => setMonthOnly((v) => !v)}>
          {monthOnly ? "Sei o dia" : "Não sei o dia"}
        </button>
      </PopupField>

      <PopupField id="pet-raca" label="Raça" hint="opcional">
        <Input
          id="pet-raca"
          className={inputClass}
          value={form.breed}
          onChange={(e) => set("breed")(e.target.value)}
          placeholder="Sem raça definida"
          maxLength={60}
        />
      </PopupField>

      <PopupField
        id="pet-cor"
        label="Cor"
        hint="opcional"
        info={
          <InfoTip label="cor" source={COLOR_SOURCE}>
            A cor da pelagem ou da plumagem é um dos dados que identificam o animal nos documentos do veterinário.
          </InfoTip>
        }
      >
        <Input
          id="pet-cor"
          className={inputClass}
          value={form.color}
          onChange={(e) => set("color")(e.target.value)}
          placeholder="Ex.: preta e branca"
          maxLength={80}
        />
      </PopupField>

      {askPhone && (
        <PopupField
          id="pet-telefone"
          label={`Seu telefone, caso ${name} se perca`}
          hint="só na 1ª vez"
          error={errors.tutorPhone}
          info={
            <InfoTip label="telefone">
              É o número que aparece para quem ler o QR Code, para ligar para você. Fica no seu perfil.
            </InfoTip>
          }
        >
          <Input
            id="pet-telefone"
            className={inputClass}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={form.tutorPhone}
            onChange={(e) => set("tutorPhone")(formatPhone(e.target.value))}
            placeholder="(62) 90000-0000"
            maxLength={15}
            aria-invalid={Boolean(errors.tutorPhone)}
          />
        </PopupField>
      )}
    </>
  );

  const submitButton = (label) => (
    <Button type="submit" disabled={saving} className={primaryButtonClass}>
      {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
      {saving ? "Salvando..." : label}
    </Button>
  );

  if (created) {
    const art = article(created.sexo);
    return (
      <FormPopup
        onClose={close}
        title={`${art.toUpperCase()} ${created.nome} chegou!`}
        subtitle={`O Cartão Animal ${art === "a" ? "dela" : "dele"} já está pronto.`}
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <img
            src={getPetPhoto(created.foto)}
            alt={`Foto de ${created.nome}`}
            className="h-32 w-32 rounded-full border-[6px] border-yellow object-cover"
          />
          <p className="text-sm text-muted-foreground">O resto você completa quando quiser.</p>
          <Button asChild className={primaryButtonClass}>
            <Link to={`/cartao?id=${created.id}`}>Ver o Cartão Animal</Link>
          </Button>
          <Button type="button" variant="outline" className={secondaryButtonClass} onClick={another}>
            Cadastrar outro pet
          </Button>
          <Link to={`/pets/${created.id}/editar`} state={{ extras: true }} className={linkButtonClass}>
            + Microchip e mais dados
          </Link>
        </div>
      </FormPopup>
    );
  }

  if (isEditing) {
    return (
      <FormPopup onClose={close} title={`Editar ${form.name || "pet"}`} subtitle="Só o que ajuda a cuidar do seu pet.">
        {loadingPet ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Carregando" />
          </div>
        ) : (
          <form noValidate onSubmit={handleSubmit} className="space-y-4">
            {speciesField}
            {nameField}
            {photoField}
            {detailFields}
            {showExtras ? (
              <PopupField id="pet-microchip" label="Microchip" hint="opcional" error={errors.microchip}>
                <Input
                  id="pet-microchip"
                  className={inputClass}
                  value={form.microchip}
                  onChange={(e) => set("microchip")(e.target.value)}
                  placeholder="Número do microchip"
                  maxLength={50}
                />
              </PopupField>
            ) : (
              <button type="button" className={linkButtonClass} onClick={() => setShowExtras(true)}>
                + Microchip e mais dados
              </button>
            )}
            {submitButton("Salvar")}
          </form>
        )}
      </FormPopup>
    );
  }

  return (
    <FormPopup
      onClose={close}
      step={step}
      steps={2}
      title={step === 1 ? "Vamos conhecer seu pet" : `Como é ${name}?`}
      subtitle={step === 1 ? "Leva menos de um minuto." : "Só o que ajuda no cuidado."}
      aside={
        step === 1 ? (
          <>
            <img
              src={fotoCadastro}
              alt="Filhote em cima de um cachorro adulto"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <p className="absolute inset-x-4 bottom-4 rounded-2xl superficie-clara bg-white/95 p-3.5 text-sm font-extrabold text-foreground">
              Com o pet cadastrado, você já tem o Cartão Animal e os lembretes.
            </p>
          </>
        ) : undefined
      }
    >
      {step === 1 ? (
        <form key="passo-1" noValidate onSubmit={goNext} className="space-y-4">
          {speciesField}
          {nameField}
          {photoField}
          <Button type="submit" className={primaryButtonClass}>
            Continuar
          </Button>
        </form>
      ) : (
        <form key="passo-2" noValidate onSubmit={handleSubmit} className="space-y-4">
          {detailFields}
          {submitButton(`Cadastrar ${name}`)}
          <div className="text-center">
            <button type="button" className={linkButtonClass} onClick={() => setStep(1)}>
              Voltar
            </button>
          </div>
        </form>
      )}
    </FormPopup>
  );
};

const PetRegister = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const editId = id || searchParams.get("id") || searchParams.get("edit");
  // A chave remonta o formulário ao passar do cadastro para a edição.
  return <PetForm key={editId || "novo"} editId={editId} />;
};

export default PetRegister;
