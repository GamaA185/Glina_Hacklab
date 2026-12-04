import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { simularCompra, simularResgate } from "../src/web/motor.mjs";
import { tabelaPropostas, instituicoes } from "../src/web/propostas.mjs";
import { tracarCaminho, contarMassinhas, compararDias, criarPerguntas } from "../src/web/caminho.mjs";

const base = JSON.parse(readFileSync(new URL("../src/web/dados/parametros-v1.json", import.meta.url)));
const tabela = (v = "5.00") => tabelaPropostas(base, { compra: v, venda: v });
const compra = (aporte, id = "ipe", v) => simularCompra(aporte, tabela(v), { cenario: id });
const limpo = (t) => t.replaceAll(" ", " ");
const centavos = (t) => Math.round(Number(t) * 100);

test("o recibo mostra entrada, custo e saída das cinco etapas do enunciado", () => {
  const c = tracarCaminho(compra("10200"));
  assert.deepEqual(c.linhas.map((l) => [l.id, l.custo, limpo(l.antes), limpo(l.depois)]), [
    ["iof", "102.00", "R$ 10.200,00", "R$ 10.098,00"],
    ["cambio", null, "R$ 10.098,00", "US$ 2.019,60"],
    ["spread", "198.00", "US$ 2.019,60", "US$ 1.980,00"],
    ["taxa", "50.00", "US$ 1.980,00", "US$ 1.970,00"],
    ["cotas", null, "US$ 1.970,00", "197 cotas"],
  ]);
  assert.equal(c.custoBrl, "350.00");
  assert.match(limpo(tracarCaminho(compra("10200", "farol"), 5).linhas[3].frase), /US\$ 10,00 da estrutura e US\$ 5,00 da instituição/);
});

test("os valores exibidos somam o aporte e o custo total em qualquer centavo", () => {
  for (let i = 0; i < 3000; i++) {
    const aporte = (200 + i * 7.37).toFixed(2);
    for (const { id, adicional } of instituicoes) {
      const r = compra(aporte, id), c = tracarCaminho(r, adicional), k = r.recibo.custosBrl;
      assert.equal(centavos(k.tributo) + centavos(k.spread) + centavos(k.tarifa), centavos(k.total), aporte + id);
      assert.equal(c.partes.reduce((s, p) => s + centavos(p.valor), 0), centavos(aporte), aporte + id);
      assert.ok(c.partes.every((p) => Number(p.valor) >= 0), aporte + id);
      for (let n = 1; n < 5; n++) assert.equal(c.linhas[n].antes, c.linhas[n - 1].depois);
    }
  }
});

test("as cem massinhas representam o dinheiro inteiro", () => {
  for (const [aporte, id] of [["10200", "ipe"], ["1000", "ipe"], ["60", "farol"], ["999999.99", "aurora"]]) {
    let caminho;
    try { caminho = tracarCaminho(compra(aporte, id)); } catch { continue; }
    const n = contarMassinhas(caminho.partes);
    assert.ok(Math.abs(n.reduce((s, p) => s + p.n, 0) - 100) < 1e-6);
  }
  const n = Object.fromEntries(contarMassinhas(tracarCaminho(compra("10200")).partes).map((p) => [p.id, p.n]));
  assert.ok(Math.abs(n.iof - 1) < 1e-6 && Math.abs(n.cotas - 9850 / 102) < 1e-6 && n.sobra === undefined);
});

test("a comparação separa o preço do dólar dos custos", () => {
  const a = tracarCaminho(compra("10200")), b = tracarCaminho(compra("10200", "ipe", "5.50"));
  assert.equal(limpo(compararDias(a, b)), "O dólar ficou mais caro, e o mesmo dinheiro compra menos dólares. "
    + "Por isso você recebe 18 cotas a menos. Os custos mudaram só R$ 5,00.");
  assert.match(compararDias(b, a), /mais barato.*18.cotas a mais/);
  assert.match(compararDias(a, a), /igual/);
});

test("o resgate encadeia as etapas e termina no valor do motor", () => {
  const r = simularResgate(compra("10200", "farol").posicao, tabela()), c = tracarCaminho(r);
  assert.equal(c.linhas.at(-1).depois, c.final);
  for (let n = 1; n < 5; n++) assert.equal(c.linhas[n].antes, c.linhas[n - 1].depois);
});

test("cada pergunta tem uma resposta certa, com e sem sobra", () => {
  for (const id of ["ipe", "farol"]) {
    const p = criarPerguntas(tracarCaminho(compra("10200", id)));
    assert.equal(p.length, 3);
    for (const q of p) {
      assert.equal(q.opcoes.filter((o) => o.certa).length, 1);
      assert.equal(new Set(q.opcoes.map((o) => o.texto)).size, 3);
    }
  }
  assert.match(limpo(criarPerguntas(tracarCaminho(compra("10200", "farol")))[2].texto), /US\$ 4,60/);
});
