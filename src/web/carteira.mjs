import { brl, usd, taxa, unidades, escapar } from "./formato.mjs";
import { trajetoria, mercados, prepararRodada, confirmarPagamento, projetarSaida, resgatarRodada } from "./rodadas.mjs";

const PREFIXO = "glina:d02:rodada:v1:";
const CHAVE_CARTEIRA = "glina:d02:carteira:v1";
const estados = { aguardando: "Aguardando pagamento", aberta: "Em carteira", resgatada: "Resgatada" };
const $ = (id) => document.getElementById(id);
const dinheiro = (v) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", signDisplay: "exceptZero" }).format(v);
const botao = (acao, texto, classe = "principal") =>
  '<button type="button" class="' + classe + '" data-acao="' + acao + '">' + texto + "</button>";
const conjunto = (itens) => '<dl class="walletValues">' + itens.map(([rotulo, valor]) =>
  "<div><dt>" + escapar(rotulo) + '</dt><dd class="valorPrivado">' + escapar(valor) + "</dd></div>").join("") + "</dl>";

function identificador(prefixo) {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return prefixo + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

function abrirArmazenamento() {
  const memoria = new Map();
  let disco = null;
  try { disco = localStorage; } catch { /* Conteúdo disponível durante a sessão. */ }
  return {
    ler(chave) {
      if (memoria.has(chave)) return memoria.get(chave);
      try { return disco?.getItem(chave) ?? null; } catch { return null; }
    },
    gravar(chave, valor) {
      try {
        if (!disco) throw Error();
        disco.setItem(chave, valor);
        memoria.delete(chave);
      } catch { memoria.set(chave, valor); }
    },
    chaves() {
      const chaves = new Set(memoria.keys());
      try { for (let i = 0; disco && i < disco.length; i++) chaves.add(disco.key(i)); } catch { /* Usar a memória. */ }
      return [...chaves].filter((item) => item?.startsWith(PREFIXO));
    },
    temporario() { return !disco || memoria.size > 0; },
  };
}

export function iniciarCarteira(obterCompra) {
  const dados = abrirArmazenamento();
  let selecionada = null;
  let emVenda = false;
  let abaPagamento = "pix"; // "pix" | "cartao"
  let tipoCartao = "cartao_credito"; // "cartao_credito" | "cartao_debito"

  function ler(chave) {
    try {
      const item = JSON.parse(dados.ler(chave));
      if (item?.modelo === 1 && chave === PREFIXO + item.id && /^GLN-[0-9A-F]{16}$/.test(item.id)
        && Object.hasOwn(estados, item.estado) && typeof item.criada === "string" && typeof item.nome === "string"
        && item.compra && item.posicao && /^\d+$/.test(item.posicao.cotas) && item.saidaBase
        && (item.estado !== "resgatada" || item.venda?.recibo)) return item;
    } catch { /* Uma entrada inválida não impede a leitura das outras rodadas. */ }
    return null;
  }
  const rodadas = () => dados.chaves().map(ler).filter(Boolean).sort((a, b) => b.criada.localeCompare(a.criada));
  const atual = () => ler(PREFIXO + selecionada);
  const salvar = (r) => dados.gravar(PREFIXO + r.id, JSON.stringify(r));

  function mensagem(texto = "") {
    $("walletMsg").textContent = texto || (dados.temporario() ? "Armazenamento indisponível. A carteira dura enquanto esta página estiver aberta." : "");
  }
  function abrirSecao() {
    $("walletTitle").focus({ preventScroll: true });
    $("carteira").scrollIntoView({ block: "start" });
  }
  function nova() {
    try {
      const contexto = obterCompra();
      const anterior = atual();
      if (!(anterior?.estado === "aguardando" && contexto &&
          anterior.nome === contexto.nome && anterior.referencia === contexto.referencia &&
          JSON.stringify(anterior.compra) === JSON.stringify(contexto.compra.recibo))) {
        const r = prepararRodada(contexto, identificador("GLN-"), new Date().toISOString());
        salvar(r);
        selecionada = r.id;
      }
      emVenda = false;
      render();
    } catch (e) { mensagem(e.message); }
    abrirSecao();
  }
  function cabecalho(r) {
    return '<p class="situacao">' + estados[r.estado] + ' <small>' + escapar(r.id) + '</small></p>';
  }
  function entradaLivre() {
    return { mes: $("mesVenda")?.value, ...Object.fromEntries(["dolar","cota","margem","tarifa"].map((campo) => [campo, $("livre-" + campo)?.value])) };
  }
  function telaPagamento(r) {
    const ehCartao = abaPagamento === "cartao";
    const modalidade = tipoCartao === "cartao_debito" ? "Débito" : "Crédito à vista";
    const blocoMetodo = ehCartao
      ? '<div class="cartao-painel">'
        + '<div class="cartao-mock" aria-hidden="true">'
          + '<div class="cartao-topo"><span>GLINA</span><span>' + (tipoCartao === "cartao_debito" ? "DÉBITO" : "CRÉDITO") + '</span></div>'
          + '<p class="cartao-numero">•••• •••• •••• 4242</p>'
          + '<div class="cartao-base"><span>PESSOA ALFA</span><span>12/30</span></div>'
        + '</div>'
        + '<div class="cartao-opcoes" role="group" aria-label="Modalidade do cartão">'
          + '<button type="button" data-cartao="cartao_credito" aria-pressed="' + (tipoCartao === "cartao_credito") + '">Crédito à vista</button>'
          + '<button type="button" data-cartao="cartao_debito" aria-pressed="' + (tipoCartao === "cartao_debito") + '">Débito</button>'
        + '</div>'
        + '<p class="nota">Sem taxa extra de cartão sobre o valor do recibo.</p>'
      + '</div>'
      : '<div class="pix-painel">'
        + '<p><strong>Chave Pix:</strong> <code>glina-dolar@exemplo.teste</code></p>'
        + '<p class="nota">Transferência instantânea.</p>'
      + '</div>';

    return cabecalho(r)
      + '<h3>Escolha a forma de pagamento</h3>'
      + '<p>Pague com Pix ou cartão para concluir a compra. Suas cotas em dólar ficam salvas no navegador.</p>'
      + '<div class="pagamento-tabs" role="tablist" aria-label="Forma de pagamento">'
        + '<button type="button" role="tab" data-meio="pix" aria-selected="' + (!ehCartao) + '" aria-pressed="' + (!ehCartao) + '">Pix</button>'
        + '<button type="button" role="tab" data-meio="cartao" aria-selected="' + ehCartao + '" aria-pressed="' + ehCartao + '">Cartão</button>'
      + '</div>'
      + blocoMetodo
      + conjunto([
        ["Valor da compra", brl(r.compra.aporteBrl)],
        ["Forma escolhida", ehCartao ? modalidade : "Pix"],
        ["Instituição", r.nome],
        ["Você recebe", unidades(r.posicao.cotas)],
      ])
      + '<div class="acoes-carteira">'
        + (ehCartao ? botao("cartao", "Confirmar cartão") : botao("pix", "Confirmar Pix"))
        + ' <a href="#recibo-bloco">Rever o recibo</a>'
      + '</div>';
  }
  function telaVenda(r) {
    const campos = [
      ["dolar","Dólar de saída (R$/US$)", r.saidaBase.cotacaoReferenciaBrlPorUsd],
      ["cota","Preço da cota (US$)", r.saidaBase.precoCotaUsd],
      ["margem","Spread de saída (%)", Number(r.saidaBase.spreadFracao) * 100],
      ["tarifa","Taxa de saída (US$)", r.saidaBase.tarifaUsd],
    ];
    return cabecalho(r) + '<h3>Quanto volta em reais?</h3><p>Você vende ' + unidades(r.posicao.cotas) +
      ' e a sobra de ' + usd(r.compra.saldoResidualUsd) + ' volta junto. Mude as condições para comparar.</p>' +
      '<label for="mercado">Cenário de resgate</label><select id="mercado">' +
      Object.entries(mercados).map(([k, v]) => '<option value="' + k + '">' + v.nome + '</option>').join("") +
      '</select><div id="cicloAnual" hidden><label for="mesVenda">Vender no fechamento de</label><select id="mesVenda">' +
      trajetoria(r).map((e,i) => '<option value="'+(i+1)+'"'+(i===11?' selected':'')+'>'+e.mes+'</option>').join('') +
      '</select></div><div id="camposLivres" class="marketFields" hidden>' + campos.map(([id, legenda, valor]) =>
        '<label>' + legenda + '<input id="livre-' + id + '" inputmode="decimal" value="' + String(valor).replace(".", ",") + '"></label>'
      ).join("") + '</div><div id="projecao" aria-live="polite"></div>' +
      botao("resgatar","Concluir resgate") + " " + botao("voltar","Voltar","");
  }
  function atualizarProjecao() {
    const seletor = $("mercado");
    if (!seletor) return;
    $("cicloAnual").hidden = seletor.value !== "anual";
    $("camposLivres").hidden = seletor.value !== "livre";
    const confirmar = $("walletContent").querySelector('[data-acao="resgatar"]');
    try {
      const v = projetarSaida(atual(), seletor.value, entradaLivre());
      const c = v.recibo;
      $("projecao").innerHTML = conjunto([["Preço da cota",usd(v.regras.precoCotaUsd)],["Dólar com spread",taxa(c.cotacaoEfetivaBrlPorUsd)],["Custo de saída",brl(c.custosBrl.total)]]) +
        '<div class="volta"><span>Você receberia</span><b class="valorPrivado">' + brl(c.recebidoBrl) + '</b><small>' +
        dinheiro(v.diferencaBrl) + ' em relação ao que você investiu, já com os custos.</small></div>';
      confirmar.disabled = false;
    } catch (e) {
      $("projecao").innerHTML = '<p class="erro">' + escapar(e.message) + '</p>';
      confirmar.disabled = true;
    }
  }
  function render() {
    const lista = rodadas();
    const r = lista.find((i) => i.id === selecionada) ?? lista[0];
    selecionada = r?.id ?? null;
    const carteira = dados.ler(CHAVE_CARTEIRA);
    const saldo = lista.filter((i) => i.estado === "aberta").reduce((n, i) => n + BigInt(i.posicao.cotas), 0n);
    $("walletList").innerHTML = (carteira ? '<p class="nota"><span class="valorPrivado">' + unidades(saldo.toString()) + '</span> na carteira ' + escapar(carteira) + '</p>' : "") +
      (lista.length ? lista.map((i) => '<button type="button" class="walletHistory" data-posicao="' + i.id + '" aria-pressed="' + (r.id === i.id) + '"><span><b>' + unidades(i.posicao.cotas) + '</b><small>' + escapar(i.nome) + (i.pagamento?.curto ? ' · ' + escapar(i.pagamento.curto) : '') + ', ' + i.id.slice(-4) + '</small></span><small>' + estados[i.estado] + '</small></button>').join("") : '<p class="nota">Suas compras e seus resgates aparecem aqui.</p>');
    let tela;
    if (!r) {
      tela = '<h3>Sua carteira está vazia</h3><p>Compre com o valor do recibo usando Pix ou cartão. Depois, experimente resgatar com o dólar mais caro ou a cota mais barata.</p>' + botao("nova","Comprar com Pix ou cartão");
    } else if (r.estado === "aguardando") {
      tela = telaPagamento(r);
    } else if (r.estado === "aberta" && emVenda) {
      tela = telaVenda(r);
    } else if (r.estado === "aberta") {
      const meio = r.pagamento?.nome ?? "Pix";
      tela = cabecalho(r) + '<h3><span class="valorPrivado">' + unidades(r.posicao.cotas) + '</span> na sua carteira</h3><p>Pagamento via <strong>' + escapar(meio) + '</strong> confirmado. A sobra em dólar fica guardada junto com as cotas.</p>' +
        conjunto([["Você investiu",brl(r.compra.aporteBrl)],["Forma de pagamento",meio],["Preço da cota",usd(r.compra.precoCotaUsd)],["Sobra em dólar",usd(r.compra.saldoResidualUsd)]]) +
        '<div class="acoes-carteira">' + botao("vender","Simular o resgate") + ' ' + botao("nova","Comprar de novo","") + '</div>';
    } else {
      const v = r.venda;
      const meio = r.pagamento?.nome ?? "Pix";
      tela = cabecalho(r) + '<h3><span class="valorPrivado">' + brl(v.recibo.recebidoBrl) + '</span> de volta</h3><p>' + unidades(r.posicao.cotas) +
        (r.posicao.cotas === "1" ? ' vendida' : ' vendidas') + ' com o cenário “' + escapar(mercados[v.mercado]?.nome ?? "Escolhido") + (v.mes ? ", " + escapar(v.mes) : "") + '”. A sobra em dólar voltou junto.</p>' +
        conjunto([["Você investiu",brl(r.compra.aporteBrl)],["Pago com",meio],["Custo de saída",brl(v.recibo.custosBrl.total)],["Diferença para o que investiu",dinheiro(v.diferencaBrl)]]) +
        '<p>Preço na venda ' + usd(v.regras.precoCotaUsd) + ' por cota, com o dólar a ' + taxa(v.recibo.cotacaoEfetivaBrlPorUsd) + '.</p>' +
        botao("nova","Comprar de novo");
    }
    $("walletContent").innerHTML = tela;
    mensagem();
    if (emVenda && r?.estado === "aberta") atualizarProjecao();
    window.dispatchEvent(new Event("glina:carteira"));
  }
  async function mudarEstado(acao, mercado, livre) {
    const id = selecionada;
    const confirmar = () => {
      const r = ler(PREFIXO + id);
      if (!r) return;
      const agora = new Date().toISOString();
      const prox = acao === "pix" ? confirmarPagamento(r, agora, "pix")
        : acao === "cartao" ? confirmarPagamento(r, agora, tipoCartao)
        : resgatarRodada(r, mercado, livre, agora);
      if (prox !== r) {
        if ((acao === "pix" || acao === "cartao") && !dados.ler(CHAVE_CARTEIRA)) dados.gravar(CHAVE_CARTEIRA, identificador("CART-"));
        salvar(prox);
      }
    };
    if (navigator.locks?.request) {
      try { await navigator.locks.request("glina-d02-carteira", confirmar); }
      catch (e) {
        if (e.name !== "SecurityError" && e.name !== "NotSupportedError") throw e;
        confirmar();
      }
    } else confirmar();
    emVenda = false;
    render();
    $("walletTitle").focus({ preventScroll: true });
  }
  $("walletContent").addEventListener("click", async (event) => {
    const aba = event.target.closest("[data-meio]");
    if (aba) {
      abaPagamento = aba.dataset.meio;
      render();
      return;
    }
    const modalidade = event.target.closest("[data-cartao]");
    if (modalidade) {
      tipoCartao = modalidade.dataset.cartao;
      render();
      return;
    }
    const btn = event.target.closest("[data-acao]");
    if (!btn) return;
    const acao = btn.dataset.acao;
    if (acao === "nova") return nova();
    if (acao === "pix" || acao === "cartao" || acao === "resgatar") {
      btn.disabled = true;
      try { await mudarEstado(acao, $("mercado")?.value, entradaLivre()); }
      catch (e) { btn.disabled = false; mensagem(e.message); }
      return;
    }
    emVenda = acao === "vender";
    render();
    if (emVenda) $("mercado").focus({ preventScroll: true });
  });
  $("walletContent").addEventListener("change", (e) => { if (["mercado","mesVenda"].includes(e.target.id)) atualizarProjecao(); });
  $("walletContent").addEventListener("input", (e) => { if (e.target.id.startsWith("livre-")) atualizarProjecao(); });
  $("walletList").addEventListener("click", (e) => {
    const item = e.target.closest("[data-posicao]");
    if (item) { selecionada = item.dataset.posicao; emVenda = false; render(); $("walletTitle").focus({ preventScroll: true }); }
  });
  window.addEventListener("storage", (e) => {
    if (e.key === null || e.key === CHAVE_CARTEIRA || e.key?.startsWith(PREFIXO)) { emVenda = false; render(); }
  });
  render();
  return { nova, listar: rodadas };
}
