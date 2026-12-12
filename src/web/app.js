import { simularCompra, simularResgate } from "./motor.mjs";
import { instituicoes, tabelaPropostas, referenciaDoDia } from "./propostas.mjs";
import { tracarCaminho, contarMassinhas, compararDias } from "./caminho.mjs";
import { brl, usd, taxa, pct, fmt, unidades, escapar } from "./formato.mjs";
import { numeroDeMassinha, pilha } from "./massinhas.mjs";
import { desenharLinha } from "./grafico.mjs";
import { iniciarCena3D } from "./cena3d.mjs";
import { iniciarHistoria } from "./historia.mjs";
import { iniciarDesafio } from "./desafio.mjs";
import { iniciarCarteira } from "./carteira.mjs";
import { iniciarPainel } from "./painel.mjs";

const $ = (id) => document.getElementById(id);
const offline = globalThis.glinaOffline;
const SEM_OPERACAO = ["SALDO_INSUFICIENTE_TARIFA", "APORTE_INVALIDO"];
const estado = { proposta: "ipe", dia: 1, outroDia: 30, modo: "compra" };
let heroVisivel = true, reciboVisivel = false;
let base, cambio, atual = null, caminhoCompra = null, caminhoAtual = null, link = "";
let reiniciarDesafio = () => {}, cena3d = null, historia = null;

async function json(caminho) {
  if (offline) return offline.dados[caminho];
  const r = await fetch(caminho);
  if (!r.ok) throw Error("Falha ao carregar os dados.");
  return r.json();
}
const nomeProposta = (id) => instituicoes.find((i) => i.id === id)?.nome ?? "Exemplo C";
const adicional = (id) => instituicoes.find((i) => i.id === id)?.adicional ?? 0;

// O exemplo C do kit entra como uma quarta proposta, que só aparece quando alguém a escolhe.
function tabelaDoDia(dia) {
  const ref = referenciaDoDia(cambio, dia), tabela = tabelaPropostas(base, ref);
  const c = base.cenarios.find((x) => x.id === "C");
  tabela.cenarios.push({ id: "C", compra: { ...c.compra, cotacaoReferenciaBrlPorUsd: ref.venda },
    resgate: { cotacaoReferenciaBrlPorUsd: ref.compra } });
  return tabela;
}
function tentarCompra(dia, proposta) {
  try { return simularCompra($("aporte").value, tabelaDoDia(dia), { cenario: proposta }); }
  catch (e) { if (SEM_OPERACAO.includes(e.codigo)) return null; throw e; }
}

function mostrarResultado(c) {
  const compra = c.operacao === "compra", alvo = $("reciboTitulo");
  if (alvo.dataset.valor === c.final) return;
  alvo.dataset.valor = c.final;
  const numero = compra ? fmt(c.cotas, 0) : c.final.replace(/^R\$\s*/, "");
  alvo.innerHTML = '<span class="sr">' + c.final + '</span><span class="resultado" aria-hidden="true">' + (compra ? "" : "<b>R$</b>")
    + numeroDeMassinha(numero) + (compra ? "<b>" + (c.cotas === "1" ? "cota" : "cotas") + "</b>" : "") + "</span>";
}

function mostrarHeroResumo(resultado) {
  if (!resultado || !caminhoAtual) {
    $("heroDolar").textContent = "Informe um valor válido para ver a conversão em dólar.";
    $("heroResultado").textContent = "—";
    $("heroCusto").textContent = "";
    $("heroSobra").textContent = "";
    return;
  }
  const c = caminhoAtual, compra = c.operacao === "compra", r = resultado.recibo;
  if (compra) {
    $("heroDolar").textContent = "Seus " + brl(c.inicial) + " viram " + usd(r.liquidoUsd) + " líquidos";
    $("heroResultado").textContent = c.final;
    $("heroCusto").textContent = "Custo total: " + brl(c.custoBrl);
    $("heroSobra").textContent = Number(c.sobraUsd) > 0 ? "Sobra em dólar: " + usd(c.sobraUsd) : "Sem sobra em dólar";
  } else {
    $("heroDolar").textContent = "Ao resgatar " + unidades(c.cotas) + ", voltam";
    $("heroResultado").textContent = c.final;
    $("heroCusto").textContent = "Custo de saída: " + brl(c.custoBrl);
    $("heroSobra").textContent = "Inclui a sobra em dólar";
  }
}

