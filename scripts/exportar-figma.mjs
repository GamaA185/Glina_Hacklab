// Abre o site, passa por cada tela e gera SVGs e o plugin de importação do Figma. Rode: node scripts/exportar-figma.mjs
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { servir, abrirNavegador } from "./navegador.mjs";

const raiz = (p) => fileURLToPath(new URL("../" + p, import.meta.url));
const medidor = readFileSync(raiz("scripts/figma/medir.js"), "utf8");
const destino = raiz("design/figma/");
const clicar = (sel) => `document.querySelector(${JSON.stringify(sel)}).click();`;
const historia = [1, 2, 3, 4, 5].map((n) => [`historia${n}`, `História ${n} de 5`, ["#historia"], clicar(n === 1 ? "#abrirHistoria" : "#hSeguir")]);

const TELAS = [
  ["recibo", "Simulador e recibo", [".topo", "#simular"], ""],
  ...historia,
  ["dias", "Outro dia", [".topo", "#dias"], clicar("#hFechar")],
  ["instituicoes", "Instituições", [".topo", "#instituicoes"], ""],
  ["explica", "Agora explica você", [".topo", "#explica"], ""],
  ["pergunta", "Pergunta do desafio", [".topo", "#explica"], clicar("[data-ir=comecar]") + clicar("[data-ir=perguntas]")],
  ["resgate", "Recibo de resgate", [".topo", "#simular"], clicar("#resgatar")],
  ["pix", "Pix simulado", [".topo", "#carteira"], clicar("#resgatar") + clicar("#iniciarRodada")],
  ["posicao", "Carteira com cotas", [".topo", "#carteira"], clicar("[data-acao=pix]")],
  ["venda", "Simulação de resgate", [".topo", "#carteira"], clicar("[data-acao=vender]")],
  ["vendida", "Resgate concluído", [".topo", "#carteira"], clicar("[data-acao=resgatar]")],
  ["conta", "Confira a conta", [".topo", "#conferir-conta"], ""],
];

const xml = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const tag = (nome, atributos, dentro = "") => "<" + nome + Object.entries(atributos).filter(([, v]) => v !== undefined && v !== null && v !== 0)
  .map(([k, v]) => ` ${k}="${xml(v)}"`).join("") + ">" + dentro + "</" + nome + ">";

function gerarSvg(tela, imagens) {
  let recortes = "", n = 0;
  function desenhar(d) {
    const { x, y, w, h } = d, area = { x, y, width: w, height: h };
    if (d.tipo === "texto") return tag("text", { x, y: (y + h / 2 + d.tam * .35).toFixed(2), fill: d.cor, "font-family": d.redonda ? "Arial Rounded MT Bold, Arial Rounded MT, Nunito, Segoe UI, sans-serif" : "Segoe UI, Roboto, sans-serif",
      "font-size": d.tam, "font-weight": d.peso, "letter-spacing": d.espaco, "text-decoration": d.sublinhado ? "underline" : null }, xml(d.texto));
    if (d.tipo === "imagem") return tag("image", { ...area, "xlink:href": "data:image/png;base64," + imagens[d.arquivo] });
    if (d.tipo === "vetor") return tag("svg", { ...area, viewBox: d.caixaSvg, overflow: "visible" },
      tag("g", { fill: "none", stroke: d.cor, "stroke-width": 21, "stroke-linecap": "round", "stroke-linejoin": "round" }, d.dentro));
    if (d.tipo === "curva") {
      const points = d.pontos.map(([a, b]) => (x + a * w / 100).toFixed(2) + "," + (y + b * h / 100).toFixed(2)).join(" ");
      return d.esp ? tag("polyline", { points, fill: "none", stroke: d.cor, "stroke-width": d.esp, "stroke-linejoin": "round" }) : tag("polygon", { points, fill: d.cor });
    }
    let s = d.fundo ? tag("rect", { ...area, rx: d.raio, fill: d.fundo }) : "";
    const b = d.bordas;
    if (b && b.every((l) => l && l.esp === b[0].esp && l.cor === b[0].cor)) {
      const m = b[0].esp / 2;
      s += tag("rect", { x: x + m, y: y + m, width: Math.max(.1, w - 2 * m), height: Math.max(.1, h - 2 * m), rx: Math.max(0, d.raio - m), fill: "none", stroke: b[0].cor, "stroke-width": b[0].esp });
    } else if (b) [[x, y, w, b[0]?.esp], [x + w - b[1]?.esp, y, b[1]?.esp, h], [x, y + h - b[2]?.esp, w, b[2]?.esp], [x, y, b[3]?.esp, h]]
      .forEach(([a, c, l, alt], i) => { if (b[i]) s += tag("rect", { x: a, y: c, width: l, height: alt, fill: b[i].cor }); });
    s += d.filhos.map(desenhar).join("");
    if (!d.recorta) return tag("g", { "data-name": d.nome }, s);
    recortes += tag("clipPath", { id: "c" + ++n }, tag("rect", { ...area, rx: d.raio }));
    return tag("g", { "data-name": d.nome, "clip-path": `url(#c${n})` }, s);
  }
  const corpo = tela.grupos.map(desenhar).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${tela.w}" height="${tela.h}" viewBox="0 0 ${tela.w} ${tela.h}">`
    + `<title>${xml(tela.nome)}</title><defs>${recortes}</defs>` + tag("rect", { width: tela.w, height: tela.h, fill: tela.fundo }) + corpo + "</svg>";
}

const s = await servir(raiz("src/web")), n = await abrirNavegador();
await n.semMovimento();
const telas = [];
for (const largura of [1280, 390]) {
  await n.tamanho(largura, 844);
  await n.abrir(s.url);
  await n.avaliar("localStorage.clear(); location.reload()").catch(() => {});
  await n.abrir(s.url);
  await n.avaliar("document.querySelectorAll('img').forEach(i=>i.loading='eager'); await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))");
  for (const [id, nome, grupos, preparar] of TELAS) {
    await n.avaliar(preparar + "await new Promise(r=>setTimeout(r,150)); document.activeElement?.blur(); scrollTo(0,0);");
    telas.push({ ...await n.avaliar(medidor + ";return medirTela(" + JSON.stringify(grupos) + ")"), id, nome });
  }
}
const nomes = new Set(JSON.stringify(telas).match(/[a-z]+\.webp/g));
const imagens = {};
for (const nome of nomes) imagens[nome] = await n.avaliar(`const i=new Image();i.src="./assets/lina/${nome}";await i.decode();const c=document.createElement("canvas");
  c.width=i.naturalWidth;c.height=i.naturalHeight;c.getContext("2d").drawImage(i,0,0);return c.toDataURL("image/png").split(",")[1]`);
await n.fechar(); s.fechar();

rmSync(destino + "telas", { recursive: true, force: true });
mkdirSync(destino + "telas", { recursive: true });
for (const t of telas) writeFileSync(`${destino}telas/${t.w}-${t.id}.svg`, gerarSvg(t, imagens));
const dados = JSON.stringify({ telas, imagens }).replaceAll("<", "\\u003c");
writeFileSync(destino + "telas.html", `<!doctype html><meta charset="utf-8"><script>parent.postMessage({pluginMessage:${dados}},"*");</script>`);
console.log(telas.length + " telas exportadas em design/figma.");
