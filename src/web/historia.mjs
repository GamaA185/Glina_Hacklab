import { brl, unidades } from "./formato.mjs";
import { contarMassinhas } from "./caminho.mjs";
import { pilha, dizerMassinhas } from "./massinhas.mjs";

const $ = (id) => document.getElementById(id);
const TITULOS = {
  iof: () => "O imposto pega a parte dele primeiro",
  cambio: () => "Agora seus reais viram dólares",
  spread: () => "Quem troca o dinheiro também cobra",
  taxa: () => "Depois vem uma taxa fixa",
  cotas: (c) => "Pronto: você recebeu " + unidades(c.cotas),
};
export function iniciarHistoria(obterCaminho, aoTerminar) {
  const janela = $("historia");
  let caminho = null, tela = 0;

  // Duas pilhas na mesa: o que ainda está com a pessoa e o que cada cobrança já levou.
  function arrumarMesa(linha) {
    const massas = contarMassinhas(caminho.partes), custos = ["iof", "spread", "taxa"];
    const cobradas = caminho.linhas.slice(0, tela + 1).map((l) => l.id);
    const foi = massas.filter((m) => custos.includes(m.id) && cobradas.includes(m.id));
    const levou = foi.reduce((s, m) => s + m.n, 0), resta = { id: tela === 0 ? "reais" : "cambio", n: 100 - levou };
    $("hFica").innerHTML = pilha(tela === 4 ? massas.filter((m) => !custos.includes(m.id)) : [resta]);
    $("hFoi").innerHTML = foi.map((m) => pilha([m], m.id === linha.id ? "nova" : "")).join("");
    $("hFicaTexto").textContent = "Com você: " + dizerMassinhas(100 - levou);
    $("hFoiTexto").textContent = "Foi embora: " + dizerMassinhas(levou);
  }
  function mostrar(focar = true) {
    const linha = caminho.linhas[tela], ultima = tela === 4;
    arrumarMesa(linha);
    $("hPasso").textContent = "Tela " + (tela + 1) + " de 5: " + linha.nome;
    $("hTitulo").textContent = TITULOS[linha.id](caminho);
    $("hFrase").textContent = linha.frase;
    $("hValores").innerHTML = "<span>" + linha.antes + '</span><i class="seta" aria-hidden="true"></i><span class="sr">virou</span><strong>'
      + linha.depois + "</strong>" + (linha.custo === null ? "" : "<em>Custo: " + brl(linha.custo) + "</em>");
    [...$("hBarra").children].forEach((li, i) => li.classList.toggle("feita", i <= tela));
    janela.querySelectorAll("[data-tela]").forEach((img) => { img.hidden = Number(img.dataset.tela) !== tela; });
    $("hVoltar").disabled = tela === 0;
    $("hSeguir").textContent = ultima ? "Agora explico eu" : "Continuar";
    janela.dataset.etapa = linha.id;
    janela.querySelector(".hCena").scrollTop = 0;
    if (focar) $("hTitulo").focus({ preventScroll: true });
  }
  const mover = (passo) => {
    if (tela + passo > 4) { janela.close(); aoTerminar(); return; }
    tela = Math.max(0, tela + passo);
    mostrar();
  };
  $("hSeguir").onclick = () => mover(1);
  $("hVoltar").onclick = () => mover(-1);
  $("hFechar").onclick = () => janela.close();
  janela.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" && tela < 4) mover(1);
    if (e.key === "ArrowLeft") mover(-1);
  });
  return () => {
    caminho = obterCaminho();
    if (!caminho) return;
    tela = 0;
    janela.showModal();
    mostrar();
  };
}
