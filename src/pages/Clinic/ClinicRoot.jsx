import { Outlet } from "react-router-dom";
import { ClinicProvider } from "@/contexts/ClinicContext";
import { ClinicAuthProvider } from "@/contexts/ClinicAuthProvider";

// Tudo o que é da clínica só é baixado quando alguém entra em /clinica.
const ClinicRoot = () => (
  <ClinicAuthProvider>
    <ClinicProvider>
      <Outlet />
    </ClinicProvider>
  </ClinicAuthProvider>
);

export default ClinicRoot;
