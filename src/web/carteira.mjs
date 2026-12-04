import { brl, usd, taxa, unidades, escapar } from "./formato.mjs";
import { trajetoria, mercados, prepararRodada, confirmarPix, projetarSaida, resgatarRodada } from "./rodadas.mjs";

const PREFIXO = "glina:d02:rodada:v1:";
const CHAVE_CARTEIRA = "glina:d02:carteira:v1";
const estados = { aguardando: "Aguardando Pix", aberta: "Em carteira", resgatada: "Resgatada" };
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

  function ler(chave) {
    try {
      const item = JSON.parse(dados.ler(chave));
      if (item?.modelo === 1 && chave === PREFIXO + item.id && /^GLN-[0-9A-F]{16}$/.test(item.id)
        && Object.hasOwn(estados,item.estado) && typeof item.criada === "string" && typeof item.nome === "string"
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
      botao("resgatar","Concluir resgate simulado") + " " + botao("voltar","Voltar","");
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
      (lista.length ? lista.map((i) => '<button type="button" class="walletHistory" data-posicao="' + i.id + '" aria-pressed="' + (r.id === i.id) + '"><span><b>' + unidades(i.posicao.cotas) + '</b><small>' + escapar(i.nome) + ', ' + i.id.slice(-4) + '</small></span><small>' + estados[i.estado] + '</small></button>').join("") : '<p class="nota">Suas compras e seus resgates aparecem aqui.</p>');
    let tela;
    if (!r) {
      tela = '<h3>Sua carteira está vazia</h3><p>Compre com o valor do recibo. Depois, experimente resgatar com o dólar mais caro ou a cota mais barata.</p>' + botao("nova","Simular a compra com Pix");
    } else if (r.estado === "aguardando") {
      tela = cabecalho(r) + '<h3>Confirme o Pix de mentira</h3><p>Nenhum pagamento é enviado. As cotas ficam guardadas só neste navegador.</p>' +
        conjunto([["Valor do Pix",brl(r.compra.aporteBrl)],["Instituição",r.nome],["Você recebe",unidades(r.posicao.cotas)]]) +
        botao("pix","Confirmar Pix simulado") + ' <a href="#simular">Rever o recibo</a>';
    } else if (r.estado === "aberta" && emVenda) {
      tela = telaVenda(r);
    } else if (r.estado === "aberta") {
      tela = cabecalho(r) + '<h3><span class="valorPrivado">' + unidades(r.posicao.cotas) + '</span> na sua carteira</h3><p>O Pix simulado caiu. A sobra em dólar fica guardada junto com as cotas.</p>' +
        conjunto([["Você investiu",brl(r.compra.aporteBrl)],["Preço da cota",usd(r.compra.precoCotaUsd)],["Sobra em dólar",usd(r.compra.saldoResidualUsd)]]) +
        botao("vender","Simular o resgate") + ' ' + botao("nova","Comprar de novo","");
    } else {
      const v = r.venda;
      tela = cabecalho(r) + '<h3><span class="valorPrivado">' + brl(v.recibo.recebidoBrl) + '</span> de volta</h3><p>' + unidades(r.posicao.cotas) +
        (r.posicao.cotas === "1" ? ' vendida' : ' vendidas') + ' com o cenário “' + escapar(mercados[v.mercado]?.nome ?? "Escolhido") + (v.mes ? ", " + escapar(v.mes) : "") + '”. A sobra em dólar voltou junto.</p>' +
        conjunto([["Você investiu",brl(r.compra.aporteBrl)],["Custo de saída",brl(v.recibo.custosBrl.total)],["Diferença para o que investiu",dinheiro(v.diferencaBrl)]]) +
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
      const prox = acao === "pix" ? confirmarPix(r, agora) : resgatarRodada(r, mercado, livre, agora);
      if (prox !== r) {
        if (acao === "pix" && !dados.ler(CHAVE_CARTEIRA)) dados.gravar(CHAVE_CARTEIRA, identificador("CART-"));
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
    const btn = event.target.closest("[data-acao]");
    if (!btn) return;
    const acao = btn.dataset.acao;
    if (acao === "nova") return nova();
    if (acao === "pix" || acao === "resgatar") {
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
