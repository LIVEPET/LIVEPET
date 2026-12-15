// Peças dos formulários em janela: campo, "i" explicativo, botões de escolha e senha.
import { forwardRef, useId, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Eye, EyeOff, Info } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const inputClass = "h-12 rounded-2xl border-2 px-4 text-base md:text-[15px]";
export const primaryButtonClass =
  "h-12 w-full rounded-full gradient-primary text-base font-black text-primary-foreground shadow-soft hover:shadow-glow";
export const secondaryButtonClass = "h-12 w-full rounded-full border-2 text-base font-extrabold text-primary";
export const linkButtonClass =
  "inline-flex min-h-[44px] items-center gap-1 text-sm font-extrabold text-primary hover:underline";

/** Botão "i": explica por que a pergunta está ali e de onde vem a exigência. */
export const InfoTip = ({ label, source, children }) => (
  <Popover.Root>
    <Popover.Trigger
      type="button"
      aria-label={`Por que perguntamos: ${label}`}
      className="-my-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Info className="h-[18px] w-[18px]" />
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content
        sideOffset={6}
        collisionPadding={12}
        className="z-[60] w-72 rounded-2xl border bg-popover p-4 text-sm leading-relaxed text-popover-foreground shadow-card"
      >
        <p className="font-extrabold">Por que perguntamos?</p>
        <p className="mt-1 text-muted-foreground">{children}</p>
        {source && <p className="mt-2 text-xs text-muted-foreground">Fonte: {source}</p>}
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
);

const FieldLabel = ({ as: Tag = "label", label, hint, info, ...props }) => (
  <div className="mb-1.5 flex items-center justify-between gap-2">
    <span className="flex items-center gap-0.5">
      <Tag className="text-sm font-extrabold text-foreground" {...props}>{label}</Tag>
      {info}
    </span>
    {hint && <span className="text-xs font-semibold text-muted-foreground">{hint}</span>}
  </div>
);

export const PopupField = ({ id, label, hint, info, error, children, className }) => (
  <div className={className}>
    <FieldLabel htmlFor={id} label={label} hint={hint} info={info} />
    {children}
    {error && <p role="alert" className="mt-1 text-xs font-bold text-destructive">{error}</p>}
  </div>
);

/** Escolha em um toque. `options` aceita textos ou { value, label }. */
export const Chips = ({ label, options, value, onChange, hint, info, error, className }) => {
  const labelId = useId();
  return (
    <div className={className}>
      <FieldLabel as="span" id={labelId} label={label} hint={hint} info={info} />
      <div role="radiogroup" aria-labelledby={labelId} className="flex flex-wrap gap-2">
        {options.map((option) => {
          const item = typeof option === "string" ? { value: option, label: option } : option;
          const active = item.value === value;
          return (
            <button
              key={item.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(item.value)}
              className={cn(
                "min-h-[44px] rounded-full border-2 px-4 text-sm font-extrabold transition-smooth focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "border-primary bg-primary-soft text-secondary-foreground" : "border-border bg-card",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {error && <p role="alert" className="mt-1 text-xs font-bold text-destructive">{error}</p>}
    </div>
  );
};

/** Senha com "olhinho", para conferir sem precisar digitar duas vezes. */
export const PasswordInput = forwardRef(({ className, ...props }, ref) => {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input ref={ref} {...props} type={visible ? "text" : "password"} className={cn(inputClass, "pr-14", className)} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Esconder senha" : "Mostrar senha"}
        aria-pressed={visible}
        className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-primary"
      >
        {visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
      </button>
    </div>
  );
});
PasswordInput.displayName = "PasswordInput";
