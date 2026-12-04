// Traduz o resultado do motor no caminho do dinheiro: o que entra, o que custa e o que sai de cada etapa.
import DecimalJs from "./vendor/decimal.js-10.6.0/decimal.mjs";
import { brl, usd, taxa, pct, fmt, unidades } from "./formato.mjs";

const D = DecimalJs.clone({ precision: 60, rounding: DecimalJs.ROUND_HALF_UP });
const etapas = (resultado) => Object.fromEntries(resultado.memoria.map((e) => [e.id, e]));
const zero = (texto) => Number(texto) === 0;

function caminhoDaCompra(resultado, adicionalUsd) {
  const r = resultado.recibo, c = r.custosBrl, m = etapas(resultado);
  const aposIof = new D(r.aporteBrl).minus(c.tributo).toFixed(2);
  const semSpread = new D(m.tributo.saidas.saldoAposTributoBrl).div(r.cotacaoReferenciaBrlPorUsd).toFixed(2);
  const iof = pct(m.tributo.entradas.tributoFracao), margem = pct(m.cambio.entradas.spreadFracao);
  const ref = taxa(r.cotacaoReferenciaBrlPorUsd), efetiva = taxa(r.cotacaoEfetivaBrlPorUsd);
  const sobraExata = resultado.posicao.saldoResidualUsd;
  const sobra = r.saldoResidualUsd === r.precoCotaUsd ? new D(sobraExata).toFixed(2, D.ROUND_DOWN) : r.saldoResidualUsd;
  const estrutura = new D(r.tarifaUsd).minus(adicionalUsd).toFixed(2);
  const valorSobraBrl = new D(r.aporteBrl).minus(r.valorCotasBrl).minus(c.total).toFixed(2);
  const fraseSobra = !zero(sobra) ? "os " + usd(sobra) + " que sobram são seus."
    : zero(sobraExata) ? "desta vez não sobrou nada." : "sobrou menos de um centavo de dólar.";
  return {
    operacao: "compra", inicial: r.aporteBrl, final: unidades(r.cotas), cotas: r.cotas, sobraUsd: sobra,
    custoBrl: c.total, dolaresUsd: r.convertidoUsd, precoCotaUsd: r.precoCotaUsd,
    referencia: r.cotacaoReferenciaBrlPorUsd, efetiva: r.cotacaoEfetivaBrlPorUsd,
    linhas: [
      { id: "iof", nome: "IOF simulado", custo: c.tributo, antes: brl(r.aporteBrl), depois: brl(aposIof),
        frase: "O imposto de faz de conta leva " + iof + ".",
        conta: brl(r.aporteBrl) + " × " + iof + " = " + brl(c.tributo) + "." },
      { id: "cambio", nome: "Câmbio", custo: null, antes: brl(aposIof), depois: usd(semSpread),
        frase: "Neste dia, o dólar vale " + ref + ".",
        conta: brl(aposIof) + " ÷ " + ref + " = " + usd(semSpread) + "." },
      { id: "spread", nome: "Spread", custo: c.spread, antes: usd(semSpread), depois: usd(r.convertidoUsd),
        frase: "Quem troca cobra " + margem + " por dólar.",
        conta: ref + " + " + margem + " = " + efetiva + ". " + brl(aposIof) + " ÷ " + efetiva + " = " + usd(r.convertidoUsd) + "." },
      { id: "taxa", nome: zero(adicionalUsd) ? "Taxa da estrutura" : "Taxas da estrutura e da instituição",
        custo: c.tarifa, antes: usd(r.convertidoUsd), depois: usd(r.liquidoUsd),
        frase: zero(adicionalUsd) ? "É fixa: sempre " + usd(r.tarifaUsd) + "."
          : "São " + usd(estrutura) + " da estrutura e " + usd(adicionalUsd) + " da instituição, para qualquer aporte.",
        conta: usd(r.convertidoUsd) + " − " + usd(r.tarifaUsd) + " = " + usd(r.liquidoUsd) + ". Em reais: "
          + usd(r.tarifaUsd) + " × " + ref + " = " + brl(c.tarifa) + "." },
      { id: "cotas", nome: "Arredondamento", custo: null, antes: usd(r.liquidoUsd), depois: unidades(r.cotas),
        frase: "Só se compra cota inteira, e " + fraseSobra,
        conta: usd(r.liquidoUsd) + " ÷ " + usd(r.precoCotaUsd) + ", só a parte inteira = " + unidades(r.cotas)
          + ". Sobra sem arredondar: US$ " + sobraExata.replace(".", ",").slice(0, 14) + "." },
    ],
    partes: [
      { id: "cotas", nome: "Virou cota", valor: r.valorCotasBrl },
      { id: "sobra", nome: "Sobra em dólar", valor: valorSobraBrl },
      { id: "iof", nome: "IOF simulado", valor: c.tributo },
      { id: "spread", nome: "Spread", valor: c.spread },
      { id: "taxa", nome: "Taxa", valor: c.tarifa },
    ],
  };
}

