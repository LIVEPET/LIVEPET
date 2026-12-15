import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { ThemeProvider, useTheme } from "next-themes";

export const CHAVE_TEMA = "livepet_tema";
const COR_DO_NAVEGADOR = { light: "#0F6C40", dark: "#101815" };

function CorDoNavegador() {
  const { resolvedTheme, forcedTheme } = useTheme();
  const tema = forcedTheme || resolvedTheme;

  useEffect(() => {
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", COR_DO_NAVEGADOR[tema] || COR_DO_NAVEGADOR.light);
  }, [tema]);

  return null;
}

/**
 * Tema claro, escuro ou igual ao do aparelho. O padrão é o claro.
 * A área da clínica ainda não foi adaptada, por isso continua sempre clara.
 */
const Aparencia = ({ children }) => {
  const { pathname } = useLocation();
  const naClinica = pathname.startsWith("/clinica");

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      storageKey={CHAVE_TEMA}
      forcedTheme={naClinica ? "light" : undefined}
      disableTransitionOnChange
    >
      <CorDoNavegador />
      {children}
    </ThemeProvider>
  );
};

export default Aparencia;
