import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { simularCompra } from "../src/web/motor.mjs";
import { tabelaPropostas } from "../src/web/propostas.mjs";
import { prepararRodada, confirmarPix, confirmarPagamento, projetarSaida, resgatarRodada } from "../src/web/rodadas.mjs";

const base = JSON.parse(readFileSync(new URL("../src/web/dados/parametros-v1.json", import.meta.url)));
function contexto(valor = "10200", cenario = "ipe", ref = { venda: "5.00", compra: "5.00" }) {
  const parametros = tabelaPropostas(base, ref);
  return { compra: simularCompra(valor, parametros, { cenario }), parametros, nome: cenario, referencia: "Kit" };
}
const nova = (c = contexto()) => prepararRodada(c, "GLN-0000000000000001", "2026-01-01");
test("a posição só abre após o Pix e mantém o identificador até um único resgate", () => {
  const p = nova();
  assert.equal(p.estado, "aguardando");
  assert.equal(resgatarRodada(p, "alta", {}, "a"), p);
  const aberta = confirmarPix(p, "b");
  assert.equal(confirmarPix(aberta, "c"), aberta);
  const fechada = resgatarRodada(aberta, "alta", {}, "d");
  assert.equal(fechada.id, p.id);
  assert.equal(fechada.estado, "resgatada");
  assert.equal(fechada.venda.recibo.recebidoBrl, "10564.40");
  assert.equal(fechada.venda.diferencaBrl, "364.40");
  assert.equal(resgatarRodada(fechada, "baixa", {}, "e"), fechada);
});
test("choques independentes afetam a saída e preservam a posição de entrada", () => {
  const r = nova();
  const copia = JSON.stringify(r);
  for (const [id, esperado] of [["base","9604.00"],["alta","10564.40"],["baixa","8643.60"],["cota","10086.65"],["queda","8638.70"],["combinado","9077.99"]]) {
    assert.equal(projetarSaida(r, id).recibo.recebidoBrl, esperado, id);
  }
  assert.equal(JSON.stringify(r), copia);
});
test("a cotação de saída usa o lado de compra quando ele difere do de venda", () => {
  const r = nova(contexto("10200", "farol", { venda: "5.24", compra: "5.20" }));
  assert.equal(r.compra.cotacaoReferenciaBrlPorUsd, "5.24");
  assert.equal(projetarSaida(r, "alta").regras.cotacaoReferenciaBrlPorUsd, "5.72");
});
test("variáveis livres conservam o saldo da compra e aceitam decimais brasileiros", () => {
  const r = nova(contexto("10200", "farol"));
  const v = projetarSaida(r, "livre", { dolar: "5,50", cota: "12", margem: "0", tarifa: "0" });
  assert.equal(v.recibo.saldoResidualUsd, "4.60");
  assert.equal(v.recibo.recebidoBrl, "13093.32");
  assert.equal(v.regras.spreadFracao, "0");
});
test("regras inválidas não encerram a rodada e zero cotas não gera um Pix", () => {
  const r = confirmarPix(nova(), "a");
  const campos = { dolar: "5", cota: "10", margem: "2", tarifa: "10" };
  for (const [campo, invalido] of [["dolar","0"],["cota","abc"],["margem","100"],["tarifa","-1"],["tarifa","1970"]]) {
    assert.throws(() => resgatarRodada(r, "livre", { ...campos, [campo]: invalido }, "b"));
  }
  assert.equal(r.estado, "aberta");
  assert.throws(() => nova(contexto("102")), /ao menos uma cota/);
});

test("a trajetória de 12 meses da cota em dólar varia por posição, conserva a trajetória e resgata pelo mês escolhido", async () => {
  const { trajetoria } = await import("../src/web/rodadas.mjs");
  const r = confirmarPix(nova(), "agora");
  const finais = new Set();
  for (let i = 0; i < 100; i++) {
    const rodada = { ...r, id: "GLN-" + i.toString(16).padStart(16,"0") };
    const meses = trajetoria(rodada);
    assert.equal(meses.length, 12);
    assert.deepEqual(meses, trajetoria(rodada));
    assert.ok(meses.some(m => m.retorno < 0));
    assert.ok(meses.every(m => Math.abs(m.retorno) <= 2.500000001));
    assert.ok(Math.abs(meses.reduce((f,m) => f*(1+m.retorno/100),1)-1.25)<1e-12);
    assert.equal(meses[11].preco,"12.50000000");
    finais.add(meses[0].preco);
  }
  assert.ok(finais.size > 1);
  const venda = resgatarRodada(r, "anual", {mes:"3"}, "depois").venda;
  assert.equal(venda.regras.precoCotaUsd,trajetoria(r)[2].preco);
  assert.equal(venda.mes,trajetoria(r)[2].mes);
  assert.throws(() => projetarSaida(r,"anual",{mes:"13"}));
});

test("confirma pagamento simulado por Pix, cartão de crédito ou débito e rejeita meio desconhecido", () => {
  const p = nova();
  const credito = confirmarPagamento(p, "2026-01-02", "cartao_credito");
  assert.equal(credito.estado, "aberta");
  assert.equal(credito.pagamento.metodo, "cartao_credito");
  assert.match(credito.pagamento.nome, /crédito/i);

  const debito = confirmarPagamento(p, "2026-01-02", "cartao_debito");
  assert.equal(debito.estado, "aberta");
  assert.equal(debito.pagamento.metodo, "cartao_debito");
  assert.match(debito.pagamento.nome, /débito/i);

  assert.throws(() => confirmarPagamento(p, "2026-01-02", "boleto"));
});