function caminhoDoResgate(resultado) {
  const r = resultado.recibo, c = r.custosBrl, m = etapas(resultado);
  const margem = pct(m.cambio.entradas.spreadFracao), ref = taxa(r.cotacaoReferenciaBrlPorUsd);
  const semSpread = new D(m.cambio.entradas.liquidoUsd).times(r.cotacaoReferenciaBrlPorUsd).toFixed(2);
  return {
    operacao: "resgate", inicial: null, final: brl(r.recebidoBrl), cotas: r.cotas, custoBrl: c.total,
    linhas: [
      { id: "cotas", nome: "Venda das cotas", custo: null, antes: unidades(r.cotas), depois: usd(r.brutoUsd),
        frase: zero(r.saldoResidualUsd) ? "Cada cota é vendida por " + usd(r.precoCotaUsd) + "."
          : "Cada cota é vendida por " + usd(r.precoCotaUsd) + ", e a sobra de " + usd(r.saldoResidualUsd) + " volta junto.",
        conta: unidades(r.cotas) + " × " + usd(r.precoCotaUsd) + " + " + usd(r.saldoResidualUsd) + " = " + usd(r.brutoUsd) + "." },
      { id: "taxa", nome: "Taxa de saída", custo: c.tarifa, antes: usd(r.brutoUsd), depois: usd(r.liquidoUsd),
        frase: "Sair também tem uma taxa fixa, de " + usd(r.tarifaUsd) + ".",
        conta: usd(r.brutoUsd) + " − " + usd(r.tarifaUsd) + " = " + usd(r.liquidoUsd) + "." },
      { id: "cambio", nome: "Câmbio", custo: null, antes: usd(r.liquidoUsd), depois: brl(semSpread),
        frase: "Seus dólares voltam a ser reais, a " + ref + " cada.",
        conta: usd(r.liquidoUsd) + " × " + ref + " = " + brl(semSpread) + "." },
      { id: "spread", nome: "Spread", custo: c.spread, antes: brl(semSpread), depois: brl(r.convertidoBrl),
        frase: "Na volta, quem troca paga " + margem + " a menos por dólar.",
        conta: ref + " − " + margem + " = " + taxa(r.cotacaoEfetivaBrlPorUsd) + ". " + usd(r.liquidoUsd) + " × "
          + taxa(r.cotacaoEfetivaBrlPorUsd) + " = " + brl(r.convertidoBrl) + "." },
      { id: "iof", nome: "Imposto simulado", custo: c.tributo, antes: brl(r.convertidoBrl), depois: brl(r.recebidoBrl),
        frase: zero(c.tributo) ? "Neste exemplo, a saída não tem imposto." : "O imposto simulado leva " + brl(c.tributo) + ".",
        conta: brl(r.convertidoBrl) + " − " + brl(c.tributo) + " = " + brl(r.recebidoBrl) + "." },
    ],
    partes: [
      { id: "cotas", nome: "Volta para você", valor: r.recebidoBrl },
      { id: "iof", nome: "Imposto simulado", valor: c.tributo },
      { id: "spread", nome: "Spread", valor: c.spread },
      { id: "taxa", nome: "Taxa", valor: c.tarifa },
    ],
  };
}

export const tracarCaminho = (resultado, adicionalUsd = 0) =>
  resultado.operacao === "compra" ? caminhoDaCompra(resultado, adicionalUsd) : caminhoDoResgate(resultado);

// O dinheiro inteiro são 100 massinhas. Diz quantas foram para cada parte.
export function contarMassinhas(partes) {
  const total = partes.reduce((s, p) => s + Number(p.valor), 0) || 1;
  return partes.filter((p) => Number(p.valor) > 0).map((p) => ({ ...p, n: 100 * Number(p.valor) / total }));
}

export function compararDias(a, b) {
  const cotas = Number(b.cotas) - Number(a.cotas);
  const custo = new D(b.custoBrl).minus(a.custoBrl);
  if (a.referencia === b.referencia) return "Os dois dias têm o mesmo dólar, então o resultado é igual.";
  const mudou = new D(b.referencia).gt(a.referencia) ? "mais caro" : "mais barato";
  const n = Math.abs(cotas);
  const efeito = cotas === 0 ? "A diferença não chegou a uma cota inteira."
    : "Por isso você recebe " + unidades(String(n)) + " a " + (cotas < 0 ? "menos" : "mais") + ".";
  const quanto = custo.isZero() ? "Os custos ficaram iguais."
    : "Os custos mudaram só " + brl(custo.abs().toFixed(2)) + ".";
  return "O dólar ficou " + mudou + ", e o mesmo dinheiro compra " + (mudou === "mais caro" ? "menos" : "mais")
    + " dólares. " + efeito + " " + quanto;
}

export function criarPerguntas(caminho) {
  const { custoBrl, cotas, sobraUsd, inicial, precoCotaUsd } = caminho;
  const iof = caminho.linhas[0].custo;
  const temSobra = !zero(sobraUsd);
  return [
    { id: "custo", texto: "Quanto você pagou de custo, no total?",
      opcoes: [{ texto: brl(iof) }, { texto: brl(custoBrl), certa: true }, { texto: brl(inicial) }],
      explica: "O custo total é " + brl(custoBrl) + ": IOF simulado, spread e taxa somados." },
    { id: "cotas", texto: "Por que você recebeu " + unidades(cotas) + "?",
      opcoes: [{ texto: "Porque, depois dos custos, o que restou em dólar compra essa quantidade inteira.", certa: true },
        { texto: "Porque todo mundo recebe a mesma quantidade." },
        { texto: "Porque o resto das cotas chega no mês que vem." }],
      explica: "Cada cota custa " + usd(precoCotaUsd) + ". Os dólares que restaram compram " + unidades(cotas) + "." },
    { id: "sobra", texto: temSobra ? "Onde ficaram os " + usd(sobraUsd) + " que sobraram?" : "E a sobra, onde ficou?",
      opcoes: [{ texto: "Foi cobrada como mais uma taxa." },
        { texto: "Sumiu no arredondamento." },
        { texto: temSobra ? "Continua minha, em dólar, na carteira." : "Desta vez não sobrou dinheiro para guardar.", certa: true }],
      explica: temSobra ? "A sobra não compra uma cota inteira, mas continua no seu nome, em dólar."
        : "Os dólares fecharam a conta. Quando sobra, o valor continua seu." },
  ];
}
