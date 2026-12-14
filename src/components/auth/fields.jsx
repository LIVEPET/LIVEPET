// Peças dos campos da tela de entrada, usadas pelo login e pelo "Esqueci minha senha".
export const inputClass =
  "h-12 rounded-xl border-input bg-background/70 pl-11 text-base transition-[border-color,box-shadow,background-color] duration-200 hover:border-primary/40 focus-visible:border-primary focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-primary/15 focus-visible:ring-offset-0 aria-[invalid=true]:border-destructive md:text-base";

export const iconClass =
  "pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition-colors peer-focus-visible:text-primary";

export const submitClass =
  "mt-1 h-[3.25rem] gap-2 rounded-xl bg-primary px-6 text-base font-semibold text-primary-foreground shadow-sm transition-[background-color,box-shadow,transform] duration-200 ease-out active:bg-[hsl(152_76%_17%)] active:shadow-none focus-visible:ring-offset-card disabled:bg-[hsl(152_76%_20%)] disabled:opacity-100 [@media(hover:hover)]:hover:bg-[hsl(152_76%_20%)] [@media(hover:hover)]:hover:shadow-md [@media(hover:hover)]:motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.98]";

export const linkClass =
  "rounded-md font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export const FieldError = ({ id, message }) =>
  message ? (
    <p id={id} className="text-sm font-medium text-destructive">
      {message}
    </p>
  ) : null;
