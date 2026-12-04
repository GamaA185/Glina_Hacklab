import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { simularCompra, simularResgate } from "../src/web/motor.mjs";

const parametros = JSON.parse(readFileSync(
  new URL("../src/web/dados/parametros-v1.json", import.meta.url), "utf8",
));

// A e B vêm do kit oficial. C e os valores de resgate foram conferidos à mão.
const cenarios = [
  {
    id: "A", cambio: "5.1", convertido: "1980.00", liquido: "1970.00",
    cotas: "197", saldo: "0.00", tarifa: "50.00", custo: "350.00",
    cambioVenda: "4.9", liquidoVenda: "1960.00", resgate: "9604.00", custoVenda: "246.00",
  },
  {
    id: "B", cambio: "5.61", convertido: "1800.00", liquido: "1790.00",
    cotas: "179", saldo: "0.00", tarifa: "55.00", custo: "355.00",
    cambioVenda: "5.39", liquidoVenda: "1780.00", resgate: "9594.20", custoVenda: "250.80",
  },
  {
    id: "C", cambio: "5.1", convertido: "1980.00", liquido: "1965.00",
    cotas: "196", saldo: "5.00", tarifa: "75.00", custo: "375.00",
    cambioVenda: "4.9", liquidoVenda: "1955.00", resgate: "9579.50", custoVenda: "245.50",
  },
];

for (const esperado of cenarios) {
  test(`compra no cenário ${esperado.id} confere com o gabarito`, () => {
    const { recibo, posicao } = simularCompra("R$ 10.200,00", parametros, { cenario: esperado.id });
    assert.equal(recibo.aporteBrl, "10200.00");
    assert.equal(recibo.saldoAposTributoBrl, "10098.00");
    assert.equal(recibo.cotacaoEfetivaBrlPorUsd, esperado.cambio);
    assert.equal(recibo.convertidoUsd, esperado.convertido);
    assert.equal(recibo.liquidoUsd, esperado.liquido);
    assert.equal(recibo.cotas, esperado.cotas);
    assert.equal(recibo.saldoResidualUsd, esperado.saldo);
    assert.deepEqual(recibo.custosBrl, {
      tributo: "102.00", spread: "198.00", tarifa: esperado.tarifa, total: esperado.custo,
    });
    assert.equal(posicao.cenario, esperado.id);
    assert.equal(posicao.versao, parametros.versao);
  });

  test(`resgate no cenário ${esperado.id} converte a venda e o saldo restante`, () => {
    const { posicao } = simularCompra("10200.00", parametros, { cenario: esperado.id });
    const { recibo } = simularResgate(posicao, parametros);
    assert.equal(recibo.cotacaoEfetivaBrlPorUsd, esperado.cambioVenda);
    assert.equal(recibo.saldoResidualUsd, esperado.saldo);
    assert.equal(recibo.liquidoUsd, esperado.liquidoVenda);
    assert.equal(recibo.recebidoBrl, esperado.resgate);
    assert.equal(recibo.custosBrl.tributo, "0.00");
    assert.equal(recibo.custosBrl.total, esperado.custoVenda);
  });
}

test("aceita os formatos brasileiro e decimal reproduzível", () => {
  const esperado = simularCompra("10200.00", parametros);
  for (const entrada of ["10.200", "10200,0", "  R$\u00a010.200,00  "]) {
    assert.deepEqual(simularCompra(entrada, parametros), esperado);
  }
});

test("rejeita aporte vazio, zero, negativo ou mal formatado", () => {
  for (const entrada of ["", "0,00", "-100", "abc", "1.23,45", "1,234", "1e3", 100]) {
    assert.throws(() => simularCompra(entrada, parametros), { codigo: "APORTE_INVALIDO" });
  }
});

test("bloqueia compra se o saldo convertido for menor ou igual à tarifa", () => {
  assert.throws(() => simularCompra("51,51", parametros), { codigo: "SALDO_INSUFICIENTE_TARIFA" });
  const regras = structuredClone(parametros);
  regras.compra.tributoFracao = "0.00";
  regras.compra.spreadFracao = "0.00";
  assert.throws(() => simularCompra("50,00", regras), { codigo: "SALDO_INSUFICIENTE_TARIFA" });
});

test("retém a sobra em dólar com zero ou mais cotas", () => {
  const compra = simularCompra("1.020,00", parametros).recibo;
  assert.equal(compra.cotas, "18");
  assert.equal(compra.saldoResidualUsd, "8.00");
  const semCotas = simularCompra("102,00", parametros).recibo;
  assert.equal(semCotas.cotas, "0");
  assert.equal(semCotas.saldoResidualUsd, "9.80");
});