function mostrarRecibo(resultado) {
  const c = caminhoAtual, compra = c.operacao === "compra", r = resultado.recibo;
  $("reciboTipo").textContent = compra ? "Seus " + brl(c.inicial) + " viram " + usd(c.dolaresUsd) + " e compram" : "Ao resgatar " + unidades(c.cotas) + ", você recebe";
  mostrarResultado(c);
  $("oQueE").textContent = compra && c.cotas === "0" ? "Depois dos custos ficaram " + usd(c.sobraUsd) + ", e uma cota em dólar custa " + usd(r.precoCotaUsd) + ". Tente um valor maior."
    : compra ? "Cota em dólar é um pedaço de fundo cotado em US$. Cada uma custa " + usd(r.precoCotaUsd) + "."
    : "É o dinheiro que volta para a sua conta, já sem os custos.";
  const massas = contarMassinhas(c.partes), achar = (id) => c.partes.find((p) => p.id === id);
  const cor = (id) => massas.filter((p) => p.id === id).map((p) => ({ ...p, n: 1 }));
  const total = c.partes.reduce((t, p) => t + Math.round(Number(p.valor) * 100), 0) / 100;
  const temSobra = compra && Number(c.sobraUsd) > 0;
  const linhas = [
    ["cotas", compra ? "Em " + unidades(c.cotas) : "Volta para você", achar("cotas").valor],
    ...(compra ? [["sobra", temSobra ? "Sobra: " + usd(c.sobraUsd) : "Sem sobra", achar("sobra").valor]] : []),
    ["custos", "Custo total", c.custoBrl],
  ];
  $("pilhas").innerHTML = '<div class="soma"><span>' + (compra ? "Seu dinheiro em 100 massinhas" : "Suas cotas em 100 massinhas") + "</span><b>" + brl(total) + "</b></div>" + pilha(massas)
    + '<div class="contas3">' + linhas.map(([id, nome, valor]) => '<p data-pilha="' + id + '"><span>' + (id === "custos" ? "" : pilha(cor(id))) + nome + "</span><b" + (id === "custos" ? ' id="totalCusto"' : "") + ">" + brl(valor) + "</b></p>").join("") + "</div>";
  $("caminhoTitulo").textContent = "A Lina explica cada passo";
  $("etapas").innerHTML = c.linhas.map((l) => '<div class="etapa"><h4>' + (l.custo === null ? "" : pilha(cor(l.id))) + l.nome + '</h4><p class="troca"><span>' + l.antes
    + '</span><i class="seta" aria-hidden="true"></i><span class="sr">virou</span><strong>' + l.depois + "</strong></p><p>" + l.frase + "</p><b>"
    + (l.custo === null ? "Sem custo" : "− " + brl(l.custo)) + "</b></div>").join("");
  $("contas").innerHTML = c.linhas.map((l) => "<li><strong>" + l.nome + "</strong> " + l.conta + "</li>").join("");
  $("contexto").textContent = nomeProposta(estado.proposta) + ", dia " + estado.dia + ", dólar a " + taxa(r.cotacaoReferenciaBrlPorUsd);
}

