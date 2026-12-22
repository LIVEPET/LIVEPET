import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import HistoryRedirect from "./components/saude/HistoryRedirect";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import ProtectedClinicRoute from "./components/ProtectedClinicRoute";
import PageBoundary from "./components/PageBoundary";
import Aparencia from "./components/acessibilidade/Aparencia";
import Acessibilidade from "./components/acessibilidade/Acessibilidade";
import Index from "./pages/Index";
import { authService } from "@/services/api";
import { VITRINE_ATIVA } from "@/lib/navigation";
import {
  Login, Pets, PetRegister, PedigreeRoute, Tasks, NewTask, Partnerships, MatchPet,
  PuppiesMarketplace, PetHealth, PetCard, Profile, EditProfile, NotFound, Termos, Privacidade,
  ClinicRoot, ClinicLogin, ClinicAguardando, ClinicLayout, ClinicDashboard, ClinicPatients, ClinicProfile,
  ClinicSchedule, ClinicNewAppointment, ClinicEditAppointment, ClinicConsultation,
  ClinicDocumentsPage, ClinicPrescriptionPage, ClinicReceiptPage, ClinicInpatient,
  ClinicInpatientAdmitPage, ClinicInpatientBedPage, ClinicInpatientDischargePage,
  ClinicEditPatient, preloadCommonPages,
} from "./routes/pages";

const queryClient = new QueryClient();

const App = () => {
  useEffect(() => preloadCommonPages(authService.isAuthenticated()), []);

  return (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
        <BrowserRouter>
          <Aparencia>
          <Toaster />
          <Sonner />
          <Acessibilidade />
          <PageBoundary>
          <Routes>
            <Route path="/login" element={<Login />} />

          <Route element={<ClinicRoot />}>
            <Route path="/clinica/entrar" element={<ClinicLogin />} />
            <Route path="/clinica/aguardando" element={<ClinicAguardando />} />
            <Route element={<ProtectedClinicRoute />}>
              <Route path="/clinica" element={<ClinicLayout />}>
                <Route index element={<ClinicDashboard />} />
                <Route path="agenda" element={<ClinicSchedule />} />
                <Route path="agenda/novo" element={<ClinicNewAppointment />} />
                <Route path="agenda/editar/:id" element={<ClinicEditAppointment />} />
                <Route path="atendimento/:id" element={<ClinicConsultation />} />
                <Route path="documentos/:id" element={<ClinicDocumentsPage />} />
                <Route path="prescricao/:id" element={<ClinicPrescriptionPage />} />
                <Route path="recibo/:id" element={<ClinicReceiptPage />} />
                <Route path="internacao" element={<ClinicInpatient />} />
                <Route path="internacao/admitir/:bedId" element={<ClinicInpatientAdmitPage />} />
                <Route path="internacao/admitir" element={<ClinicInpatientAdmitPage />} />
                <Route path="internacao/leito/:bedId" element={<ClinicInpatientBedPage />} />
                <Route path="internacao/alta/:bedId" element={<ClinicInpatientDischargePage />} />
                <Route path="pacientes" element={<ClinicPatients />} />
                <Route path="pacientes/:id/editar" element={<ClinicEditPatient />} />
                <Route path="perfil" element={<ClinicProfile />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Route>
          </Route>

          <Route element={<Layout />}>
            <Route path="/" element={<Index />} />
            <Route path="/parcerias" element={<Partnerships />} />
            <Route path="/vitrine-pet" element={VITRINE_ATIVA ? <PuppiesMarketplace /> : <Navigate to="/" replace />} />
            <Route path="/filhotes" element={<Navigate to="/vitrine-pet" replace />} />
            <Route path="/cartao" element={<PetCard />} />
            <Route path="/termos" element={<Termos />} />
            <Route path="/privacidade" element={<Privacidade />} />
            <Route path="/pedigree" element={<PedigreeRoute />} />

            <Route element={<ProtectedRoute />}>
              <Route path="/pets" element={<Pets />}>
                <Route path="novo" element={<PetRegister />} />
                <Route path=":id/editar" element={<PetRegister />} />
              </Route>
              <Route path="/tasks" element={<Tasks />}>
                <Route path="nova" element={<NewTask />} />
              </Route>
              <Route path="/historico-medico" element={<HistoryRedirect />} />
              {/* Só o veterinário registra: os endereços antigos de formulário levam à consulta. */}
              <Route path="/historico-medico/novo" element={<HistoryRedirect />} />
              <Route path="/matchpet" element={<MatchPet />} />
              <Route path="/saude" element={<PetHealth />} />
              <Route path="/saude/vacinas/nova" element={<HistoryRedirect />} />
              <Route path="/chat" element={<Navigate to="/vitrine-pet" replace />} />
              <Route path="/perfil" element={<Profile />}>
                <Route path="editar" element={<EditProfile />} />
              </Route>
            </Route>

            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
          </PageBoundary>
          </Aparencia>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
  );
};

export default App;
