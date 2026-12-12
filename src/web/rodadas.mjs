import DecimalJs from "./vendor/decimal.js-10.6.0/decimal.mjs";
import { simularResgate } from "./motor.mjs";

const D = DecimalJs.clone({ precision: 60, rounding: DecimalJs.ROUND_HALF_UP });
export const mercados = {
  base: { nome: "Mesmas condições", dolar: "1", cota: "1" },
  anual: { nome: "Projeção de 12 meses" },
  alta: { nome: "Dólar sobe 10%", dolar: "1.10", cota: "1" },
  baixa: { nome: "Dólar cai 10%", dolar: "0.90", cota: "1" },
  cota: { nome: "Cota sobe 5%", dolar: "1", cota: "1.05" },
  queda: { nome: "Cota cai 10%", dolar: "1", cota: "0.90" },
  combinado: { nome: "Dólar cai 10% e cota sobe 5%", dolar: "0.90", cota: "1.05" },
  livre: { nome: "Escolher os valores" },
};

export function prepararRodada(contexto, id, agora) {
  if (!contexto || contexto.compra.posicao.cotas === "0") {
    throw Error("Aumente o aporte até ele comprar ao menos uma cota.");
  }
  const { compra, parametros, nome, referencia } = contexto;
  const variante = parametros.cenarios.find((item) => item.id === compra.cenario);
  return {
    modelo: 1, id, criada: agora, estado: "aguardando", nome, referencia,
    posicao: { ...compra.posicao }, compra: { ...compra.recibo },
    saidaBase: { ...parametros.resgate, ...variante.resgate },
  };
}

export const MEIOS_PAGAMENTO = {
  pix: { id: "pix", nome: "Pix", curto: "Pix", detalhe: "Transferência instantânea" },
  cartao_credito: { id: "cartao_credito", nome: "Cartão de crédito", curto: "Cartão (crédito)", detalhe: "Crédito à vista · final 4242" },
  cartao_debito: { id: "cartao_debito", nome: "Cartão de débito", curto: "Cartão (débito)", detalhe: "Débito em conta · final 4242" },
};

export function confirmarPagamento(rodada, agora, meio = "pix") {
  if (rodada.estado !== "aguardando") return rodada;
  const escolha = MEIOS_PAGAMENTO[meio];
  if (!escolha) throw Error("Escolha Pix ou cartão para confirmar.");
  return {
    ...rodada,
    estado: "aberta",
    comprada: agora,
    pagamento: { metodo: escolha.id, nome: escolha.nome, curto: escolha.curto, detalhe: escolha.detalhe },
  };
}

export function confirmarPix(rodada, agora) {
  return confirmarPagamento(rodada, agora, "pix");
}

function decimalDigitado(texto, nome) {
  const entrada = String(texto ?? "").trim();
  const s = /^\d{1,3}(?:\.\d{3})+,\d{1,8}$/.test(entrada)
    ? entrada.replaceAll(".", "").replace(",", ".") : entrada.replace(",", ".");
  if (!/^\d{1,12}(?:\.\d{1,8})?$/.test(s)) throw Error("Revise " + nome + ". Use um valor positivo ou zero, com até oito casas decimais.");
  return new D(s);
}

export function condicoesDoMercado(base, mercado, livre = {}) {
  const escolha = mercados[mercado];
  if (!escolha) throw Error("Selecione um cenário de mercado.");
  if (mercado === "livre") {
    const dolar = decimalDigitado(livre.dolar, "o dólar de referência");
    const cota = decimalDigitado(livre.cota, "o preço da cota");
    const margem = decimalDigitado(livre.margem, "o spread de saída");
    const tarifa = decimalDigitado(livre.tarifa, "a taxa de saída");
    if (dolar.lte(0) || cota.lte(0) || margem.gte(100)) throw Error("O dólar e a cota devem ser positivos. O spread deve ficar abaixo de 100%.");
    return { ...base, cotacaoReferenciaBrlPorUsd: dolar.toFixed(), precoCotaUsd: cota.toFixed(),
      spreadFracao: margem.div(100).toFixed(), tarifaUsd: tarifa.toFixed() };
  }
  return { ...base,
    cotacaoReferenciaBrlPorUsd: new D(base.cotacaoReferenciaBrlPorUsd).times(escolha.dolar).toFixed(),
    precoCotaUsd: new D(base.precoCotaUsd).times(escolha.cota).toFixed(),
  };
}

// A semente da posição reproduz a trajetória ao reabrir a carteira.
export function trajetoria(rodada) {
  let semente = parseInt(rodada.id.slice(-8), 16) >>> 0;
  function sortear() {
    semente = (Math.imul(semente, 1664525) + 1013904223) >>> 0;
    return (semente + 0.5) / 4294967296;
  }
  const teto = Math.log1p(.025), piso = Math.log1p(-.025);
  const passos = [Math.log1p(-(.001 + .024 * sortear()))];
  let restante = Math.log(1.25) - passos[0];
  // Em escala logarítmica os retornos se somam. Reserve espaço para os meses restantes.
  for (let faltam = 11; faltam > 0; faltam--) {
    const min = Math.max(piso, restante - (faltam - 1) * teto);
    const max = Math.min(teto, restante - (faltam - 1) * piso);
    const passo = min + (max - min) * sortear();
    passos.push(passo);
    restante -= passo;
  }
  for (let i = passos.length - 1; i > 0; i--) {
    const j = Math.floor(sortear() * (i + 1));
    [passos[i], passos[j]] = [passos[j], passos[i]];
  }
  const inicial = new D(rodada.compra.precoCotaUsd);
  let soma = 0;
  return passos.map((passo, i) => {
    soma += passo;
    const preco = inicial.times(i === 11 ? "1.25" : Math.exp(soma)).toFixed(8);
    const mes = new Intl.DateTimeFormat("pt-BR", {month:"short",year:"numeric",timeZone:"UTC"})
      .format(Date.UTC(2026, 11 + i, 15));
    return { mes, retorno: Math.expm1(passo) * 100, preco };
  });
}

export function projetarSaida(rodada, mercado, livre) {
  let etapa;
  if (mercado === "anual") {
    etapa = trajetoria(rodada)[Number(livre?.mes ?? 12) - 1];
    if (!etapa) throw Error("Escolha um dos doze meses.");
  }
  const regras = etapa ? { ...rodada.saidaBase, precoCotaUsd: etapa.preco }
    : condicoesDoMercado(rodada.saidaBase, mercado, livre);
  const tabela = { versao: rodada.posicao.versao, resgate: regras, cenarios: [{ id: rodada.posicao.cenario }] };
  const { recibo } = simularResgate(rodada.posicao, tabela);
  const diferenca = new D(recibo.recebidoBrl).minus(rodada.compra.aporteBrl);
  return { mercado, ...(etapa && { mes: etapa.mes }), regras, recibo, diferencaBrl: diferenca.toFixed(2) };
}

export function resgatarRodada(rodada, mercado, livre, agora) {
  if (rodada.estado !== "aberta") return rodada;
  return { ...rodada, estado: "resgatada", encerrada: agora, venda: projetarSaida(rodada, mercado, livre) };
}
