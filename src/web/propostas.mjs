export const instituicoes = [
  { id: "ipe", nome: "Ipê", spread: "0.02", adicional: 0 },
  { id: "farol", nome: "Farol", spread: "0.01", adicional: 5 },
  { id: "aurora", nome: "Aurora", spread: "0.005", adicional: 15 },
];
export function tabelaPropostas(base, referencia) {
  return {
    ...base,
    cenarios: instituicoes.map((i) => ({
      id: i.id,
      compra: {
        cotacaoReferenciaBrlPorUsd: referencia.venda,
        spreadFracao: i.spread,
        tarifaUsd: String(Number(base.compra.tarifaUsd) + i.adicional),
      },
      resgate: { cotacaoReferenciaBrlPorUsd: referencia.compra },
    })),
  };
}
export function referenciaDoDia(cambio, dia) {
  const valor = Number.isInteger(dia) ? cambio.dias[dia - 1] : undefined;
  return valor ? { dia, compra: valor, venda: valor } : null;
}