function mostrarDias() {
  const valores = cambio.dias.map(Number), dia = estado.outroDia;
  const a = caminhoCompra, compraB = tentarCompra(dia, estado.proposta);
  const b = compraB && tracarCaminho(compraB, adicional(estado.proposta));
  $("dia").value = dia;
  $("diaRotulo").textContent = "Comparar com o dia " + dia;
  const marcas = [{ i: estado.dia - 1, texto: "Recibo: " + taxa(valores[estado.dia - 1]), classe: "doRecibo" }];
  if (dia !== estado.dia) marcas.push({ i: dia - 1, texto: "Dia " + dia + ": " + taxa(valores[dia - 1]) });
  desenharLinha($("diasGrafico"), {
    valores, marcas, nomes: valores.map((_, i) => "Dia " + (i + 1)), formatar: taxa,
    descricao: "Preço do dólar em 30 dias, de " + taxa(Math.min(...valores)) + " a " + taxa(Math.max(...valores)) + ".",
    aoEscolher: (i) => { estado.outroDia = i + 1; mostrarDias(); },
  });
  $("diasFrase").textContent = !a || !b ? "Aumente o valor para comparar os dois dias."
    : dia === estado.dia ? "Este é o dia do seu recibo. Arraste para escolher outro." : compararDias(a, b);
  const linhas = [["Dólar do dia", (c) => taxa(c.referencia)], ["Você recebe", (c) => c.final],
    ["Custo total", (c) => brl(c.custoBrl)], ["Sobra", (c) => usd(c.sobraUsd)]];
  $("diasTabela").innerHTML = a && b ? "<thead><tr><td></td><th scope=col>Dia " + estado.dia + "</th><th scope=col>Dia " + dia + "</th></tr></thead><tbody>"
    + linhas.map(([n, f]) => "<tr><th scope=row>" + n + "</th><td>" + f(a) + "</td><td>" + f(b) + "</td></tr>").join("") + "</tbody>" : "";
  $("usarDia").textContent = "Usar o dia " + dia + " no recibo";
  $("usarDia").disabled = dia === estado.dia || !b;
}

function mostrarOfertas() {
  const itens = instituicoes.map((i) => ({ i, r: tentarCompra(estado.dia, i.id)?.recibo }));
  const custos = itens.filter((x) => x.r).map((x) => Number(x.r.custosBrl.total)), menor = Math.min(...custos);
  const lideres = itens.filter((x) => x.r && Number(x.r.custosBrl.total) === menor);
  $("insight").textContent = !lideres.length ? "Aumente o valor para comparar as instituições."
    : lideres.map((x) => x.i.nome).join(" e ") + (lideres.length > 1 ? " empatam no menor custo" : " cobra menos")
      + " para este valor. Taxa fixa pesa mais em valor pequeno; spread pesa mais em valor grande.";
  const coluna = (f) => itens.map((x) => '<td class="' + (x.i.id === estado.proposta ? "atual" : "") + '">' + (x.r ? f(x) : "–") + "</td>").join("");
  const linha = (nome, f) => "<tr><th scope=row>" + nome + "</th>" + coluna(f) + "</tr>";
  $("ofertas").innerHTML = "<thead><tr><td></td>" + itens.map(({ i }) => '<th scope=col class="' + (i.id === estado.proposta ? "atual" : "") + '">' + i.nome + "</th>").join("")
    + "</tr></thead><tbody>" + linha("Cotas", (x) => "<strong>" + fmt(x.r.cotas, 0) + "</strong>")
    + linha("Custo total", (x) => brl(x.r.custosBrl.total) + (lideres.includes(x) ? "<small>menor custo</small>" : ""))
    + linha("Spread", (x) => pct(x.i.spread)) + linha("Taxas fixas", (x) => usd(Number(base.compra.tarifaUsd) + x.i.adicional))
    + linha("Sobra", (x) => usd(x.r.saldoResidualUsd))
    + "<tr><td></td>" + coluna(({ i }) => { const usa = i.id === estado.proposta;
      return '<button type="button" data-id="' + i.id + '" aria-pressed="' + usa + '" aria-label="Usar ' + i.nome + ' no recibo">' + (usa ? "Em uso" : "Usar") + "</button>"; }) + "</tr></tbody>";
}

