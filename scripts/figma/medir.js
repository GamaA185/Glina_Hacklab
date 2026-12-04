// Captura a geometria e o conteúdo visíveis dos trechos pedidos da própria página.
function medirTela(seletores) {
  const arred = (n) => Math.round(n * 100) / 100;
  const numero = (s) => parseFloat(s) || 0;
  const cor = (css) => {
    const val = css.match(/[\d.]+/g);
    if (!val || (val.length === 4 && Number(val[3]) === 0)) return null;
    return "#" + val.slice(0, 3).map((v) => Math.round(Number(v)).toString(16).padStart(2, "0")).join("");
  };
  const nada = (r) => r.width < .1 || r.height < .1;
  let movimento = 0;
  const caixa = (r) => ({ x: arred(r.left), y: arred(r.top + movimento), w: arred(r.width), h: arred(r.height) });
  function escrita(texto, el, c, r, extra = {}) {
    if (!texto.trim()) return null;
    return { tipo: "texto", nome: texto.slice(0, 48), texto, ...caixa(r), tam: numero(c.fontSize), cor: cor(c.color), redonda: c.fontFamily.startsWith('"Arial Rounded'),
      peso: Number(c.fontWeight) || 400, sublinhado: c.textDecorationLine.includes("underline"), espaco: numero(c.letterSpacing), ...extra };
  }
  function linhas(no, el, c) {
    const lista = [], range = document.createRange();
    let linha = null;
    const emitir = () => {
      if (!linha) return;
      const txt = no.textContent.slice(linha.inicio, linha.fim).replace(/\s+/g, " ").trim();
      range.setStart(no, linha.inicio); range.setEnd(no, linha.fim);
      if (txt) lista.push(escrita(txt, el, c, range.getBoundingClientRect()));
      linha = null;
    };
    for (let i = 0; i < no.length; i++) {
      range.setStart(no, i); range.setEnd(no, i + 1);
      const r = range.getBoundingClientRect();
      if (nada(r) || (!linha && !no.textContent[i].trim())) continue;
      if (linha && Math.abs(linha.y - r.y) > .7) emitir();
      if (linha) linha.fim = i + 1; else if (no.textContent[i].trim()) linha = { inicio: i, fim: i + 1, y: r.y };
    }
    emitir();
    return lista;
  }
  function salto(el) {
    const acao = { pix: "posicao", vender: "venda", resgatar: "vendida", voltar: "posicao", nova: "pix" }[el.dataset.acao];
    if (acao) return acao;
    if (el.dataset.ir) return { comecar: "pergunta" }[el.dataset.ir];
    const tela = Number(document.getElementById("hPasso").textContent.match(/\d/)?.[0]);
    return { abrirHistoria: "historia1", hFechar: "recibo", hSeguir: tela < 5 ? "historia" + (tela + 1) : "pergunta",
      hVoltar: tela > 1 ? "historia" + (tela - 1) : undefined, iniciarRodada: "pix",
      resgatar: el.textContent.includes("Voltar") ? "recibo" : "resgate" }[el.id]
      ?? { "#simular": "recibo", "#dias": "dias", "#instituicoes": "instituicoes", "#explica": "explica", "#carteira": "pix", "#conferir-conta": "conta" }[el.getAttribute("href")];
  }
  function elemento(el) {
    const r = el.getBoundingClientRect(), c = getComputedStyle(el), tag = el.tagName.toUpperCase();
    if (nada(r) || !el.checkVisibility({ visibilityProperty: true }) || el.classList.contains("sr") || el.classList.contains("pular")) return null;
    const g = { tipo: "grupo", nome: el.getAttribute("aria-label") || el.id || el.classList[0] || tag.toLowerCase(), ...caixa(r), filhos: [] };
    if (tag === "SVG" && el.querySelector("path")) return { tipo: "vetor", nome: "Número de massinha", ...caixa(r),
      cor: cor(getComputedStyle(el.querySelector("path")).stroke), caixaSvg: el.getAttribute("viewBox"), dentro: el.innerHTML };
    if (tag === "SVG") {
      const l = el.querySelector("polyline"), s = getComputedStyle(l);
      return { tipo: "curva", nome: "Linha do gráfico", ...caixa(r), cor: cor(s.stroke), esp: numero(s.strokeWidth),
        pontos: l.getAttribute("points").split(" ").map((p) => p.split(",").map(Number)) };
    }
    if (c.clipPath.startsWith("polygon")) return { tipo: "curva", nome: "Seta", ...caixa(r), cor: cor(c.backgroundColor), esp: 0,
      pontos: c.clipPath.slice(8, -1).split(",").map((p) => p.trim().split(" ").map(numero)) };
    if (tag === "IMG") {
      const e = Math.min(r.width / el.naturalWidth, r.height / el.naturalHeight), w = el.naturalWidth * e, h = el.naturalHeight * e;
      return { tipo: "imagem", nome: el.alt || "Lina", arquivo: el.getAttribute("src").split("/").at(-1),
        x: arred(g.x + (r.width - w) / 2), y: arred(g.y + (r.height - h) / 2), w: arred(w), h: arred(h) };
    }
    g.raio = Math.min(numero(c.borderTopLeftRadius), g.w / 2, g.h / 2);
    const fundo = cor(c.backgroundColor), ir = salto(el);
    if (fundo) g.fundo = fundo;
    if (c.overflow === "hidden") g.recorta = true;
    if (ir) g.ir = ir;
    const lados = ["Top", "Right", "Bottom", "Left"].map((l) => {
      const esp = numero(c["border" + l + "Width"]);
      return esp ? { esp, cor: cor(c["border" + l + "Color"]) } : null;
    });
    if (lados.some(Boolean)) g.bordas = lados;
    if (c.backgroundImage.startsWith("linear-gradient")) {
      g.recorta = true;
      for (const m of c.backgroundImage.matchAll(/(rgb\([^)]+\)) ([\d.]+)%, (?:\1 )?([\d.]+)%/g))
        g.filhos.push({ tipo: "grupo", nome: "Cor", ...caixa(new DOMRect(r.left + r.width * m[2] / 100, r.top, r.width * (m[3] - m[2]) / 100, r.height)), raio: 0, fundo: cor(m[1]), filhos: [] });
    }
    if (el.type === "range") {
      const x = r.left + 8 + (r.width - 16) * (el.value - el.min) / (el.max - el.min), meio = r.top + r.height / 2;
      const forma = (nome, a, b, w, h) => ({ tipo: "grupo", nome, ...caixa(new DOMRect(a, b, w, h)), raio: h / 2, fundo: "#b8451c", filhos: [] });
      g.filhos.push(forma("Trilho", r.left, meio - 3, r.width, 6), forma("Botão", x - 8, meio - 8, 16, 16));
    } else if (["INPUT", "SELECT", "TEXTAREA"].includes(tag)) {
      const val = tag === "SELECT" ? el.selectedOptions[0]?.textContent : el.value || el.placeholder;
      const x = r.left + numero(c.borderLeftWidth) + numero(c.paddingLeft), alto = numero(c.fontSize) * 1.2;
      const y = tag === "TEXTAREA" ? r.top + 10 : r.top + (r.height - alto) / 2;
      g.filhos.push(escrita(val || "", el, c, new DOMRect(x, y, r.right - x - 5, alto)));
    } else for (const filho of el.childNodes) {
      if (filho.nodeType === 3) g.filhos.push(...linhas(filho, el, c));
      else if (filho.nodeType === 1 && (tag !== "DETAILS" || el.open || filho.tagName === "SUMMARY")) g.filhos.push(elemento(filho));
    }
    g.filhos = g.filhos.filter(Boolean);
    return g.filhos.length || g.fundo || g.bordas ? g : null;
  }
  let y = 0;
  const grupos = [];
  for (const seletor of seletores) {
    const el = document.querySelector(seletor), r = el.getBoundingClientRect();
    movimento = y - r.top;
    grupos.push(elemento(el)); y += r.height;
  }
  return { w: innerWidth, h: Math.ceil(y), fundo: cor(getComputedStyle(document.documentElement).backgroundColor), grupos };
}
