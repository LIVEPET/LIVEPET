import { describe, expect, it } from "vitest";
import {
  CODIGO_DO_PET,
  clinicasComAcesso,
  erroDoPedidoDeVinculo,
  fichasArquivadas,
  lerCodigoDoPet,
  quandoArquivou,
} from "@/lib/clinicProtecoes";

const CODIGO = "0123456789abcdef0123456789abcdef";

describe("lerCodigoDoPet", () => {
  it("aceita o código sozinho, com espaços nas pontas", () => {
    expect(lerCodigoDoPet(`  ${CODIGO} `)).toEqual({ codigo: CODIGO });
  });

  it("tira o código do link do cartão colado", () => {
    expect(lerCodigoDoPet(`https://livepet.exemplo/cartao?token=${CODIGO}`)).toEqual({ codigo: CODIGO });
    expect(lerCodigoDoPet(`/cartao?token=${CODIGO}`)).toEqual({ codigo: CODIGO });
    expect(lerCodigoDoPet(`https://livepet.exemplo/cartao?origem=qr&token=${CODIGO}#topo`)).toEqual({ codigo: CODIGO });
  });

  it("número sozinho explica que é preciso o código", () => {
    expect(lerCodigoDoPet("42")).toEqual({ erro: CODIGO_DO_PET.numero });
    expect(lerCodigoDoPet("#42")).toEqual({ erro: CODIGO_DO_PET.numero });
  });

  it("aceita o link do cartão sem o começo e com barra no fim; o código sozinho segue em minúsculas", () => {
    expect(lerCodigoDoPet(`livepet.exemplo/cartao?token=${CODIGO}`)).toEqual({ codigo: CODIGO });
    expect(lerCodigoDoPet(`www.livepet.exemplo/cartao/?token=${CODIGO}`)).toEqual({ codigo: CODIGO });
    expect(lerCodigoDoPet(CODIGO.toUpperCase())).toEqual({ codigo: CODIGO });
  });

  it("no link do cartão o código segue como veio, sem conferir formato nem trocar maiúsculas", () => {
    expect(lerCodigoDoPet(`https://livepet.exemplo/cartao?token=${CODIGO.toUpperCase()}`)).toEqual({
      codigo: CODIGO.toUpperCase(),
    });
    expect(lerCodigoDoPet("https://livepet.exemplo/cartao?token=Codigo-Antigo_123")).toEqual({
      codigo: "Codigo-Antigo_123",
    });
    expect(lerCodigoDoPet(`/cartao?token=${CODIGO.slice(0, 31)}`)).toEqual({ codigo: CODIGO.slice(0, 31) });
    // Só os espaços das pontas saem.
    expect(lerCodigoDoPet("https://livepet.exemplo/cartao?token=%20Codigo-Antigo_123%20")).toEqual({
      codigo: "Codigo-Antigo_123",
    });
    expect(lerCodigoDoPet("https://livepet.exemplo/cartao?token=%20")).toEqual({ erro: CODIGO_DO_PET.linkSemCodigo });
  });

  it("link de outro lugar com ?token= não vira código: nada segue para o servidor", () => {
    const deFora = [
      `https://outro-servico.exemplo/entrar?token=${CODIGO}`,
      "https://outro-servico.exemplo/redefinir?token=segredo-de-outro-lugar",
      `https://livepet.exemplo/pets?token=${CODIGO}`,
      `https://livepet.exemplo/cartao/extra?token=${CODIGO}`,
      `https://livepet.exemplo/meucartao?token=${CODIGO}`,
      `?token=${CODIGO}`,
    ];
    deFora.forEach((link) => expect(lerCodigoDoPet(link)).toEqual({ erro: CODIGO_DO_PET.linkSemCodigo }));
  });

  it("código sozinho fora do formato não segue e usa o texto do número sozinho", () => {
    const foraDoFormato = [CODIGO.slice(0, 31), `${CODIGO}0`, `${CODIGO.slice(0, 31)}g`, "Codigo-Antigo_123"];
    foraDoFormato.forEach((valor) => expect(lerCodigoDoPet(valor)).toEqual({ erro: CODIGO_DO_PET.numero }));
  });

  it("vazio, link sem código e texto com espaços têm aviso próprio", () => {
    expect(lerCodigoDoPet("")).toEqual({ erro: CODIGO_DO_PET.vazio });
    expect(lerCodigoDoPet(undefined)).toEqual({ erro: CODIGO_DO_PET.vazio });
    expect(lerCodigoDoPet("https://livepet.exemplo/cartao")).toEqual({ erro: CODIGO_DO_PET.linkSemCodigo });
    expect(lerCodigoDoPet("https://livepet.exemplo/cartao?token=")).toEqual({ erro: CODIGO_DO_PET.linkSemCodigo });
    expect(lerCodigoDoPet("codigo do thor")).toEqual({ erro: CODIGO_DO_PET.formato });
  });
});