function mostrarParametros() {
  const t = tabelaDoDia(estado.dia), regra = (op) => ({ ...t[op], ...t.cenarios.find((c) => c.id === estado.proposta)[op] });
  const e = regra("compra"), s = regra("resgate");
  const linhas = [
    ["1", "IOF", pct(e.tributoFracao), pct(s.tributoFracao), "Na compra, sobre o valor em reais, antes da troca"],
    ["2", "Dólar do dia", taxa(e.cotacaoReferenciaBrlPorUsd), taxa(s.cotacaoReferenciaBrlPorUsd), "Reais por dólar"],
    ["3", "Spread", pct(e.spreadFracao), pct(s.spreadFracao), "Sobre o dólar do dia"],
    ["4", "Taxa fixa", usd(e.tarifaUsd), usd(s.tarifaUsd), "Em dólar, depois da troca"],
    ["5", "Preço da cota", usd(e.precoCotaUsd), usd(s.precoCotaUsd), "Em dólar, só cota inteira"],
  ];
  $("parametros").innerHTML = "<caption>" + nomeProposta(estado.proposta) + ", dia " + estado.dia + ", tabela versão " + escapar(base.versao)
    + "</caption><thead><tr><th scope=col>Ordem</th><th scope=col>O que é</th><th scope=col>Compra</th><th scope=col>Resgate</th><th scope=col>Sobre o quê</th></tr></thead><tbody>"
    + linhas.map(([n, ...c]) => "<tr><td>" + n + "</td><th scope=row>" + c[0] + "</th>" + c.slice(1).map((x) => "<td>" + x + "</td>").join("") + "</tr>").join("") + "</tbody>";
  $("regras").innerHTML = "<p><strong>Cotas em dólar.</strong> " + escapar(base.regraCotas) + "</p><p><strong>Centavos.</strong> " + escapar(base.precisao) + "</p>";
}

function montarLink(limite) {
  const u = new URL(location.href);
  u.hash = "";
  u.search = new URLSearchParams({ v: "2", aporte: atual.compra.recibo.aporteBrl, proposta: estado.proposta, dia: estado.dia,
    operacao: estado.modo, ...(limite.trim() && { limite: limite.trim() }) });
  return u.href;
}

function render() {
  let limite = $("limite").value, aviso = "", erroLimite = "";
  $("compartilhar").textContent = offline ? "Copiar resumo" : "Copiar link";
  for (const b of $("presets").children) b.setAttribute("aria-pressed", String(b.dataset.valor === $("aporte").value));
  const chave = (c) => c && [c.inicial, c.cotas, c.custoBrl, c.sobraUsd].join();
  const antes = chave(caminhoCompra);
  let resultadoAtual = null;
  try {
    const parametros = tabelaDoDia(estado.dia);
    const comprar = (limiteBrl) => simularCompra($("aporte").value, parametros, { cenario: estado.proposta, limiteBrl });
    let compra;
    try { compra = comprar(limite); }
    catch (e) {
      if (e.codigo !== "LIMITE_INVALIDO") throw e;
      erroLimite = e.message; limite = ""; compra = comprar();
    }
    let resultado = compra;
    if (estado.modo === "resgate") {
      try { resultado = simularResgate(compra.posicao, parametros, { limiteBrl: limite }); }
      catch (e) { estado.modo = "compra"; aviso = e.message; }
    }
    resultadoAtual = resultado;
    caminhoCompra = tracarCaminho(compra, adicional(estado.proposta));
    caminhoAtual = resultado === compra ? caminhoCompra : tracarCaminho(resultado);
    atual = { compra, parametros, nome: nomeProposta(estado.proposta), referencia: "Dia " + estado.dia };
    mostrarRecibo(resultado);
    const a = resultado.alerta;
    $("alerta").textContent = erroLimite || (!a ? "" : a.excedeu ? "O custo passou " + brl(a.excedenteBrl) + " do seu limite de " + brl(a.limiteBrl) + "."
      : "O custo está dentro do seu limite de " + brl(a.limiteBrl) + ".");
    $("alerta").classList.toggle("passou", Boolean(erroLimite || a?.excedeu));
    link = montarLink(limite);
    $("baixarMemoria").href = "data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(
      { aviso: base.aviso, instituicao: atual.nome, dia: estado.dia, parametros, ...resultado }, null, 2));
  } catch (e) {
    if (!e.codigo) throw e;
    aviso = e.message;
    atual = caminhoCompra = caminhoAtual = null;
    $("reciboTipo").textContent = "O recibo volta assim que o valor permitir a compra.";
    $("reciboTitulo").textContent = "Mude o valor";
    $("oQueE").textContent = "";
    delete $("reciboTitulo").dataset.valor;
  }
  mostrarHeroResumo(resultadoAtual);
  if (antes !== chave(caminhoCompra)) reiniciarDesafio();
  const compra = estado.modo === "compra";
  $("erro").textContent = aviso;
  $("aporte").setAttribute("aria-invalid", String(!atual));
  $("limite").setAttribute("aria-invalid", String(Boolean(erroLimite)));
  $("reciboCorpo").hidden = $("reciboDepois").hidden = !atual;
  $("abrirHistoria").disabled = !atual;
  $("iniciarRodada").hidden = !compra;
  $("iniciarRodada").disabled = !atual || atual.compra.posicao.cotas === "0";
  $("resgatar").textContent = compra ? "E se eu resgatar?" : "Voltar à compra";
  $("baixarMemoria").hidden = !atual;
  mostrarMarca();
  mostrarDias();
  mostrarOfertas();
  mostrarParametros();
  cena3d?.atualizarDados(caminhoAtual);
  historia?.atualizar();
}

