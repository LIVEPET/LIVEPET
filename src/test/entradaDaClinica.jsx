// Monta as telas de entrada da clínica como no site, para os testes.
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ClinicAuthProvider } from "@/contexts/ClinicAuthProvider";
import { ClinicProvider } from "@/contexts/ClinicContext";
import ProtectedClinicRoute from "@/components/ProtectedClinicRoute";
import ClinicLogin from "@/pages/Clinic/ClinicLogin";
import ClinicAguardando from "@/pages/Clinic/ClinicAguardando";

export const montarEntrada = (caminho = "/clinica/entrar") => render(
  <ClinicAuthProvider>
    <ClinicProvider>
      <MemoryRouter initialEntries={[caminho]}>
        <Routes>
          <Route path="/" element={<p>Página inicial do site</p>} />
          <Route path="/login" element={<p>Tela do tutor</p>} />
          <Route path="/clinica/entrar" element={<ClinicLogin />} />
          <Route path="/clinica/aguardando" element={<ClinicAguardando />} />
          <Route element={<ProtectedClinicRoute />}>
            <Route path="/clinica" element={<p>Painel aberto</p>} />
            <Route path="/clinica/agenda" element={<p>Agenda aberta</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ClinicProvider>
  </ClinicAuthProvider>,
);

export const escrever = (rotulo, valor) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

export const tocar = (nome) => fireEvent.click(screen.getByRole("button", { name: nome }));
