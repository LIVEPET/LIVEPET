import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { authService } from "@/services/api";
import { passwordSchema } from "./profileSchema";

const VAZIO = { senhaAtual: "", senha: "", confirmacao: "" };

// Formulário de troca de senha (cartão "Minha conta"): troca de senha pelo PUT /api/v1/auth/me (#156).
// Antes de salvar, a senha atual é conferida na API (#176): só quem a conhece troca a senha.
// As senhas só existem no estado do formulário: não vão para console, localStorage nem URL.
const SecurityCard = ({ email }) => {
  const [mostrar, setMostrar] = useState(false);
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
      setMostrar(false);
      toast.success("Senha alterada com sucesso!");
    } catch (err) {
      // Só a mensagem do servidor; o objeto da requisição (com a senha) nunca é registrado.
      const detalhe = err instanceof Error ? err.message : undefined;
      toast.error("Não foi possível alterar a senha.", { description: detalhe });
    } finally {
      setSalvando(false);
    }
  };

  const tipo = mostrar ? "text" : "password";

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Digite a senha atual e depois a nova, com pelo menos 6 caracteres, letra e número.
      </p>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-3">
          <FormField
            control={form.control}
            name="senhaAtual"
            render={({ field }) => (
              <FormItem className="space-y-1.5">
                <FormLabel className="text-sm font-bold">Senha atual</FormLabel>
                <FormControl>
                  <Input {...field} type={tipo} autoComplete="current-password" maxLength={100} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="space-y-3">
            <FormField
              control={form.control}
              name="senha"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-sm font-bold">Nova senha</FormLabel>
                  <FormControl>
                    <Input {...field} type={tipo} autoComplete="new-password" maxLength={100} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="confirmacao"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-sm font-bold">Confirmar nova senha</FormLabel>
                  <FormControl>
                    <Input {...field} type={tipo} autoComplete="new-password" maxLength={100} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setMostrar((v) => !v)}
              aria-pressed={mostrar}
              className="self-start rounded-full text-sm"
            >
              {mostrar ? <EyeOff className="mr-1.5 h-3.5 w-3.5" /> : <Eye className="mr-1.5 h-3.5 w-3.5" />}
              {mostrar ? "Esconder senhas" : "Mostrar senhas"}
            </Button>
            <Button
              type="submit"
              disabled={salvando || !form.formState.isValid}
              className="h-12 w-full rounded-full text-base font-bold"
            >
              {salvando && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {salvando ? "Salvando..." : "Salvar nova senha"}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
};

export default SecurityCard;
