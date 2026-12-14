import { describe, expect, it } from "vitest";
import { isAppointmentPaid } from "./clinicBilling";

describe("isAppointmentPaid", () => {
  it("conta como pago quando está marcado Pago", () => {
    expect(isAppointmentPaid({ status: "Confirmado", status_pagamento: "Pago" })).toBe(true);
  });

  it("não conta como pago quando está Pendente, mesmo concluído", () => {
    expect(isAppointmentPaid({ status: "Concluído", status_pagamento: "Pendente" })).toBe(false);
  });

  it("registro antigo concluído, sem status de pagamento, segue como pago", () => {
    expect(isAppointmentPaid({ status: "Concluído" })).toBe(true);
  });

  it("atendimento ainda não concluído e sem status de pagamento não é pago", () => {
    expect(isAppointmentPaid({ status: "Aguardando" })).toBe(false);
    expect(isAppointmentPaid(null)).toBe(false);
  });
});
