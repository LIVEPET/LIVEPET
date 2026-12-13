import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import Index from "./pages/Index";
import Login from "./pages/Login";
import Pets from "./pages/Pets";
import Pedigree from "./pages/Pedigree";
import Tasks from "./pages/Tasks";
import NewTask from "./pages/NewTask";
import Partnerships from "./pages/Partnerships";
import MedicalHistory from "./pages/MedicalHistory";
import NewMedicalRecord from "./pages/NewMedicalRecord";
import PetRegister from "./pages/PetRegister";
import MatchPet from "./pages/MatchPet";
import PuppiesMarketplace from "./pages/PuppiesMarketplace";
import PetHealth from "./pages/PetHealth";
import NewVaccine from "./pages/NewVaccine";
import PetCard from "./pages/PetCard";
import Profile from "./pages/Profile";
import EditProfile from "./pages/EditProfile";
import NotFound from "./pages/NotFound";
import Termos from "./pages/Termos";
import Privacidade from "./pages/Privacidade";
import Cookies from "./pages/Cookies";
import EsqueciSenha from "./pages/EsqueciSenha";

import ClinicLogin from "./pages/Clinic/ClinicLogin";
import ClinicLayout from "./pages/Clinic/ClinicLayout";
import ClinicDashboard from "./pages/Clinic/ClinicDashboard";
import ClinicPatients from "./pages/Clinic/ClinicPatients";
import ClinicProfile from "./pages/Clinic/ClinicProfile";
import ClinicSchedule from "./pages/Clinic/ClinicSchedule";
import ClinicNewAppointment from "./pages/Clinic/ClinicNewAppointment";
import ClinicEditAppointment from "./pages/Clinic/ClinicEditAppointment";
import ClinicConsultation from "./pages/Clinic/ClinicConsultation";
import ClinicDocumentsPage from "./pages/Clinic/ClinicDocumentsPage";
import ClinicPrescriptionPage from "./pages/Clinic/ClinicPrescriptionPage";
import ClinicReceiptPage from "./pages/Clinic/ClinicReceiptPage";
import ClinicInpatient from "./pages/Clinic/ClinicInpatient";
import ClinicInpatientAdmitPage from "./pages/Clinic/ClinicInpatientAdmitPage";
import ClinicInpatientBedPage from "./pages/Clinic/ClinicInpatientBedPage";
import ClinicInpatientDischargePage from "./pages/Clinic/ClinicInpatientDischargePage";
import ClinicEditPatient from "./pages/Clinic/ClinicEditPatient";
import ProtectedClinicRoute from "./components/ProtectedClinicRoute";
import { ClinicProvider } from "@/contexts/ClinicContext";
import { ClinicAuthProvider } from "@/contexts/ClinicAuthProvider";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <ClinicAuthProvider><ClinicProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />

          <Route path="/clinica/entrar" element={<ClinicLogin />} />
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

          <Route element={<Layout />}>
            <Route path="/" element={<Index />} />
            <Route path="/parcerias" element={<Partnerships />} />
            <Route path="/vitrine-pet" element={<PuppiesMarketplace />} />
            <Route path="/filhotes" element={<Navigate to="/vitrine-pet" replace />} />
            <Route path="/cartao" element={<PetCard />} />
            <Route path="/termos" element={<Termos />} />
            <Route path="/privacidade" element={<Privacidade />} />
            <Route path="/cookies" element={<Cookies />} />
            <Route path="/esqueci-senha" element={<EsqueciSenha />} />

            <Route element={<ProtectedRoute />}>
              <Route path="/pets" element={<Pets />} />
              <Route path="/pets/novo" element={<PetRegister />} />
              <Route path="/pets/:id/editar" element={<PetRegister />} />
              <Route path="/pedigree" element={<Pedigree />} />
              <Route path="/tasks" element={<Tasks />} />
              <Route path="/tasks/nova" element={<NewTask />} />
              <Route path="/historico-medico" element={<MedicalHistory />} />
              <Route path="/historico-medico/novo" element={<NewMedicalRecord />} />
              <Route path="/matchpet" element={<MatchPet />} />
              <Route path="/saude" element={<PetHealth />} />
              <Route path="/saude/vacinas/nova" element={<NewVaccine />} />
              <Route path="/chat" element={<Navigate to="/vitrine-pet" replace />} />
              <Route path="/perfil" element={<Profile />} />
              <Route path="/perfil/editar" element={<EditProfile />} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
      </ClinicProvider></ClinicAuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
