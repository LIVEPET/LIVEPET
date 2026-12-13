import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RotatingTip, { TIP_INTERVAL_MS } from "./RotatingTip";

const tips = ["primeira", "segunda"];
const wait = (ms) => act(() => vi.advanceTimersByTime(ms));

describe("RotatingTip", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("troca de frase a cada 8 segundos e volta ao começo", () => {
    render(<RotatingTip tips={tips} />);
    expect(screen.getByText("primeira")).toBeInTheDocument();
    wait(TIP_INTERVAL_MS - 1);
    expect(screen.getByText("primeira")).toBeInTheDocument();
    wait(1);
    expect(screen.getByText("segunda")).toBeInTheDocument();
    wait(TIP_INTERVAL_MS);
    expect(screen.getByText("primeira")).toBeInTheDocument();
  });

  it("pausa e continua com um toque", () => {
    render(<RotatingTip tips={tips} />);
    fireEvent.click(screen.getByRole("button", { name: /pausar frases/i }));
    wait(TIP_INTERVAL_MS * 3);
    expect(screen.getByText("primeira")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /continuar frases/i }));
    wait(TIP_INTERVAL_MS);
    expect(screen.getByText("segunda")).toBeInTheDocument();
  });

  it("começa parado para quem pede menos movimento", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    render(<RotatingTip tips={tips} />);
    wait(TIP_INTERVAL_MS * 3);
    expect(screen.getByText("primeira")).toBeInTheDocument();
  });
});
