import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const faqs = [
  { q: "Como cadastro meu pet?", 
    a: "Basta acessar a área de cadastro no painel principal, preencher o nome, espécie, raça e data de nascimento do seu pet para criar o perfil dele na plataforma rapidamente." },
  { q: "Quem pode ver os dados do meu pet?", 
    a: "Quem tem o link ou o QR Code do pet, mesmo sem conta, vê a foto, o nome e a espécie do pet, as vacinas registradas (nome e data) e botões para ligar ou chamar no WhatsApp no telefone da sua conta. O número não aparece escrito, mas quem tem o link consegue obtê-lo. O resto do cadastro e do histórico de saúde, o seu nome e os seus contatos de apoio não aparecem. Outros tutores com conta veem, no MatchPet, o nome, a espécie, a raça e a foto do pet e a sua cidade e estado. Clínicas só veem o cadastro completo e o histórico do pet depois que você aprovar o vínculo. Detalhes na seção 5 dos Termos de Uso." }, 
  { q: "Como funciona o agendamento de consultas?", 
    a: "Hoje o agendamento é feito direto com a clínica, por telefone ou WhatsApp." }, 
  { q: "Consigo acompanhar o histórico médico do pet?", 
    a: "Sim. O que for registrado, como consultas, exames e vacinas, aparece no histórico do pet." }, 
  { q: "O sistema envia lembretes de vacinação?", 
    a: "Ainda não. A carteira mostra a data do próximo reforço." }
];
const FAQ = () => {
  return (
    <section id="faq" className="container relative py-8 sm:py-12 lg:py-16">
      <div className="mx-auto mb-6 max-w-2xl text-center sm:mb-10">
        <h2 className="font-display text-3xl font-bold leading-tight text-foreground text-balance sm:text-4xl">
          Dúvidas <span className="text-primary">comuns</span>
        </h2>
      </div>

      <div className="mx-auto max-w-3xl">
        <Accordion type="single" collapsible className="space-y-2">
          {faqs.map((f, i) => (
            <AccordionItem
              key={i}
              value={`item-${i}`}
              className="overflow-hidden rounded-xl border border-border/60 bg-card px-5 shadow-card data-[state=open]:border-primary/30"
            >
              <AccordionTrigger className="py-4 text-left text-sm font-bold text-foreground hover:no-underline">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="pb-4 text-sm leading-relaxed text-muted-foreground">
                {f.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
};

export default FAQ;
