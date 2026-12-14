import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  PawPrint,
  Camera,
  Dog,
  Heart,
  Weight as WeightIcon,
  Ruler,
  Tag,
  Activity,
  Loader2,
  X,
  CheckCircle2,
  Phone,
  Calendar,
  Stethoscope,
  Cpu,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { authService, petsService } from "@/services/api";
import { compressImage } from "@/lib/image";
import { loadPetExtras, savePetExtras } from "@/lib/petExtras";

export const petSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome do pet").max(60),
  species: z.string().trim().min(1, "Selecione a espécie").max(40),
  breed: z.string().trim().max(60).optional().or(z.literal("")),
  microchip: z
    .string()
    .trim()
    .max(50, "Microchip deve ter no máximo 50 caracteres")
    .optional()
    .or(z.literal("")),
  data_nascimento: z.string().optional().or(z.literal("")),
  // zod 4: o antigo `errorMap` foi substituído por `error`. Sem isso a tela
  // mostraria a mensagem padrão em inglês no lugar do texto abaixo.
  size: z.enum(["Pequeno", "Médio", "Grande"], {
    error: () => "Selecione o porte",
  }),
  gender: z.enum(["Macho", "Fêmea"], {
    error: () => "Selecione o sexo",
  }),
  tutorPhone: z
    .string()
    .trim()
    .min(1, "Informe o telefone do tutor")
    .refine((v) => [10, 11].includes(v.replace(/\D/g, "").length), {
      message: "Telefone inválido. Use DDD + número, ex.: (62) 91234-5678",
    }),
  allergies: z.string().trim().max(500, "Máximo de 500 caracteres").optional().or(z.literal("")),
  weight: z
    .string()
    .trim()
    .optional()
    .refine(
      (v) =>
        !v ||
        (!isNaN(Number(v.replace(",", "."))) &&
          Number(v.replace(",", ".")) > 0),
      {
        message: "Peso inválido",
      },
    ),
});

const SPECIES = ["Cachorro", "Gato", "Ave", "Roedor", "Réptil", "Outro"];

// Máscara de telefone brasileiro: (62) 91234-5678 ou (62) 1234-5678
const formatPhone = (value) => {
  const d = value.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};

