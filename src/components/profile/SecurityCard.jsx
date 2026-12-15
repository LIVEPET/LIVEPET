import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PasswordInput, primaryButtonClass } from "@/components/form/fields";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { authService } from "@/services/api";
import { passwordSchema } from "./profileSchema";

const VAZIO = { senhaAtual: "", senha: "" };

// Formulário de troca de senha (janela do cartão "Minha conta"): troca pelo PUT /api/v1/auth/me (#156).
// Antes de salvar, a senha atual é conferida na API (#176): só quem a conhece troca a senha.
// As senhas só existem no estado do formulário: não vão para console, localStorage nem URL.
const SecurityCard = ({ email, onDone }) => {
  const [salvando, setSalvando] = useState(false);
  const form = useForm({ resolver: zodResolver(passwordSchema), defaultValues: VAZIO, mode: "onChange" });

  const onSubmit = async ({ senhaAtual, senha }) => {
    setSalvando(true);
    try {
      const confere = await authService.verifyPassword({ email, senha: senhaAtual });
      if (!confere) {
        form.setError("senhaAtual", { type: "manual", message: "Senha atual incorreta" });
        return;
      }
      await authService.updateMe({ senha, senha_atual: senhaAtual });
      form.reset(VAZIO);
      toast.success("Senha alterada com sucesso!");
      onDone?.();
    } catch (err) {
      // Só a mensagem do servidor; o objeto da requisição (com a senha) nunca é registrado.
      const detalhe = err instanceof Error ? err.message : undefined;
      toast.error("Não foi possível alterar a senha.", { description: detalhe });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormField
          control={form.control}
          name="senhaAtual"
          render={({ field }) => (
            <FormItem className="space-y-1.5">
              <FormLabel className="text-sm font-extrabold">Senha atual</FormLabel>
              <FormControl>
                <PasswordInput {...field} autoComplete="current-password" maxLength={100} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="senha"
          render={({ field }) => (
            <FormItem className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <FormLabel className="text-sm font-extrabold">Senha nova</FormLabel>
                <span className="text-xs font-semibold text-muted-foreground">Mínimo 6, com letra e número</span>
              </div>
              <FormControl>
                <PasswordInput {...field} autoComplete="new-password" maxLength={100} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" disabled={salvando || !form.formState.isValid} className={primaryButtonClass}>
          {salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {salvando ? "Salvando..." : "Trocar senha"}
        </Button>
      </form>
    </Form>
  );
};

export default SecurityCard;
