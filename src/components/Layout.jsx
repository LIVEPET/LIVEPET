import { lazy, Suspense, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Header from "./Header";
import BottomNav from "./BottomNav";
import Footer from "./Footer";
import ScrollToTop from "./ScrollToTop";
import PageBoundary from "./PageBoundary";
import { ATLAS_ATIVO, contaVeAtlas } from "@/lib/navigation";
import { authService } from "@/services/api";

// Ajuda do tutor (Atlas). O arquivo dela só é baixado para quem vê a ajuda.
const AtlasAjuda = ATLAS_ATIVO ? lazy(() => import("./atlas/AtlasAjuda")) : null;

// Conta que entrou no site, ou null. Só leitura.
const contaLogada = () => (authService.isAuthenticated() ? authService.getCurrentUser() : null);

const Layout = () => {
  const { pathname } = useLocation();
  const hideFooter = pathname.startsWith("/login");
  const [conta, setConta] = useState(contaLogada);

  // Entrou, saiu ou trocou de conta (nesta aba ou em outra): confere de novo.
  useEffect(() => authService.onAuthStateChange(() => setConta(contaLogada())), []);

  return (
    <div className="flex min-h-screen flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
      <ScrollToTop />
      <Header />
      <BottomNav />
      <main className="flex-1">
        <PageBoundary resetKey={pathname}>
          <Outlet />
        </PageBoundary>
      </main>
      {!hideFooter && <Footer />}
      {AtlasAjuda && contaVeAtlas(conta) && (
        <Suspense fallback={null}>
          <AtlasAjuda />
        </Suspense>
      )}
    </div>
  );
};

export default Layout;
