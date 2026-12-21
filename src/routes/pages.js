import { lazy } from "react";

// Cada tela vira um arquivo separado, baixado só quando é aberta.
export const load = {
  Login: () => import("@/pages/Login"),
  Pets: () => import("@/pages/Pets"),
  PetRegister: () => import("@/pages/PetRegister"),
  PedigreeRoute: () => import("@/pages/PedigreeRoute"),
  Tasks: () => import("@/pages/Tasks"),
  NewTask: () => import("@/pages/NewTask"),
  Partnerships: () => import("@/pages/Partnerships"),
  MatchPet: () => import("@/pages/MatchPet"),
  PuppiesMarketplace: () => import("@/pages/PuppiesMarketplace"),
  PetHealth: () => import("@/pages/PetHealth"),
  PetCard: () => import("@/pages/PetCard"),
  Profile: () => import("@/pages/Profile"),
  EditProfile: () => import("@/pages/EditProfile"),
  NotFound: () => import("@/pages/NotFound"),
  Termos: () => import("@/pages/Termos"),
  Privacidade: () => import("@/pages/Privacidade"),
};

export const Login = lazy(load.Login);
export const Pets = lazy(load.Pets);
export const PetRegister = lazy(load.PetRegister);
export const PedigreeRoute = lazy(load.PedigreeRoute);
export const Tasks = lazy(load.Tasks);
export const NewTask = lazy(load.NewTask);
export const Partnerships = lazy(load.Partnerships);
export const MatchPet = lazy(load.MatchPet);
export const PuppiesMarketplace = lazy(load.PuppiesMarketplace);
export const PetHealth = lazy(load.PetHealth);
export const PetCard = lazy(load.PetCard);
export const Profile = lazy(load.Profile);
export const EditProfile = lazy(load.EditProfile);
export const NotFound = lazy(load.NotFound);
export const Termos = lazy(load.Termos);
export const Privacidade = lazy(load.Privacidade);

export const ClinicRoot = lazy(() => import("@/pages/Clinic/ClinicRoot"));
export const ClinicLogin = lazy(() => import("@/pages/Clinic/ClinicLogin"));
export const ClinicAguardando = lazy(() => import("@/pages/Clinic/ClinicAguardando"));
export const ClinicLayout = lazy(() => import("@/pages/Clinic/ClinicLayout"));
export const ClinicDashboard = lazy(() => import("@/pages/Clinic/ClinicDashboard"));
export const ClinicPatients = lazy(() => import("@/pages/Clinic/ClinicPatients"));
export const ClinicProfile = lazy(() => import("@/pages/Clinic/ClinicProfile"));
export const ClinicSchedule = lazy(() => import("@/pages/Clinic/ClinicSchedule"));
export const ClinicNewAppointment = lazy(() => import("@/pages/Clinic/ClinicNewAppointment"));
export const ClinicEditAppointment = lazy(() => import("@/pages/Clinic/ClinicEditAppointment"));
export const ClinicConsultation = lazy(() => import("@/pages/Clinic/ClinicConsultation"));
export const ClinicDocumentsPage = lazy(() => import("@/pages/Clinic/ClinicDocumentsPage"));
export const ClinicPrescriptionPage = lazy(() => import("@/pages/Clinic/ClinicPrescriptionPage"));
export const ClinicReceiptPage = lazy(() => import("@/pages/Clinic/ClinicReceiptPage"));
export const ClinicInpatient = lazy(() => import("@/pages/Clinic/ClinicInpatient"));
export const ClinicInpatientAdmitPage = lazy(() => import("@/pages/Clinic/ClinicInpatientAdmitPage"));
export const ClinicInpatientBedPage = lazy(() => import("@/pages/Clinic/ClinicInpatientBedPage"));
export const ClinicInpatientDischargePage = lazy(() => import("@/pages/Clinic/ClinicInpatientDischargePage"));
export const ClinicEditPatient = lazy(() => import("@/pages/Clinic/ClinicEditPatient"));

// Depois que a primeira tela aparece, adianta em segundo plano as mais usadas,
// para o toque no menu abrir na hora. Respeita o "economizar dados" do celular.
export const preloadCommonPages = (loggedIn) => {
  if (typeof window === "undefined" || navigator.connection?.saveData) return;
  const names = loggedIn
    ? ["Pets", "PetHealth", "PetCard", "PedigreeRoute", "Profile"]
    : ["Login", "PedigreeRoute", "Partnerships"];
  const run = () => names.forEach((name) => load[name]().catch(() => {}));
  if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 4000 });
  else window.setTimeout(run, 2000);
};
