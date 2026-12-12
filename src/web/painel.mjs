import { trajetoria } from "./rodadas.mjs";
import { desenharLinha } from "./grafico.mjs";
import { brl, usd, fmt, unidades, escapar } from "./formato.mjs";

const $ = (id) => document.getElementById(id);
const data = (texto) => {
  const d = new Date(texto);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR");
};

function desenharAno(posicao) {
  const pontos = trajetoria(posicao), inicial = Number(posicao.compra.precoCotaUsd);
  const valores = [inicial, ...pontos.map((p) => Number(p.preco))];
  const nomes = ["Compra", ...pontos.map((p) => p.mes)];
  desenharLinha($("dolarChart"), {
    valores, nomes, formatar: usd,
    descricao: "Preço da cota em dólar em doze meses. Começa em " + usd(inicial) + " e termina em " + usd(valores[12]) + ".",
    marcas: [{ i: 0, texto: usd(inicial), classe: "doRecibo" }, { i: 12, texto: usd(valores[12]) }],
  });
  $("anoTabela").innerHTML = nomes.map((n, i) => "<tr><th scope=row>" + escapar(n) + "</th><td>" + usd(valores[i]) + "</td></tr>").join("");
}

function desenharExtrato(posicoes) {
  const eventos = posicoes.flatMap((p) => {
    const meio = p.pagamento?.nome ?? "Pix";
    const itens = [{ titulo: p.estado === "aguardando" ? "Pagamento aguardando confirmação" : "Compra paga com " + meio,
      detalhe: unidades(p.posicao.cotas) + " pela " + p.nome, valor: "− " + brl(p.compra.aporteBrl), quando: p.comprada ?? p.criada }];
    if (p.venda?.recibo) itens.push({ titulo: "Resgate", detalhe: unidades(p.posicao.cotas) + " de volta",
      valor: "+ " + brl(p.venda.recibo.recebidoBrl), quando: p.encerrada });
    return itens;
  }).sort((a, b) => b.quando.localeCompare(a.quando)).slice(0, 12);
  $("activityList").innerHTML = '<ul class="extrato">' + eventos.map((e) => "<li><span><strong>" + escapar(e.titulo) + '</strong><small>'
    + escapar(e.detalhe) + ", " + data(e.quando) + '</small></span><b class="valorPrivado">' + escapar(e.valor) + "</b></li>").join("") + "</ul>";
}

export function iniciarPainel(listar) {
  function renderizar() {
    const posicoes = listar(), abertas = posicoes.filter((p) => p.estado === "aberta");
    const somar = (ler) => abertas.reduce((t, p) => t + Number(ler(p)), 0);
    $("saldoAplicado").textContent = brl(somar((p) => p.compra.aporteBrl));
    $("totalCotas").textContent = fmt(somar((p) => p.posicao.cotas), 0);
    $("saldoDolar").textContent = usd(somar((p) => p.compra.saldoResidualUsd));
    $("painelPosicao").hidden = !posicoes.length;
    if (!posicoes.length) return;
    desenharAno(abertas[0] ?? posicoes[0]);
    desenharExtrato(posicoes);
  }
  $("ocultarSaldo").onclick = (e) => {
    const oculto = document.body.classList.toggle("valoresOcultos");
    e.currentTarget.setAttribute("aria-pressed", String(oculto));
  };
  window.addEventListener("glina:carteira", renderizar);
  renderizar();
}