function atualizarKyc() {
  const caso = $("kyc").value;
  const docs = [["Ficha cadastral", "ficha"], ["Comprovante de endereço", caso === "revisao" ? "endereco-divergente" : "endereco"],
    ["Declaração de origem do dinheiro", "origem"]];
  $("docs").innerHTML = "<ul>" + docs.map(([nome, arq]) => {
    const situacao = arq === "endereco-divergente" ? "Precisa de revisão" : caso === "pendente" && arq === "endereco" ? "Pendente" : "Recebido";
    const url = offline?.materiais[arq + ".txt"] ?? "./materiais/" + arq + ".txt";
    return "<li><span>" + (situacao === "Pendente" ? nome : '<a href="' + url + '" download="' + arq + '.txt">' + nome + "</a>") + "</span><b>" + situacao + "</b></li>";
  }).join("") + "</ul>";
  $("kycInfo").textContent = { completo: "Todos os documentos foram recebidos.",
    pendente: "Falta o comprovante de endereço. Peça o documento a Pessoa Alfa.",
    revisao: "O comprovante está em nome de Pessoa Beta. Peça a correção." }[caso];
}
function restaurar() {
  const q = new URLSearchParams(location.search);
  if (q.get("v") !== "2") return;
  if (q.has("aporte")) {
    const v = q.get("aporte");
    $("aporte").value = /^\d{1,15}(\.\d{1,2})?$/.test(v) ? fmt(v) : v;
  }
  if ([...instituicoes.map((i) => i.id), "C"].includes(q.get("proposta"))) estado.proposta = q.get("proposta");
  if (referenciaDoDia(cambio, Number(q.get("dia")))) estado.dia = Number(q.get("dia"));
  if (estado.dia === estado.outroDia) estado.outroDia = 1;
  if (q.has("limite")) { $("limite").value = q.get("limite").slice(0, 24); $("limite").closest("details").open = true; }
  if (q.get("operacao") === "resgate") estado.modo = "resgate";
}
function mostrarMarca() {
  const longe = !heroVisivel && !reciboVisivel;
  $("marca").classList.toggle("longe", longe);
  $("marcaTexto").textContent = longe && caminhoCompra ? brl(caminhoCompra.inicial) + " viram " + caminhoCompra.final : "Quanto vira em dólar?";
}
function irAoRecibo() {
  $("recibo-bloco").scrollIntoView({ block: "start" });
  $("reciboTitulo").focus({ preventScroll: true });
}
function mudarAporte() {
  estado.modo = "compra";
  if (estado.proposta === "C") estado.proposta = "ipe";
  render();
}

