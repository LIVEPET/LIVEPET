import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Camera, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";

import FormPopup from "@/components/form/FormPopup";
import { InfoTip, inputClass, linkButtonClass, primaryButtonClass } from "@/components/form/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { authService } from "@/services/api";
import { formatPhone } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { buildUpdatePayload, formFromUser, initialsFrom } from "@/components/profile/profileUtils";
import { LIMITES, UFS, profileSchema } from "@/components/profile/profileSchema";
import { preparePhoto } from "@/components/profile/profilePhoto";

const LABEL_CLASS = "text-sm font-extrabold text-foreground";

/**
 * "Seus dados" (/perfil/editar): janela que abre por cima do perfil.
 */
const EditProfile = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const outlet = useOutletContext();
  const photoInputRef = useRef(null);

  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState(() => authService.getCurrentUser());
  const [breeder, setBreeder] = useState(() => Boolean(user?.nome_canil));

  const form = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: formFromUser(user),
    mode: "onChange",
  });

  const {
    watch,
    setValue,
    setFocus,
    reset,
    trigger,
    handleSubmit,
    formState: { isValid, isDirty },
  } = form;

  // Carrega os dados mais recentes do tutor ao abrir a página
  useEffect(() => {
    let active = true;
    authService
      .getMe()
      .then((data) => {
        if (active && data) {
          setUser(data);
          if (data.nome_canil) setBreeder(true);
          reset(formFromUser(data));
          trigger();
        }
      })
      .catch((err) => {
        console.error("Erro ao carregar dados do tutor para edição:", err);
      });
    return () => {
      active = false;
    };
  }, [reset, trigger]);

  // Foco automático no campo especificado (ex.: ?campo=telefone ou state.focusField)
  useEffect(() => {
    const focusField =
      location.state?.focusField || new URLSearchParams(location.search).get("campo");
    if (focusField) {
      setTimeout(() => setFocus(focusField), 50);
    }
  }, [location, setFocus]);

  const [nome, email, fotoUrl] = watch(["nome", "email", "foto_url"]);

  const handlePhotoPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    const preview = await preparePhoto(file);
    if (preview) {
      setValue("foto_url", preview, { shouldDirty: true, shouldValidate: true });
    }
  };

  const onSubmit = async (values) => {
    setSaving(true);
    try {
      const updated = await authService.updateMe(buildUpdatePayload(values));
      setUser(updated);
      toast.success("Perfil salvo com sucesso!", { icon: <CheckCircle2 className="h-4 w-4" /> });
      outlet?.onSaved?.(updated);
      navigate("/perfil");
    } catch (err) {
      console.error("Erro ao salvar perfil:", err);
      const msg = err instanceof Error ? err.message : "Erro ao salvar";
      toast.error("Não foi possível salvar o perfil.", { description: msg });
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormPopup onClose={() => navigate("/perfil")} title="Seus dados" subtitle="Usados para falar com você.">
      <Form {...form}>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <div className="flex items-center gap-3">
            <Avatar className="h-16 w-16 ring-2 ring-primary/40">
              <AvatarImage src={fotoUrl} alt={nome} />
              <AvatarFallback className="bg-primary-soft text-lg font-bold text-primary">
                {initialsFrom(nome || email)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <button type="button" onClick={() => photoInputRef.current?.click()} className={linkButtonClass}>
                <Camera className="h-4 w-4" aria-hidden="true" />
                Trocar minha foto
              </button>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoPick}
                data-testid="foto-modal-input"
              />
              {fotoUrl !== (user?.foto_url || "") && (
                <p className="text-xs text-muted-foreground">A foto nova será salva ao salvar.</p>
              )}
            </div>
          </div>

          <FormField
            control={form.control}
            name="nome"
            render={({ field }) => (
              <FormItem className="space-y-1.5">
                <FormLabel className={LABEL_CLASS}>Nome</FormLabel>
                <FormControl>
                  <Input {...field} className={inputClass} autoComplete="name" maxLength={LIMITES.nome} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="telefone"
            render={({ field }) => (
              <FormItem className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-0.5">
                    <FormLabel className={LABEL_CLASS}>Telefone / WhatsApp</FormLabel>
                    <InfoTip label="telefone">
                      É o número que aparece para quem ler o QR Code do seu pet, para ligar para você.
                    </InfoTip>
                  </span>
                  <span className="text-xs font-semibold text-muted-foreground">aparece no QR Code</span>
                </div>
                <FormControl>
                  <Input
                    {...field}
                    className={inputClass}
                    onChange={(e) => field.onChange(formatPhone(e.target.value))}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="(63) 99999-0000"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid grid-cols-[minmax(0,1fr)_7rem] items-start gap-3">
            <FormField
              control={form.control}
              name="cidade"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className={LABEL_CLASS}>Cidade</FormLabel>
                  <FormControl>
                    <Input {...field} className={inputClass} placeholder="Ex.: Palmas" maxLength={LIMITES.cidade} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="estado"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className={LABEL_CLASS}>Estado</FormLabel>
                  <FormControl>
                    <select {...field} className={cn(inputClass, "w-full border-input bg-background px-3")}>
                      <option value="">UF</option>
                      {field.value && !UFS.includes(field.value) && (
                        <option value={field.value}>{field.value}</option>
                      )}
                      {UFS.map((uf) => (
                        <option key={uf} value={uf}>
                          {uf}
                        </option>
                      ))}
                    </select>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {breeder ? (
            <FormField
              control={form.control}
              name="nome_canil"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <FormLabel className={LABEL_CLASS}>Nome do canil ou gatil</FormLabel>
                    <span className="text-xs font-semibold text-muted-foreground">opcional</span>
                  </div>
                  <FormControl>
                    <Input {...field} className={inputClass} maxLength={LIMITES.nome_canil} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : (
            <button type="button" className={linkButtonClass} onClick={() => setBreeder(true)}>
              + Sou criador (nome do canil)
            </button>
          )}

          <Button type="submit" disabled={saving || !isValid} className={primaryButtonClass}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {saving ? "Salvando..." : "Salvar"}
          </Button>
        </form>
      </Form>
    </FormPopup>
  );
};

export default EditProfile;
