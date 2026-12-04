import { criarPerguntas } from "./caminho.mjs";
import { brl, escapar, unidades } from "./formato.mjs";
import { numeroDeMassinha } from "./massinhas.mjs";

export function iniciarDesafio(alvo, obterCaminho) {
  let passo = -1, perguntas = [], caminho = null, respostas = [], relato = "";

  function abertura() {
    const c = obterCaminho();
    alvo.innerHTML = "<p>" + (c ? "Olhe o recibo à vontade e conte o que aconteceu com os " + brl(c.inicial) + "." : "Informe um valor no simulador para começar.")
      + '</p><button type="button" class="principal" data-ir="comecar"' + (c ? "" : " disabled") + ">Começar</button>";
  }
  function mostrar() {
    if (passo === -1) return abertura();
    if (passo === 0) {
      alvo.innerHTML = '<label for="relato">Com suas palavras: para onde foi o dinheiro?</label>'
        + '<textarea id="relato" rows="4" placeholder="Primeiro saiu…">' + escapar(relato) + "</textarea>"
        + '<p class="nota">Pode falar em voz alta em vez de escrever. O texto não sai desta página.</p>'
        + '<button type="button" class="principal" data-ir="perguntas">Ir para as 3 perguntas</button>';
    } else if (passo <= perguntas.length) {
      const p = perguntas[passo - 1], dada = respostas[passo - 1];
      const acertou = dada !== undefined && p.opcoes[dada].certa;
      alvo.innerHTML = '<p class="nota">Pergunta ' + passo + " de " + perguntas.length + '</p><h3 tabindex="-1">' + escapar(p.texto)
        + '</h3><div class="opcoes">' + p.opcoes.map((o, i) => '<button type="button" data-opcao="' + i + '"'
          + (dada === undefined ? "" : " disabled") + ' class="' + (dada === undefined ? "" : o.certa ? "certa" : i === dada ? "errada" : "")
          + '">' + escapar(o.texto) + "</button>").join("") + '</div><div role="status">'
        + (dada === undefined ? "" : "<p><strong>" + (acertou ? "Isso mesmo." : "Ainda não.") + "</strong> " + escapar(p.explica) + "</p>") + "</div>"
        + (dada === undefined ? "" : '<button type="button" class="principal" data-ir="proxima">' + (passo === perguntas.length ? "Ver resultado" : "Próxima pergunta") + "</button>");
    } else {
      const n = certas();
      alvo.innerHTML = numeroDeMassinha(String(n)) + '<h3 tabindex="-1">Você acertou ' + n + " de " + perguntas.length + "</h3><p>"
        + (n === perguntas.length ? "Você já consegue explicar este recibo para outra pessoa." : "Veja de novo a história da Lina e tente outra vez.")
        + '</p><div class="acoes"><button type="button" class="principal" data-ir="copiar">Copiar resultado</button><button type="button" data-ir="reiniciar">Tentar de novo</button></div>'
        + '<p class="nota" role="status" id="desafioAviso">O resultado não inclui nome nem contato.</p>';
    }
  }
  const certas = () => perguntas.filter((p, i) => p.opcoes[respostas[i]]?.certa).length;
  function registro() {
    return ["Teste de compreensão: Quanto vira em dólar?", "Data: " + new Date().toLocaleDateString("pt-BR"),
      "Recibo: " + brl(caminho.inicial) + ", " + unidades(caminho.cotas) + ", custo de " + brl(caminho.custoBrl),
      "Com as palavras da pessoa: " + (relato.trim() || "(respondeu em voz alta ou pulou)"),
      ...perguntas.map((p, i) => p.texto + " " + p.opcoes[respostas[i]].texto + (p.opcoes[respostas[i]].certa ? " [certa]" : " [errada]")),
      "Acertos: " + certas() + " de " + perguntas.length].join("\n");
  }
  alvo.addEventListener("input", (e) => { if (e.target.id === "relato") relato = e.target.value; });
  alvo.addEventListener("click", async (e) => {
    const botao = e.target.closest("button");
    if (!botao) return;
    const { ir, opcao } = botao.dataset;
    if (opcao !== undefined) respostas[passo - 1] = Number(opcao);
    else if (ir === "comecar") {
      caminho = obterCaminho(); perguntas = criarPerguntas(caminho); respostas = []; relato = ""; passo = 0;
    } else if (ir === "perguntas" || ir === "proxima") passo += 1;
    else if (ir === "reiniciar") passo = -1;
    else if (ir === "copiar") {
      try { await navigator.clipboard.writeText(registro()); document.getElementById("desafioAviso").textContent = "Resultado copiado."; }
      catch { window.prompt("Copie o resultado", registro()); }
      return;
    }
    mostrar();
    (alvo.querySelector("textarea") ?? (opcao !== undefined ? alvo.querySelector('[data-ir="proxima"]') : alvo.querySelector("h3") ?? alvo.querySelector("button")))?.focus({ preventScroll: true });
  });
  mostrar();
  // Se o recibo mudar no meio, as perguntas antigas deixam de valer.
  return () => { passo = -1; mostrar(); };
}