describe("erroDoPedidoDeVinculo", () => {
  it("404 e 429 viram textos claros; o resto usa a mensagem do servidor", () => {
    expect(erroDoPedidoDeVinculo({ status: 404, message: "x" })).toBe(CODIGO_DO_PET.naoAchado);
    expect(erroDoPedidoDeVinculo({ status: 429, message: "x" })).toBe(CODIGO_DO_PET.limite);
    expect(
      erroDoPedidoDeVinculo({
        status: 429,
        message: "Este pet não aceitou o vínculo há pouco tempo. Espere 7 dias para pedir de novo.",
      }),
    ).toBe(
      "Ainda não dá para pedir o vínculo deste pet. Depois de uma recusa ou de um vínculo desfeito, a espera é de 7 dias.",
    );
    expect(erroDoPedidoDeVinculo({ status: 400, message: "Pedido já enviado." })).toBe("Pedido já enviado.");
    expect(erroDoPedidoDeVinculo({})).toMatch(/Não foi possível enviar o pedido/);
  });
});

describe("fichasArquivadas", () => {
  const arquivado = (id, petName, tutor, arquivadoEm) => ({ id, petName, tutor, species: "Cão", arquivadoEm });

  it("junta por pet e tutor, guarda a data mais recente e tira quem continua na lista de pacientes", () => {
    const fichas = fichasArquivadas(
      [
        arquivado(1, "Mel", "Beto", "2026-12-20T10:00:00"),
        arquivado(2, "mel ", "BETO", "2026-12-21T14:30:00"),
        arquivado(3, "Thor", "Ana", "2026-12-21T09:00:00"),
      ],
      [{ name: "Thor", tutor: "Ana" }],
    );

    expect(fichas).toHaveLength(1);
    expect(fichas[0]).toEqual(
      expect.objectContaining({ name: "Mel", tutor: "Beto", arquivadoEm: "2026-12-21T14:30:00" }),
    );
    expect(fichas[0].atendimentos.map((a) => a.id)).toEqual([1, 2]);
  });

  it("sem arquivados devolve lista vazia", () => {
    expect(fichasArquivadas()).toEqual([]);
  });
});

describe("quandoArquivou", () => {
  it("mostra dia e hora, ou nada se a data não vier", () => {
    expect(quandoArquivou("2026-12-21T15:00:00Z")).toMatch(/^21\/12\/2026 às \d{2}:\d{2}$/);
    // Hora sem fuso vem do servidor em UTC.
    expect(quandoArquivou("2026-12-21T15:00:00")).toBe(quandoArquivou("2026-12-21T15:00:00Z"));
    expect(quandoArquivou("2026-12-21T15:00:00+00:00")).toBe(quandoArquivou("2026-12-21T15:00:00Z"));
    expect(quandoArquivou(null)).toBe("");
    expect(quandoArquivou("não é data")).toBe("");
  });
});

describe("clinicasComAcesso", () => {
  const p = (id, clinic_id, pet_id, status) => ({ id, clinic_id, pet_id, status, clinic_name: `Clínica ${clinic_id}` });

  it("fica só com os aprovados do pet, uma linha por clínica", () => {
    const pedidos = [
      p(9, 1, 5, "aprovado"),
      p(8, 1, 5, "aprovado"),
      p(7, 2, 5, "pendente"),
      p(6, 3, 5, "recusado"),
      p(5, 4, 5, "desfeito"),
      p(4, 5, 5, "cancelado"),
      p(10, 9, 5, "encerrado_clinica"),
      p(3, 6, 8, "aprovado"),
      p(2, 7, null, "aprovado"),
      p(1, 8, "5", "aprovado"),
    ];
    expect(clinicasComAcesso(pedidos, 5).map((x) => x.id)).toEqual([9, 1]);
    expect(clinicasComAcesso(pedidos, "8").map((x) => x.id)).toEqual([3]);
  });

  it("lista vazia ou resposta estranha não quebra", () => {
    expect(clinicasComAcesso(null, 5)).toEqual([]);
    expect(clinicasComAcesso([null, {}, { status: "aprovado" }], 5)).toEqual([]);
  });
});