test("define a quantidade de cotas antes de arredondar valores para exibição", () => {
  const abaixo = simularCompra("103,03", parametros);
  assert.equal(abaixo.recibo.saldoResidualUsd, "10.00");
  assert.equal(abaixo.recibo.cotas, "0");
  assert.throws(() => simularResgate(abaixo.posicao, parametros), {
    codigo: "SALDO_INSUFICIENTE_TARIFA",
  });
  const acima = simularCompra("103,04", parametros);
  assert.equal(acima.recibo.cotas, "1");
  assert.equal(acima.recibo.saldoResidualUsd, "0.00");
  const posicao = JSON.parse(JSON.stringify(acima.posicao));
  assert.equal(simularResgate(posicao, parametros).recibo.recebidoBrl, "0.01");
});

test("exibe centavos com metade para cima e mantém o valor original na memória", () => {
  const { recibo, memoria } = simularCompra("100,50", parametros);
  assert.equal(recibo.custosBrl.tributo, "1.01");
  assert.deepEqual(memoria[0].entradas, { aporteBrl: "100.5", tributoFracao: "0.01" });
  assert.deepEqual(memoria[0].saidas, { tributoBrl: "1.005", saldoAposTributoBrl: "99.495" });
});

test("registra fórmulas, entradas e saídas nas duas direções", () => {
  const compra = simularCompra("10200.00", parametros, { cenario: "C" });
  const resgate = simularResgate(compra.posicao, parametros);
  assert.deepEqual(compra.memoria.map(({ id }) => id), ["tributo", "cambio", "tarifa", "cotas", "custos"]);
  assert.deepEqual(resgate.memoria.map(({ id }) => id), ["venda", "tarifa", "cambio", "tributo", "custos"]);
  for (const passo of [...compra.memoria, ...resgate.memoria]) {
    assert.ok(passo.formula && Object.keys(passo.entradas).length && Object.keys(passo.saidas).length);
  }
  assert.deepEqual(resgate.memoria[0].saidas, { valorVendaUsd: "1960", brutoUsd: "1965" });
  assert.equal(resgate.memoria[4].saidas.custoTotalBrl, "245.5");
});

test("compara o alerta da compra em centavos e aceita limite opcional", () => {
  assert.equal(simularCompra("10200.00", parametros).alerta, null);
  assert.equal(simularCompra("10200.00", parametros, { limiteBrl: " " }).alerta, null);
  for (const [limiteBrl, excedeu, excedenteBrl] of [
    ["349,99", true, "0.01"], ["350,00", false, "0.00"], ["350,01", false, "0.00"],
  ]) {
    const { alerta } = simularCompra("10200.00", parametros, { limiteBrl });
    assert.equal(alerta.excedeu, excedeu);
    assert.equal(alerta.excedenteBrl, excedenteBrl);
  }
  assert.throws(() => simularCompra("10200.00", parametros, { limiteBrl: "-1" }), {
    codigo: "LIMITE_INVALIDO",
  });
});

test("o custo exibido governa o alerta quando o valor do cálculo tem frações de centavo", () => {
  const compra = simularCompra("103,04", parametros, { limiteBrl: "53,03" });
  assert.equal(compra.recibo.custosBrl.total, "53.03");
  assert.equal(compra.alerta.excedeu, false);
});

test("no resgate o limite acompanha o custo de saída", () => {
  const { posicao } = simularCompra("10200.00", parametros);
  const abaixo = simularResgate(posicao, parametros, { limiteBrl: "245,99" });
  const igual = simularResgate(posicao, parametros, { limiteBrl: "246,00" });
  assert.equal(abaixo.alerta.excedeu, true);
  assert.equal(abaixo.alerta.excedenteBrl, "0.01");
  assert.equal(igual.alerta.excedeu, false);
});

test("bloqueia resgate com saldo exatamente igual à tarifa", () => {
  const { posicao } = simularCompra("10200.00", parametros);
  posicao.cotas = "1";
  assert.throws(() => simularResgate(posicao, parametros), { codigo: "SALDO_INSUFICIENTE_TARIFA" });
});

test("rejeita cenário desconhecido, parâmetros inválidos e posições incompatíveis", () => {
  assert.throws(() => simularCompra("10200.00", parametros, { cenario: "D" }), {
    codigo: "CENARIO_INVALIDO",
  });
  const regras = structuredClone(parametros);
  regras.resgate.spreadFracao = "1.00";
  const { posicao } = simularCompra("10200.00", regras);
  assert.throws(() => simularResgate(posicao, regras), { codigo: "PARAMETROS_INVALIDOS" });
  assert.throws(() => simularResgate({ ...posicao, cotas: "1.5" }, parametros), {
    codigo: "POSICAO_INVALIDA",
  });
  assert.throws(() => simularResgate({ ...posicao, versao: "2.0" }, parametros), {
    codigo: "VERSAO_INCOMPATIVEL",
  });
});
