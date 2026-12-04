// Gráfico de linha com leitura por ponteiro. Os textos ficam em HTML para não deformar com a largura.
const opcoes = new WeakMap();

function posicao({ valores }, i) {
  const min = Math.min(...valores), max = Math.max(...valores);
  return { x: 100 * i / (valores.length - 1), y: 8 + 84 * (max - valores[i]) / (max - min || 1) };
}
function marcar(el, o, i, texto) {
  const p = posicao(o, i);
  el.style.left = p.x + "%";
  el.style.top = p.y + "%";
  el.classList.toggle("aEsquerda", p.x > 60);
  el.classList.toggle("abaixo", p.y < 25);
  el.firstElementChild.textContent = texto;
}
export function desenharLinha(alvo, o) {
  if (!opcoes.has(alvo)) {
    alvo.innerHTML = '<div class="plot" role="img"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'
      + '<polyline vector-effect="non-scaling-stroke"/></svg><div class="pontos"></div><i class="ponto mira" hidden><b></b></i></div>'
      + '<div class="eixo"><span></span><span></span></div>';
    const plot = alvo.querySelector(".plot"), mira = alvo.querySelector(".mira");
    const indice = (e) => {
      const r = plot.getBoundingClientRect(), ultimo = opcoes.get(alvo).valores.length - 1;
      return Math.min(ultimo, Math.max(0, Math.round(ultimo * (e.clientX - r.left) / r.width)));
    };
    plot.addEventListener("pointermove", (e) => {
      const atual = opcoes.get(alvo), i = indice(e);
      mira.hidden = false;
      marcar(mira, atual, i, atual.nomes[i] + ": " + atual.formatar(atual.valores[i]));
    });
    plot.addEventListener("pointerleave", () => { mira.hidden = true; });
    plot.addEventListener("click", (e) => opcoes.get(alvo).aoEscolher?.(indice(e)));
  }
  opcoes.set(alvo, o);
  alvo.querySelector(".plot").setAttribute("aria-label", o.descricao);
  alvo.querySelector("polyline").setAttribute("points", o.valores.map((_, i) => {
    const p = posicao(o, i);
    return p.x.toFixed(2) + "," + p.y.toFixed(2);
  }).join(" "));
  const pontos = alvo.querySelector(".pontos");
  pontos.innerHTML = o.marcas.map((m) => '<i class="ponto ' + (m.classe ?? "") + '"><b></b></i>').join("");
  o.marcas.forEach((m, k) => marcar(pontos.children[k], o, m.i, m.texto));
  const eixo = alvo.querySelector(".eixo");
  eixo.children[0].textContent = o.nomes[0];
  eixo.children[1].textContent = o.nomes.at(-1);
}
