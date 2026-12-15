// Janela padrão dos formulários do LivePet: no celular sobe de baixo, no computador fica no centro.
import * as Dialog from "@radix-ui/react-dialog";
import { X, PawPrint } from "lucide-react";
import { cn } from "@/lib/utils";

export const FormPopup = ({
  open = true,
  onClose,
  title,
  subtitle,
  step,
  steps,
  wide = false,
  aside,
  children,
}) => (
  <Dialog.Root open={open} onOpenChange={(next) => !next && onClose?.()}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-foreground/55 dark:bg-black/70 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      <Dialog.Content
        // Um toque fora não pode apagar o que a pessoa já digitou: fecha no X ou no Esc.
        onInteractOutside={(e) => e.preventDefault()}
        {...(subtitle ? {} : { "aria-describedby": undefined })}
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-[28px] bg-card shadow-glow",
          "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-8",
          "sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[28px]",
          wide ? "sm:max-w-[640px]" : "sm:max-w-[460px]",
          aside && "sm:max-w-[820px] sm:flex-row",
        )}
      >
        {aside && <div className="relative hidden w-[320px] shrink-0 sm:block">{aside}</div>}
        <div className="flex min-h-0 flex-1 flex-col">
          <header className="superficie-clara gradient-primary relative shrink-0 overflow-hidden px-6 pb-4 pt-5 text-primary-foreground">
            <PawPrint aria-hidden="true" className="absolute -right-3 -top-3 h-28 w-28 rotate-[18deg] opacity-[0.13]" />
            <Dialog.Close
              aria-label="Fechar"
              className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 transition-smooth hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="h-5 w-5" />
            </Dialog.Close>
            <Dialog.Title className="pr-12 text-[22px] font-black leading-tight">{title}</Dialog.Title>
            {subtitle && <Dialog.Description className="mt-1 pr-10 text-sm opacity-90">{subtitle}</Dialog.Description>}
            {steps > 1 && (
              <div className="mt-3 flex gap-1.5" role="img" aria-label={`Passo ${step} de ${steps}`}>
                {Array.from({ length: steps }, (_, i) => (
                  <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < step ? "bg-yellow" : "bg-white/30")} />
                ))}
              </div>
            )}
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-4 sm:px-6">{children}</div>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
);

export default FormPopup;
