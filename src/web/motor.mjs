import DecimalJs from "./vendor/decimal.js-10.6.0/decimal.mjs";

const Decimal = DecimalJs.clone({ precision: 60, rounding: DecimalJs.ROUND_HALF_UP });
const VALOR_BRASILEIRO = /^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/u;
const REAIS_DECIMAL = /^\d+(?:\.\d{1,2})?$/u;
const DECIMAL_CANONICO = /^\d+(?:\.\d+)?$/u;

export class ErroSimulacao extends Error {
  constructor(codigo, mensagem) {
    super(mensagem);
    this.name = "ErroSimulacao";
    this.codigo = codigo;
  }
}

function lerReais(entrada, codigo, campo) {
  const texto = typeof entrada === "string" ? entrada.trim().replace(/^R\$\s*/u, "") : "";
  let normalizado = texto;
  if (VALOR_BRASILEIRO.test(texto)) {
    normalizado = texto.replaceAll(".", "").replace(",", ".");
  } else if (!REAIS_DECIMAL.test(texto)) {
    throw new ErroSimulacao(codigo, `Informe o ${campo} em reais, com até duas casas decimais.`);
  }

  const valor = new Decimal(normalizado);
  if (valor.gte("1000000000000000")) {
    throw new ErroSimulacao(codigo, `O ${campo} aceita até 15 algarismos antes dos centavos.`);
  }
  return valor;
}

function lerDecimal(valor, codigo, campo) {
  if (typeof valor !== "string" || !DECIMAL_CANONICO.test(valor)) {
    throw new ErroSimulacao(codigo, `${campo} deve ser um decimal não negativo em texto.`);
  }
  return new Decimal(valor);
}

function lerRegras(parametros, id, operacao) {
  if (!parametros?.versao || !Array.isArray(parametros.cenarios)) {
    throw new ErroSimulacao("PARAMETROS_INVALIDOS", "Informe a tabela de parâmetros versionada.");
  }
  const cenario = parametros.cenarios.find((item) => item?.id === id);
  if (!cenario) {
    throw new ErroSimulacao("CENARIO_INVALIDO", "Escolha um cenário da tabela de parâmetros.");
  }

  const dados = { ...parametros[operacao], ...cenario[operacao] };
  const campos = [
    "cotacaoReferenciaBrlPorUsd", "tributoFracao", "spreadFracao", "tarifaUsd", "precoCotaUsd",
  ];
  const regras = Object.fromEntries(campos.map((campo) => [
    campo, lerDecimal(dados[campo], "PARAMETROS_INVALIDOS", campo),
  ]));
  if (
    regras.cotacaoReferenciaBrlPorUsd.lte(0) || regras.precoCotaUsd.lte(0)
    || regras.tributoFracao.gte(1) || regras.spreadFracao.gte(1)
  ) {
    throw new ErroSimulacao(
      "PARAMETROS_INVALIDOS",
      "Informe cotação e preço positivos, com tributo e spread abaixo de 100%.",
    );
  }
  return regras;
}

function valoresEmTexto(valores, casasDecimais) {
  return Object.fromEntries(
    Object.entries(valores).map(([campo, valor]) => [campo, valor.toFixed(casasDecimais)]),
  );
}

function etapa(id, formula, entradas, saidas) {
  return { id, formula, entradas: valoresEmTexto(entradas), saidas: valoresEmTexto(saidas) };
}

function calcularCustos(tributo, spread, tarifa) {
  return { tributo, spread, tarifa, total: tributo.plus(spread).plus(tarifa) };
}

// As parcelas exibidas precisam somar o total exibido. A sobra de até um centavo fica no
// spread ou, quando ele não comporta o ajuste, na maior parcela.
function custosEmCentavos(custos) {
  const c = Object.fromEntries(Object.entries(custos).map(([k, v]) => [k, v.toDecimalPlaces(2)]));
  const ajuste = c.total.minus(c.tributo).minus(c.spread).minus(c.tarifa);
  const alvo = c.spread.gte("0.02") ? "spread" : c.tributo.gt(c.tarifa) ? "tributo" : "tarifa";
  c[alvo] = c[alvo].plus(ajuste);
  return valoresEmTexto(c, 2);
}

function avaliarAlerta(custo, limiteBrl) {
  if (limiteBrl == null || (typeof limiteBrl === "string" && limiteBrl.trim() === "")) {
    return null;
  }
  const limite = lerReais(limiteBrl, "LIMITE_INVALIDO", "limite de custo");
  const excedente = custo.toDecimalPlaces(2).minus(limite);
  return {
    limiteBrl: limite.toFixed(2),
    excedeu: excedente.gt(0),
    excedenteBrl: Decimal.max(excedente, 0).toFixed(2),
  };
}

