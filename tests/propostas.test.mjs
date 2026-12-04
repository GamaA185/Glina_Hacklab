import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { tabelaPropostas, referenciaDoDia } from "../src/web/propostas.mjs";
import { simularCompra } from "../src/web/motor.mjs";

const ler = (nome) => JSON.parse(readFileSync(new URL("../src/web/dados/" + nome, import.meta.url)));
const base = ler("parametros-v1.json");
const cambio = ler("cambio-ficticio.json");

test("as propostas separam a tarifa fixa da margem no câmbio", () => {
  const t = tabelaPropostas(base, { compra: "5", venda: "5" });
  for (const [id, tarifa, cotas, saldo, custo] of [
    ["ipe", "10.00", "197", "0.00", "350.00"],
    ["farol", "15.00", "198", "4.60", "276.98"],
    ["aurora", "25.00", "198", "4.55", "277.24"],
  ]) {
    const r = simularCompra("10200", t, { cenario: id }).recibo;
    assert.deepEqual([r.tarifaUsd, r.cotas, r.saldoResidualUsd, r.custosBrl.total], [tarifa, cotas, saldo, custo]);
  }
});

test("o mês fictício reproduz os exemplos A no dia 1 e B no dia 30", () => {
  assert.equal(cambio.dias.length, 30);
  assert.match(cambio.aviso, /FICTÍCIO/);
  assert.ok(cambio.dias.every((v) => /^\d\.\d{2}$/.test(v)));
  for (const [dia, cotas, custo] of [[1, "197", "350.00"], [30, "179", "355.00"]]) {
    const r = simularCompra("10200", tabelaPropostas(base, referenciaDoDia(cambio, dia)), { cenario: "ipe" }).recibo;
    assert.deepEqual([r.cotas, r.custosBrl.total], [cotas, custo]);
  }
  for (const invalido of [0, 31, 1.5, NaN, "1"]) assert.equal(referenciaDoDia(cambio, invalido), null);
});