const PetRegister = () => {
  const navigate = useNavigate();
  const { id: paramId } = useParams();
  const [searchParams] = useSearchParams();
  const editId = paramId || searchParams.get("id") || searchParams.get("edit");
  const isEditing = Boolean(editId);
  const fileInputRef = useRef(null);

  const [userId, setUserId] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadingPet, setLoadingPet] = useState(isEditing);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");

  const [form, setForm] = useState({
    name: "",
    species: "Cachorro",
    breed: "",
    microchip: "",
    data_nascimento: "",
    size: "",
    gender: "",
    weight: "",
    tutorPhone: "",
    allergies: "",
  });
  const [errors, setErrors] = useState({});
  // O que já está gravado, para trocar só o que mudou
  const savedExtras = useRef(undefined);
  const [speciesOptions, setSpeciesOptions] = useState(SPECIES);

  // Carrega dados do pet quando estiver em modo edição
  useEffect(() => {
    if (!editId) return;
    let isMounted = true;
    setLoadingPet(true);
    petsService
      .get(editId)
      .then((pet) => {
        if (!isMounted || !pet) return;
        const extras = loadPetExtras(pet);
        savedExtras.current = extras;
        setForm((prev) => ({
          ...prev,
          name: pet.nome || "",
          species: pet.especie || "Cachorro",
          breed: pet.raca || "",
          microchip: pet.microchip || "",
          data_nascimento: pet.data_nascimento || "",
          size: pet.porte || "Médio",
          gender: pet.sexo || "Macho",
          weight: pet.peso ? String(pet.peso) : "",
          tutorPhone: extras.phone ? formatPhone(extras.phone) : prev.tutorPhone,
          allergies: extras.allergies,
        }));
        if (pet.foto_url) {
          setPhotoPreview(pet.foto_url);
        }
      })
      .catch((err) => {
        console.error("Erro ao carregar dados do pet para edição:", err);
        toast.error("Não foi possível carregar os dados do pet para edição.");
      })
      .finally(() => {
        if (isMounted) setLoadingPet(false);
      });
    return () => {
      isMounted = false;
    };
  }, [editId]);

  // Sincroniza espécies cadastradas no banco de dados
  useEffect(() => {
    let isMounted = true;
    petsService
      .getSpecies()
      .then((data) => {
        if (isMounted && Array.isArray(data) && data.length > 0) {
          setSpeciesOptions(data);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const user = authService.getCurrentUser();
    if (!authService.isAuthenticated() || !user) {
      toast.error("Você precisa estar logado para cadastrar um pet.");
      navigate("/login");
      return;
    }
    setUserId(user.id);
    setCheckingAuth(false);

    const unsubscribe = authService.onAuthStateChange((newUser) => {
      if (!newUser) {
        toast.error("Sessão expirada. Faça login novamente.");
        navigate("/login");
      } else {
        setUserId(newUser.id);
      }
    });
    return unsubscribe;
  }, [navigate]);

  const handlePhoto = async (file) => {
    if (!file) {
      setPhotoFile(null);
      setPhotoPreview("");
      return;
    }
    if (!file.type.startsWith("image/")) {
      toast.error("Selecione um arquivo de imagem.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 10MB.");
      return;
    }
    setPhotoFile(file);
    try {
      let compressed = await compressImage(file, 600, 600, 0.75);
      if (!compressed) {
        compressed = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target?.result);
          reader.onerror = () => resolve("");
          reader.readAsDataURL(file);
        });
      }
      setPhotoPreview(compressed || URL.createObjectURL(file));
    } catch (err) {
      console.error("Erro ao comprimir foto:", err);
      const reader = new FileReader();
      reader.onload = (e) => setPhotoPreview(e.target?.result);
      reader.readAsDataURL(file);
    }
  };

  const reset = () => {
    setForm({
      name: "",
      species: "Cachorro",
      breed: "",
      microchip: "",
      data_nascimento: "",
      size: "",
      gender: "",
      weight: "",
      tutorPhone: "",
      allergies: "",
    });
    setPhotoFile(null);
    setPhotoPreview("");
    setErrors({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!userId) {
      toast.error("Sessão expirada. Faça login novamente.");
      navigate("/login");
      return;
    }

    const parsed = petSchema.safeParse(form);
    if (!parsed.success) {
      const fieldErrors = {};
      // zod 4: `error.errors` foi removido e virou `error.issues`.
      parsed.error.issues.forEach((err) => {
        if (err.path[0]) fieldErrors[err.path[0]] = err.message;
      });
      setErrors(fieldErrors);
      toast.error("Verifique os campos obrigatórios.");
      return;
    }
    setErrors({});
    setSaving(true);

    try {
      let foto_url = null;
      if (
        photoPreview &&
        (photoPreview.startsWith("data:image/") ||
          photoPreview.startsWith("http"))
      ) {
        foto_url = photoPreview;
      } else if (photoFile) {
        // Fallback garantido se a foto foi selecionada mas photoPreview era blob ou atrasou
        foto_url = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target?.result);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(photoFile);
        });
      }

      const payload = {
        nome: parsed.data.name,
        especie: parsed.data.species,
        raca: parsed.data.breed || null,
        data_nascimento: form.data_nascimento || null,
        porte: parsed.data.size,
        sexo: parsed.data.gender,
        peso: parsed.data.weight
          ? Number(parsed.data.weight.replace(",", "."))
          : null,
        foto_url,
        microchip: parsed.data.microchip?.trim() || null,
      };

      const saved = isEditing
        ? await petsService.update(editId, payload)
        : await petsService.create(payload);
      const failed = await savePetExtras(
        isEditing ? editId : saved?.id,
        { phone: parsed.data.tutorPhone, allergies: parsed.data.allergies || "" },
        savedExtras.current,
      );

      if (failed.length) {
        toast.warning(`${parsed.data.name} foi salvo, mas faltou gravar: ${failed.join(" e ")}.`, {
          description: "Abra a edição do pet e salve de novo.",
        });
      } else if (isEditing) {
        toast.success(`${parsed.data.name} foi atualizado(a) com sucesso!`, {
          description: "Dados do pet salvos com sucesso!",
          icon: <CheckCircle2 className="h-4 w-4" />,
        });
      } else {
        toast.success(`${parsed.data.name} foi cadastrado(a) com sucesso!`, {
          description: "Pet adicionado com sucesso ao seu perfil!",
          icon: <CheckCircle2 className="h-4 w-4" />,
        });
      }
      reset();
      setTimeout(() => navigate("/pets"), 900);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao salvar";
      toast.error(isEditing ? "Não foi possível atualizar o pet." : "Não foi possível cadastrar o pet.", { description: msg });
    } finally {
      setSaving(false);
    }
  };

  if (checkingAuth || loadingPet) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-secondary via-background to-primary-soft">
      <main className="container py-10">
        <div className="mb-8">
          <Link
            to="/pets"
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" /> Voltar para Meus Pets
          </Link>
          <div className="mt-3 flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl gradient-primary text-primary-foreground shadow-soft">
              <PawPrint className="h-6 w-6" />
            </span>
            <div>
              <h1 className="font-display text-3xl font-bold text-foreground sm:text-4xl">
                {isEditing ? `Editar ${form.name || "pet"}` : "Cadastrar novo pet"}
              </h1>
              <p className="text-muted-foreground">
                {isEditing
                  ? "Atualize as informações do seu animal abaixo. Campos com * são obrigatórios."
                  : "Preencha as informações abaixo. Campos com * são obrigatórios."}
              </p>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]"
        >
          {/* PHOTO CARD */}
          <Card className="border-border/60 p-6 shadow-card">
            <SectionTitle icon={Camera} title="Foto do pet" />
            <div className="mt-4">
              {photoPreview ? (
                <div className="relative overflow-hidden rounded-2xl">
                  <img
                    src={photoPreview}
                    alt="Pré-visualização"
                    className="aspect-square w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handlePhoto(null)}
                    className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-background/90 text-foreground shadow-soft hover:bg-destructive hover:text-destructive-foreground"
                    aria-label="Remover foto"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex aspect-square w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-secondary/40 p-6 text-center text-muted-foreground transition-smooth hover:border-primary hover:bg-primary-soft/40 hover:text-primary"
                >
                  <Camera className="mb-3 h-10 w-10" />
                  <p className="text-sm font-semibold">Adicionar foto</p>
                  <p className="text-xs">JPG ou PNG, até 10MB</p>
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handlePhoto(e.target.files?.[0] ?? null)}
              />

              {photoPreview && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3 w-full rounded-full"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Trocar foto
                </Button>
              )}
            </div>
          </Card>

          {/* FIELDS */}
          <div className="space-y-6">
            <Card className="border-border/60 p-6 shadow-card sm:p-8">
              <SectionTitle icon={Tag} title="Identificação" />
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field id="pet-nome" label="Nome do pet *" error={errors.name} icon={Heart}>
                  <Input
                    id="pet-nome"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Ex.: Thor"
                    maxLength={60}
                  />
                </Field>
                <Field id="pet-especie" label="Espécie *" error={errors.species} icon={Dog}>
                  <Select
                    value={form.species}
                    onValueChange={(v) => setForm({ ...form, species: v })}
                  >
                    <SelectTrigger id="pet-especie">
                      <SelectValue placeholder="Selecione a espécie" />
                    </SelectTrigger>
                    <SelectContent>
                      {speciesOptions.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field id="pet-raca" label="Raça" error={errors.breed} icon={PawPrint}>
                  <Input
                    id="pet-raca"
                    value={form.breed}
                    onChange={(e) =>
                      setForm({ ...form, breed: e.target.value })
                    }
                    placeholder="Ex.: Golden Retriever"
                    maxLength={60}
                  />
                </Field>
                <Field id="pet-sexo" label="Sexo *" error={errors.gender}>
                  <Select
                    value={form.gender}
                    onValueChange={(v) => setForm({ ...form, gender: v })}
                  >
                    <SelectTrigger id="pet-sexo">
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Macho">Macho</SelectItem>
                      <SelectItem value="Fêmea">Fêmea</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field
                  id="pet-microchip"
                  label="Microchip (opcional)"
                  error={errors.microchip}
                  icon={Cpu}
                >
                  <Input
                    id="pet-microchip"
                    value={form.microchip}
                    onChange={(e) =>
                      setForm({ ...form, microchip: e.target.value })
                    }
                    placeholder="Ex.: 981098109810981"
                    maxLength={50}
                  />
                </Field>
              </div>
            </Card>

            <Card className="border-border/60 p-6 shadow-card sm:p-8">
              <SectionTitle icon={Activity} title="Características físicas" />
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field id="pet-nascimento" label="Data de nascimento" error={errors.data_nascimento} icon={Calendar}>
                  <Input
                    id="pet-nascimento"
                    type="date"
                    value={form.data_nascimento}
                    max={new Date().toISOString().split("T")[0]}
                    onChange={(e) =>
                      setForm({ ...form, data_nascimento: e.target.value })
                    }
                  />
                </Field>
                <Field id="pet-porte" label="Porte *" error={errors.size} icon={Ruler}>
                  <Select
                    value={form.size}
                    onValueChange={(v) => setForm({ ...form, size: v })}
                  >
                    <SelectTrigger id="pet-porte">
                      <SelectValue placeholder="Selecione o porte" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Pequeno">Pequeno</SelectItem>
                      <SelectItem value="Médio">Médio</SelectItem>
                      <SelectItem value="Grande">Grande</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field
                  id="pet-peso"
                  label="Peso (kg)"
                  error={errors.weight}
                  icon={WeightIcon}
                >
                  <Input
                    id="pet-peso"
                    value={form.weight}
                    onChange={(e) =>
                      setForm({ ...form, weight: e.target.value })
                    }
                    placeholder="Ex.: 12.5"
                    inputMode="decimal"
                  />
                </Field>
              </div>
            </Card>

            <Card className="border-border/60 p-6 shadow-card sm:p-8">
              <SectionTitle icon={Phone} title="Contato do tutor" />
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field id="pet-telefone" label="Telefone do tutor (emergência) *" error={errors.tutorPhone} icon={Phone}>
                  <Input
                    id="pet-telefone"
                    value={form.tutorPhone}
                    onChange={(e) => setForm({ ...form, tutorPhone: formatPhone(e.target.value) })}
                    placeholder="(62) 91234-5678"
                    inputMode="tel"
                    maxLength={15}
                  />
                  <p className="text-xs text-muted-foreground">Aparece para quem escanear o QR Code do pet.</p>
                </Field>
              </div>
            </Card>

            <Card className="border-border/60 p-6 shadow-card sm:p-8">
              <SectionTitle icon={Stethoscope} title="Saúde e cuidados" />
              <div className="mt-4">
                <Field
                  id="pet-alergias"
                  label="Alergias / Cuidados médicos"
                  counter={`${(form.allergies || "").length}/500`}
                  error={errors.allergies}
                  icon={Stethoscope}
                >
                  <Textarea
                    id="pet-alergias"
                    value={form.allergies}
                    onChange={(e) => setForm({ ...form, allergies: e.target.value.slice(0, 500) })}
                    placeholder="Ex.: alérgico a frango, toma medicação diária, evitar ração X..."
                    rows={4}
                    maxLength={500}
                  />
                  <p className="text-xs text-muted-foreground">Aparece para quem escanear o QR Code do pet.</p>
                </Field>
              </div>
            </Card>

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px] rounded-full"
                onClick={() => navigate("/pets")}
                disabled={saving}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                className="min-h-[44px] rounded-full gradient-primary px-8 text-primary-foreground shadow-soft hover:shadow-glow"
                disabled={saving}
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> {isEditing ? "Salvando..." : "Cadastrando..."}
                  </>
                ) : (
                  <>{isEditing ? "Salvar alterações" : "Salvar Cadastro"}</>
                )}
              </Button>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
};

const SectionTitle = ({ icon: Icon, title }) => (
  <div className="flex items-center gap-2">
    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
      <Icon className="h-4 w-4" />
    </span>
    <h2 className="font-display text-lg font-bold text-foreground">{title}</h2>
  </div>
);

const Field = ({ id, label, counter, error, icon: Icon, children }) => (
  <div className="space-y-1.5 [&_button[role=combobox]]:h-11 [&_input]:h-11">
    <div className="flex items-center justify-between">
      <Label
        htmlFor={id}
        className="flex items-center gap-1.5 text-sm font-semibold text-foreground"
      >
        {Icon && <Icon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />}
        {label}
      </Label>
      {counter && <span className="text-[11px] text-muted-foreground">{counter}</span>}
    </div>
    {children}
    {error && <p className="text-xs font-medium text-destructive">{error}</p>}
  </div>
);

export default PetRegister;