export function simularCompra(entrada, parametros, { cenario = "A", limiteBrl } = {}) {
  const aporteBrl = lerReais(entrada, "APORTE_INVALIDO", "aporte");
  if (aporteBrl.lte(0)) {
    throw new ErroSimulacao("APORTE_INVALIDO", "Informe um aporte maior que zero.");
  }
  const {
    cotacaoReferenciaBrlPorUsd: cotacaoReferencia, tributoFracao, spreadFracao,
    tarifaUsd, precoCotaUsd,
  } = lerRegras(parametros, cenario, "compra");

  const tributoBrl = aporteBrl.times(tributoFracao);
  const saldoAposTributoBrl = aporteBrl.minus(tributoBrl);
  const cotacaoEfetiva = cotacaoReferencia.times(spreadFracao.plus(1));
  const saldoAposTarifaBrl = saldoAposTributoBrl.minus(tarifaUsd.times(cotacaoEfetiva));
  if (saldoAposTarifaBrl.lte(0)) {
    throw new ErroSimulacao(
      "SALDO_INSUFICIENTE_TARIFA",
      "O valor convertido precisa ser maior que a tarifa de compra.",
    );
  }

  // A divisão inteira em reais evita decidir a quantidade com dólares já aproximados.
  const cotas = saldoAposTarifaBrl.divToInt(precoCotaUsd.times(cotacaoEfetiva));
  const valorCotasUsd = cotas.times(precoCotaUsd);
  const sobraNaCotacaoEfetivaBrl = saldoAposTarifaBrl.minus(valorCotasUsd.times(cotacaoEfetiva));
  const saldoResidualUsd = sobraNaCotacaoEfetivaBrl.div(cotacaoEfetiva);
  const convertidoUsd = saldoAposTributoBrl.div(cotacaoEfetiva);
  const liquidoUsd = saldoAposTarifaBrl.div(cotacaoEfetiva);

  const spreadBrl = saldoAposTributoBrl.times(cotacaoEfetiva.minus(cotacaoReferencia))
    .div(cotacaoEfetiva);
  const custos = calcularCustos(tributoBrl, spreadBrl, tarifaUsd.times(cotacaoReferencia));
  const valorCotasBrl = valorCotasUsd.times(cotacaoReferencia);
  const saldoResidualBrl = sobraNaCotacaoEfetivaBrl.times(cotacaoReferencia).div(cotacaoEfetiva);

  const recibo = {
    ...valoresEmTexto({
      aporteBrl, saldoAposTributoBrl, convertidoUsd, tarifaUsd, liquidoUsd, precoCotaUsd,
      valorCotasUsd, saldoResidualUsd, valorCotasBrl, saldoResidualBrl,
    }, 2),
    cotacaoReferenciaBrlPorUsd: cotacaoReferencia.toFixed(),
    cotacaoEfetivaBrlPorUsd: cotacaoEfetiva.toFixed(),
    cotas: cotas.toFixed(),
    custosBrl: custosEmCentavos(custos),
  };

  return {
    operacao: "compra",
    versao: parametros.versao,
    cenario,
    recibo,
    posicao: {
      versao: parametros.versao,
      cenario,
      cotas: recibo.cotas,
      saldoResidualUsd: saldoResidualUsd.toFixed(),
    },
    alerta: avaliarAlerta(custos.total, limiteBrl),
    memoria: [
      etapa("tributo", "Tributo = aporte × alíquota. Saldo = aporte − tributo.",
        { aporteBrl, tributoFracao }, { tributoBrl, saldoAposTributoBrl }),
      etapa("cambio", "Cotação efetiva = referência × (1 + spread). Dólares = saldo ÷ cotação efetiva.",
        { saldoAposTributoBrl, cotacaoReferenciaBrlPorUsd: cotacaoReferencia, spreadFracao },
        { cotacaoEfetivaBrlPorUsd: cotacaoEfetiva, convertidoUsd }),
      etapa("tarifa", "Dólares disponíveis = dólares convertidos − tarifa.",
        { convertidoUsd, tarifaUsd }, { liquidoUsd }),
      etapa("cotas", "Cotas inteiras = arredondar para baixo (dólares disponíveis ÷ preço). "
        + "Saldo residual = dólares disponíveis − (cotas × preço).",
        { liquidoUsd, precoCotaUsd }, { cotas, valorCotasUsd, saldoResidualUsd }),
      etapa("custos", "Spread em reais = dólares convertidos × (cotação efetiva − referência). "
        + "Tarifa em reais = tarifa em dólares × referência. Custo total = tributo + spread + tarifa.",
        {
          tributoBrl, convertidoUsd, tarifaUsd, cotacaoReferenciaBrlPorUsd: cotacaoReferencia,
          cotacaoEfetivaBrlPorUsd: cotacaoEfetiva,
        },
        { spreadBrl, tarifaBrl: custos.tarifa, custoTotalBrl: custos.total }),
    ],
  };
}

