import { useEffect, useState } from "react";
import { authService, statsService } from "@/services/api";

import Hero from "@/components/Hero";
import Stats from "@/components/Stats";
import QuickTasks from "@/components/QuickTasks";
import Testimonials from "@/components/Testimonials";
import FAQ from "@/components/FAQ";
import CTABanner from "@/components/CTABanner";
import MemberHome from "@/components/home/MemberHome";

const readSession = () =>
  authService.isAuthenticated() ? (authService.getCurrentUser() ?? {}) : null;

const VisitorHome = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;

    const loadStats = async () => {
      try {
        const data = await statsService.get();

        const fields = ["tutores", "pets"];
        // "pedigrees" é opcional: a API antiga ainda não envia esse campo.
        if (data?.pedigrees !== undefined) fields.push("pedigrees");

        const isValid =
          data &&
          typeof data === "object" &&
          fields.every(
            (field) =>
              Number.isSafeInteger(data[field]) && data[field] >= 0,
          );

        if (!isValid) {
          throw new Error("Resposta inválida da API de estatísticas.");
        }

        if (active) {
          setStats(data);
        }
      } catch {
        if (active) {
          setStats(null);
          setError(true);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadStats();

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="bg-background [&>section]:scroll-mt-24">
      <Hero />

      <div className="space-y-2 sm:space-y-6 lg:space-y-12">
        <Stats stats={stats} loading={loading} error={error} />
        <QuickTasks />
        <Testimonials />
        <FAQ />
        <CTABanner />
      </div>
    </div>
  );
};

// O Início muda conforme a pessoa: visitante conhece o site, quem entrou vê os próprios pets.
const Index = () => {
  const [user, setUser] = useState(readSession);

  useEffect(
    () => authService.onAuthStateChange(() => setUser(readSession())),
    [],
  );

  return user ? <MemberHome key={user.id} user={user} /> : <VisitorHome />;
};

export default Index;