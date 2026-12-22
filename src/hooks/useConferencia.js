import { useCallback, useEffect, useRef, useState } from "react";
import { consultarSituacao } from "@/services/clinicEntrada";

// Espera entre uma consulta e a próxima: cresce a cada vez e para em 5 minutos.
export const INTERVALOS_MS = [10000, 20000, 40000, 60000, 120000, 300000];
const FOLGA_MS = 3000;

const abaOculta = () => typeof document !== "undefined" && document.visibilityState === "hidden";

/**
 * Consulta a situação da conferência de tempos em tempos enquanto `ativa` for true.
 * - O intervalo cresce a cada consulta.
 * - Com a aba oculta não consulta; quando ela volta, ou a internet volta, consulta na hora.
 * - Se o servidor pedir espera (429), a próxima consulta respeita o tempo pedido.
 * `aoReceber(clinica)` recebe cada resposta; `aoPerderSessao()` avisa que é preciso entrar de novo.
 */
export const useConferencia = ({ ativa, aoReceber, aoPerderSessao }) => {
  const [vendo, setVendo] = useState(false);
  const estado = useRef({ vez: 0, relogio: null, ocupado: false, ultima: 0, naoAntesDe: 0, vivo: true });
  const retornos = useRef({ aoReceber, aoPerderSessao });
  retornos.current = { aoReceber, aoPerderSessao };
  const ativaRef = useRef(ativa);
  ativaRef.current = ativa;

  const agendar = useCallback(() => {
    const e = estado.current;
    clearTimeout(e.relogio);
    e.relogio = null;
    if (!e.vivo || !ativaRef.current || abaOculta()) return;
    const intervalo = INTERVALOS_MS[Math.min(e.vez, INTERVALOS_MS.length - 1)];
    const espera = Math.max(intervalo, e.naoAntesDe - Date.now());
    e.relogio = setTimeout(() => consultarRef.current(), espera);
  }, []);

  const consultar = useCallback(async () => {
    const e = estado.current;
    if (e.ocupado || !e.vivo) return null;
    e.ocupado = true;
    e.ultima = Date.now();
    clearTimeout(e.relogio);
    e.relogio = null;
    let resultado = null;
    try {
      const clinica = await consultarSituacao();
      e.vez += 1;
      resultado = { clinica };
      if (e.vivo) retornos.current.aoReceber?.(clinica);
    } catch (falha) {
      e.vez += 1;
      resultado = { falha };
      if (falha?.tipo === "limite" && falha.esperar) e.naoAntesDe = Date.now() + falha.esperar * 1000;
      if (falha?.tipo === "sessao" && e.vivo) retornos.current.aoPerderSessao?.();
    } finally {
      e.ocupado = false;
    }
    if (e.vivo) agendar();
    return resultado;
  }, [agendar]);
  const consultarRef = useRef(consultar);
  consultarRef.current = consultar;

  // Pedido de quem tocou no botão: consulta agora e devolve o que veio.
  const verDeNovo = useCallback(async () => {
    setVendo(true);
    try {
      return await consultar();
    } finally {
      if (estado.current.vivo) setVendo(false);
    }
  }, [consultar]);

  useEffect(() => {
    const e = estado.current;
    e.vivo = true;
    if (!ativa) {
      clearTimeout(e.relogio);
      e.relogio = null;
      return undefined;
    }
    e.vez = 0;
    agendar();

    const consultarJa = () => {
      if (abaOculta()) {
        clearTimeout(e.relogio);
        e.relogio = null;
        return;
      }
      // Consultou há pouco, ou o servidor pediu espera: mantém a consulta já marcada.
      if (Date.now() - e.ultima < FOLGA_MS || Date.now() < e.naoAntesDe) {
        if (!e.relogio) agendar();
      } else consultarRef.current();
    };
    document.addEventListener("visibilitychange", consultarJa);
    window.addEventListener("online", consultarJa);
    return () => {
      clearTimeout(e.relogio);
      e.relogio = null;
      document.removeEventListener("visibilitychange", consultarJa);
      window.removeEventListener("online", consultarJa);
    };
  }, [ativa, agendar]);

  useEffect(() => {
    const e = estado.current;
    e.vivo = true;
    return () => {
      e.vivo = false;
    };
  }, []);

  return { vendo, verDeNovo };
};
