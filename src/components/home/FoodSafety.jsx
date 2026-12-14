import puppyAndDog from "@/assets/pedigree-adulto-filhote.webp";

// Lista conferida na página da ASPCA (link no rodapé do bloco).
const FOODS = [
  { name: "Chocolate", who: "Cães e gatos" },
  { name: "Cebola e alho", who: "Cães e gatos" },
  { name: "Uva e uva-passa", who: "Cães" },
  { name: "Xilitol (adoçante de balas e chicletes)", who: "Pets em geral" },
];

const SOURCE =
  "https://www.aspca.org/pet-care/aspca-poison-control/people-foods-avoid-feeding-your-pets";

const FoodSafety = () => (
  <section aria-labelledby="alimentos-titulo" className="container px-4 py-6 sm:px-8 sm:py-8">
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl bg-primary-soft md:grid-cols-[2fr_3fr]">
      <img
        src={puppyAndDog}
        alt="Filhote apoiado sobre um golden retriever adulto"
        loading="lazy"
        width={1000}
        height={1000}
        className="h-44 w-full object-cover sm:h-56 md:h-full"
      />
      <div className="p-5 sm:p-7">
        <h2 id="alimentos-titulo" className="font-display text-2xl font-bold text-foreground text-balance sm:text-3xl">
          Fora do pote do seu pet
        </h2>
        <ul className="mt-3 divide-y divide-primary/15">
          {FOODS.map((food) => (
            <li key={food.name} className="flex items-baseline justify-between gap-3 py-2">
              <span className="text-[15px] font-bold text-foreground">{food.name}</span>
              <span className="shrink-0 text-[13px] font-semibold text-primary">{food.who}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-foreground">
          Comeu algum desses? Ligue para um veterinário.
        </p>
        <a
          href={SOURCE}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[44px] items-center text-xs font-semibold text-muted-foreground underline underline-offset-4 hover:text-primary"
        >
          Fonte: ASPCA (em inglês)
        </a>
      </div>
    </div>
  </section>
);

export default FoodSafety;
