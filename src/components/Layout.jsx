import { lazy, Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Header from "./Header";
import BottomNav from "./BottomNav";
import Footer from "./Footer";
import ScrollToTop from "./ScrollToTop";
import PageBoundary from "./PageBoundary";
import { ATLAS_ATIVO } from "@/lib/navigation";

// Ajuda do tutor (Atlas). Desligada, nem o arquivo dela é baixado.
const AtlasAjuda = ATLAS_ATIVO ? lazy(() => import("./atlas/AtlasAjuda")) : null;

const Layout = () => {
  const { pathname } = useLocation();
  const hideFooter = pathname.startsWith("/login");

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
      {AtlasAjuda && (
        <Suspense fallback={null}>
          <AtlasAjuda />
        </Suspense>
      )}
    </div>
  );
};

export default Layout;
