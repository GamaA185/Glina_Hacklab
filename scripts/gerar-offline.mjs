// Junta o site inteiro em um arquivo que abre com duplo clique, sem internet. Rode: node scripts/gerar-offline.mjs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("..", import.meta.url)), web = path.join(raiz, "src/web");
const ler = (p) => readFileSync(path.join(web, p)), texto = (p) => ler(p).toString("utf8");
const uri = (mime, conteudo) => `data:${mime};base64,` + Buffer.from(conteudo).toString("base64");
const DECIMAL = "vendor/decimal.js-10.6.0/decimal.mjs";
const THREE_MOD = "vendor/three-0.187.0/three.module.js";
const THREE_CORE = "vendor/three-0.187.0/three.core.js";
const modulos = [...readdirSync(web).filter((f) => /\.m?js$/.test(f)), DECIMAL, THREE_MOD, THREE_CORE];

function trocarImportacoes(arquivo, codigo) {
  if (arquivo === THREE_MOD) {
    return codigo.replaceAll("from './three.core.js'", 'from "site/' + THREE_CORE + '"');
  }
  if (arquivo === THREE_CORE || arquivo === DECIMAL) return codigo;
  return codigo.replace(/from "\.\/([^"]+)"/g, 'from "site/$1"');
}

const imports = Object.fromEntries(modulos.map((m) => ["site/" + m, uri("text/javascript", trocarImportacoes(m, texto(m)))]));
const dados = Object.fromEntries(readdirSync(path.join(web, "dados")).map((f) => ["./dados/" + f, JSON.parse(texto("dados/" + f))]));
const materiais = Object.fromEntries(readdirSync(path.join(web, "materiais")).filter((f) => f.endsWith(".txt"))
  .map((f) => [f, uri("text/plain;charset=utf-8", ler("materiais/" + f))]));
const json = (v) => JSON.stringify(v).replaceAll("<", "\u003c");

function trocar(html, de, para) {
  if (html.split(de).length !== 2) throw Error("Esperava encontrar uma vez no HTML: " + de);
  return html.replace(de, () => para);
}
let html = texto("index.html");
html = trocar(html, '<link rel="stylesheet" href="./style.css">', "<style>" + texto("style.css") + '</style><script type="importmap">' + json({ imports }) + "</script>");
html = html.replace(/\.\/assets\/lina\/([a-z]+\.webp)/g, (_, f) => uri("image/webp", ler("assets/lina/" + f)));
html = trocar(html, 'href="./materiais/conferencia.xlsx" download', 'download="conferencia.xlsx" href="'
  + uri("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ler("materiais/conferencia.xlsx")) + '"');
html = trocar(html, '<script type="module" src="./app.js"></script>', "<script>globalThis.glinaOffline=" + json({ dados, materiais })
  + '</script><script type="module">import "site/app.js";</script>');
html += "\n<!-- decimal.js 10.6.0\n" + texto("vendor/decimal.js-10.6.0/LICENCE.md").replaceAll("--", "—") + "\n-->\n";
html += "\n<!-- three.js 0.187.0\n" + texto("vendor/three-0.187.0/LICENSE").replaceAll("--", "—") + "\n-->\n";
if (/(?:src|href)="\.\//.test(html)) throw Error("Sobrou um arquivo externo no HTML.");
writeFileSync(path.join(raiz, "simulador-glina.html"), html);
console.log("simulador-glina.html gerado, " + Math.round(html.length / 1024) + " KB.");
