import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INTERVALOS_MS, useConferencia } from "./useConferencia";
import { consultarSituacao } from "@/services/clinicEntrada";

vi.mock("@/services/clinicEntrada", () => ({ consultarSituacao: vi.fn() }));

const AGUARDANDO = { id: 7, conferencia: { situacao: "aguardando" } };
const passar = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const mudarAba = (estado) => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => estado });
  return act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
};
const montar = (opcoes = {}) => {
  const aoReceber = vi.fn();
  const aoPerderSessao = vi.fn();
  const montado = renderHook((props) => useConferencia({ ativa: true, aoReceber, aoPerderSessao, ...props }), { initialProps: opcoes });
  return { ...montado, aoReceber, aoPerderSessao };
};

beforeEach(() => {
  vi.useFakeTimers();
  consultarSituacao.mockReset();
  consultarSituacao.mockResolvedValue(AGUARDANDO);
});
afterEach(() => {
  cleanup();
  delete document.visibilityState;
  vi.useRealTimers();
});

describe("consulta da situação de tempos em tempos", () => {
  it("espera cada vez mais entre uma consulta e a próxima, até 5 minutos", async () => {
    const { aoReceber } = montar();
    expect(INTERVALOS_MS).toEqual([10000, 20000, 40000, 60000, 120000, 300000]);
    let feitas = 0;
    for (const intervalo of [...INTERVALOS_MS, 300000]) {
      await passar(intervalo - 1);
      expect(consultarSituacao).toHaveBeenCalledTimes(feitas);
      await passar(1);
      feitas += 1;
      expect(consultarSituacao).toHaveBeenCalledTimes(feitas);
    }
    expect(aoReceber).toHaveBeenLastCalledWith(AGUARDANDO);
  });

  it("não consulta com a aba oculta e consulta na hora quando ela volta", async () => {
    montar();
    await mudarAba("hidden");
    await passar(600000);
    expect(consultarSituacao).not.toHaveBeenCalled();
    await mudarAba("visible");
    expect(consultarSituacao).toHaveBeenCalledTimes(1);
    await passar(INTERVALOS_MS[1]);
    expect(consultarSituacao).toHaveBeenCalledTimes(2);
  });

  it("consulta na hora quando a internet volta, sem repetir em seguida", async () => {
    montar();
    await passar(5000);
    await act(async () => { window.dispatchEvent(new Event("online")); });
    expect(consultarSituacao).toHaveBeenCalledTimes(1);
    await act(async () => { window.dispatchEvent(new Event("online")); });
    expect(consultarSituacao).toHaveBeenCalledTimes(1);
  });

  it("respeita o tempo de espera pedido pelo servidor", async () => {
    consultarSituacao.mockRejectedValueOnce({ tipo: "limite", esperar: 120 });
    montar();
    await passar(INTERVALOS_MS[0]);
    expect(consultarSituacao).toHaveBeenCalledTimes(1);
    await passar(119000);
    await act(async () => { window.dispatchEvent(new Event("online")); });
    expect(consultarSituacao).toHaveBeenCalledTimes(1);
    await passar(1000);
    expect(consultarSituacao).toHaveBeenCalledTimes(2);
  });

  it("continua tentando depois de uma falha passageira", async () => {
    consultarSituacao.mockRejectedValueOnce({ tipo: "servidor" });
    const { aoReceber, aoPerderSessao } = montar();
    await passar(INTERVALOS_MS[0]);
    expect(aoReceber).not.toHaveBeenCalled();
    await passar(INTERVALOS_MS[1]);
    expect(aoReceber).toHaveBeenCalledWith(AGUARDANDO);
    expect(aoPerderSessao).not.toHaveBeenCalled();
  });

  it("avisa quando a sessão acabou", async () => {
    consultarSituacao.mockRejectedValueOnce({ tipo: "sessao" });
    const { aoPerderSessao } = montar();
    await passar(INTERVALOS_MS[0]);
    expect(aoPerderSessao).toHaveBeenCalledTimes(1);
  });

  it("ver de novo consulta na hora e devolve o que veio", async () => {
    const { result } = montar();
    let devolvido;
    await act(async () => { devolvido = await result.current.verDeNovo(); });
    expect(devolvido).toEqual({ clinica: AGUARDANDO });
    expect(result.current.vendo).toBe(false);
    consultarSituacao.mockRejectedValueOnce({ tipo: "servidor" });
    await act(async () => { devolvido = await result.current.verDeNovo(); });
    expect(devolvido).toEqual({ falha: { tipo: "servidor" } });
  });

  it("para de consultar quando deixa de estar ativa e quando a tela fecha", async () => {
    const { rerender, unmount } = montar();
    rerender({ ativa: false });
    await passar(600000);
    expect(consultarSituacao).not.toHaveBeenCalled();
    rerender({ ativa: true });
    await passar(INTERVALOS_MS[0]);
    expect(consultarSituacao).toHaveBeenCalledTimes(1);
    unmount();
    await passar(600000);
    expect(consultarSituacao).toHaveBeenCalledTimes(1);
  });
});