// Parallax suave de mouse para ilustrações da Lina (sombras projetadas movem em 1/4 da velocidade via CSS)
function iniciarParallaxMouse() {
  const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)");
  let pendente = false, nx = 0, ny = 0;
  const aplicar = () => {
    pendente = false;
    document.documentElement.style.setProperty("--px", nx.toFixed(4));
    document.documentElement.style.setProperty("--py", ny.toFixed(4));
  };
  window.addEventListener("pointermove", (e) => {
    if (reduzido.matches) return;
    nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    if (!pendente) { pendente = true; requestAnimationFrame(aplicar); }
  }, { passive: true });
  window.addEventListener("pointerleave", () => {
    nx = 0; ny = 0;
    if (!pendente) { pendente = true; requestAnimationFrame(aplicar); }
  }, { passive: true });
}

// Os botões só respondem depois dos dados. O que a pessoa digitou antes disso entra no primeiro cálculo.
try {
  [base, cambio] = await Promise.all([json("./dados/parametros-v1.json"), json("./dados/cambio-ficticio.json")]);
} catch (e) {
  $("reciboTitulo").textContent = "Sem dados";
  $("erro").textContent = "Não foi possível abrir os dados. Recarregue a página ou use o arquivo simulador-glina.html.";
  throw e;
}

cena3d = iniciarCena3D($("cena3d"), $("experiencia"));
historia = iniciarHistoria(() => caminhoCompra, cena3d, () => irAoRecibo());
iniciarParallaxMouse();

restaurar();
render();
atualizarKyc();

$("aporte").oninput = mudarAporte;
$("presets").onclick = (e) => { if (e.target.dataset.valor) { $("aporte").value = e.target.dataset.valor; mudarAporte(); } };
$("limite").oninput = () => render();
$("resgatar").onclick = () => { estado.modo = estado.modo === "compra" ? "resgate" : "compra"; render(); irAoRecibo(); };
$("dia").oninput = () => { estado.outroDia = Number($("dia").value); mostrarDias(); };
$("usarDia").onclick = () => {
  [estado.dia, estado.outroDia] = [estado.outroDia, estado.dia];
  estado.modo = "compra"; render(); irAoRecibo();
};
$("ofertas").onclick = (e) => {
  const b = e.target.closest("[data-id]");
  if (!b) return;
  estado.proposta = b.dataset.id; estado.modo = "compra"; render();
  $("ofertas").querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
};
$("exemplos").onclick = (e) => {
  const k = e.target.dataset.kit;
  if (!k) return;
  Object.assign(estado, { proposta: k === "C" ? "C" : "ipe", dia: k === "B" ? 30 : 1, outroDia: k === "B" ? 1 : 30, modo: "compra" });
  $("aporte").value = "10.200,00"; $("limite").value = "";
  render(); irAoRecibo();
};
$("compartilhar").onclick = async () => {
  const c = caminhoAtual;
  const texto = offline ? [$("reciboTipo").textContent + " " + c.final, ...c.linhas.map((l) => l.nome + ": " + l.antes + " virou " + l.depois),
    "Custo total: " + brl(c.custoBrl)].join("\n") : link;
  try { await navigator.clipboard.writeText(texto); $("compartilhar").textContent = offline ? "Resumo copiado" : "Link copiado"; }
  catch { window.prompt("Copie daqui", texto); }
};
$("kyc").onchange = atualizarKyc;
const abrirMenu = (aberto) => { $("menu").setAttribute("aria-expanded", String(aberto)); $("secoes").classList.toggle("aberto", aberto); };
$("menu").onclick = () => abrirMenu($("menu").getAttribute("aria-expanded") === "false");
$("secoes").onclick = () => abrirMenu(false);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("secoes").classList.contains("aberto")) { abrirMenu(false); $("menu").focus(); } });

// Longe do simulador e do recibo, o topo responde à pergunta do site com a simulação atual.
new IntersectionObserver(([e]) => { heroVisivel = e.isIntersecting; mostrarMarca(); }).observe($("simular"));
new IntersectionObserver(([e]) => { reciboVisivel = e.isIntersecting; mostrarMarca(); }).observe($("recibo"));

const carteira = iniciarCarteira(() => atual);
$("iniciarRodada").onclick = carteira.nova;
iniciarPainel(carteira.listar);
reiniciarDesafio = iniciarDesafio($("desafio"), () => caminhoCompra);
$("abrirHistoria").onclick = () => historia.abrir();
document.documentElement.dataset.pronto = "";