export function simularResgate(posicao, parametros, { limiteBrl } = {}) {
  if (!posicao) {
    throw new ErroSimulacao("POSICAO_INVALIDA", "Simule a compra para criar uma posição.");
  }
  if (posicao.versao !== parametros?.versao) {
    throw new ErroSimulacao("VERSAO_INCOMPATIVEL", "Use a versão de parâmetros da compra.");
  }
  const cotas = lerDecimal(posicao.cotas, "POSICAO_INVALIDA", "A quantidade de cotas");
  if (!cotas.isInteger()) {
    throw new ErroSimulacao("POSICAO_INVALIDA", "Informe uma quantidade inteira de cotas.");
  }
  const saldoResidualUsd = lerDecimal(posicao.saldoResidualUsd, "POSICAO_INVALIDA", "O saldo em dólar");
  const {
    cotacaoReferenciaBrlPorUsd: cotacaoReferencia, tributoFracao, spreadFracao,
    tarifaUsd, precoCotaUsd,
  } = lerRegras(parametros, posicao.cenario, "resgate");

  const valorVendaUsd = cotas.times(precoCotaUsd);
  const brutoUsd = valorVendaUsd.plus(saldoResidualUsd);
  const liquidoUsd = brutoUsd.minus(tarifaUsd);
  if (liquidoUsd.lte(0)) {
    throw new ErroSimulacao(
      "SALDO_INSUFICIENTE_TARIFA",
      "O saldo em dólares precisa ser maior que a tarifa de resgate.",
    );
  }

  const cotacaoEfetiva = cotacaoReferencia.times(new Decimal(1).minus(spreadFracao));
  const convertidoBrl = liquidoUsd.times(cotacaoEfetiva);
  const tributoBrl = convertidoBrl.times(tributoFracao);
  const recebidoBrl = convertidoBrl.minus(tributoBrl);
  const spreadBrl = liquidoUsd.times(cotacaoReferencia.minus(cotacaoEfetiva));
  const custos = calcularCustos(tributoBrl, spreadBrl, tarifaUsd.times(cotacaoReferencia));

  return {
    operacao: "resgate",
    versao: parametros.versao,
    cenario: posicao.cenario,
    recibo: {
      ...valoresEmTexto({
        precoCotaUsd, valorVendaUsd, saldoResidualUsd, brutoUsd, tarifaUsd,
        liquidoUsd, convertidoBrl, recebidoBrl,
      }, 2),
      cotacaoReferenciaBrlPorUsd: cotacaoReferencia.toFixed(),
      cotacaoEfetivaBrlPorUsd: cotacaoEfetiva.toFixed(),
      cotas: cotas.toFixed(),
      custosBrl: custosEmCentavos(custos),
    },
    alerta: avaliarAlerta(custos.total, limiteBrl),
    memoria: [
      etapa("venda", "Venda = cotas × preço da cota. Total em dólares = venda + saldo residual.",
        { cotas, precoCotaUsd, saldoResidualUsd }, { valorVendaUsd, brutoUsd }),
      etapa("tarifa", "Dólares disponíveis = total em dólares − tarifa de resgate.",
        { brutoUsd, tarifaUsd }, { liquidoUsd }),
      etapa("cambio", "Cotação efetiva = referência × (1 − spread). Reais = dólares × cotação efetiva.",
        { liquidoUsd, cotacaoReferenciaBrlPorUsd: cotacaoReferencia, spreadFracao },
        { cotacaoEfetivaBrlPorUsd: cotacaoEfetiva, convertidoBrl }),
      etapa("tributo", "Tributo = reais convertidos × alíquota. Você recebe = reais convertidos − tributo.",
        { convertidoBrl, tributoFracao }, { tributoBrl, recebidoBrl }),
      etapa("custos", "Spread em reais = dólares disponíveis × (referência − cotação efetiva). "
        + "Tarifa em reais = tarifa em dólares × referência. Custo total = tributo + spread + tarifa.",
        {
          tributoBrl, liquidoUsd, tarifaUsd, cotacaoReferenciaBrlPorUsd: cotacaoReferencia,
          cotacaoEfetivaBrlPorUsd: cotacaoEfetiva,
        },
        { spreadBrl, tarifaBrl: custos.tarifa, custoTotalBrl: custos.total }),
    ],
  };
}
