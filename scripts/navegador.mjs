// Controla um Chrome ou Edge já instalado, sem dependências. Usado para exportar as telas.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const CANDIDATOS = [
  process.env.NAVEGADOR,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/chromium",
].filter(Boolean);
const TIPOS = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript",
  ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".txt": "text/plain;charset=utf-8", ".svg": "image/svg+xml" };

export async function servir(raiz) {
  const base = path.resolve(raiz);
  const servidor = createServer(async (req, res) => {
    const alvo = path.join(base, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html"));
    try {
      if (!alvo.startsWith(base)) throw Error();
      const corpo = await readFile(alvo);
      res.writeHead(200, { "content-type": TIPOS[path.extname(alvo)] ?? "application/octet-stream" }).end(corpo);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${servidor.address().port}/`, fechar: () => servidor.close() };
}

export async function abrirNavegador() {
  const exe = CANDIDATOS.find((c) => existsSync(c));
  if (!exe) throw Error("Instale o Chrome ou o Edge, ou informe o caminho na variável NAVEGADOR.");
  const perfil = mkdtempSync(path.join(os.tmpdir(), "quanto-vira-"));
  const processo = spawn(exe, ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--hide-scrollbars",
    "--user-data-dir=" + perfil, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const endereco = await new Promise((ok, erro) => {
    let texto = "";
    processo.stderr.on("data", (d) => { texto += d; const m = texto.match(/ws:\/\/\S+/); if (m) ok(m[0]); });
    processo.on("exit", () => erro(Error("O navegador fechou antes de responder.")));
  });
  const porta = new URL(endereco).port;
  const [aba] = (await (await fetch(`http://127.0.0.1:${porta}/json`)).json()).filter((t) => t.type === "page");
  const ws = new WebSocket(aba.webSocketDebuggerUrl);
  await new Promise((ok) => ws.addEventListener("open", ok, { once: true }));
  let n = 0;
  const espera = new Map(), eventos = [];
  ws.addEventListener("message", ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const p = espera.get(m.id); espera.delete(m.id); m.error ? p.erro(Error(m.error.message)) : p.ok(m.result); }
    else eventos.push(m);
  });
  const enviar = (method, params = {}) => new Promise((ok, erro) => {
    espera.set(++n, { ok, erro }); ws.send(JSON.stringify({ id: n, method, params }));
  });
  await enviar("Page.enable"); await enviar("Runtime.enable");
  const avaliar = async (codigo) => {
    const r = await enviar("Runtime.evaluate", { expression: `(async()=>{${codigo}})()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  return {
    enviar, avaliar, eventos,
    async abrir(url) {
      await enviar("Page.navigate", { url });
      for (let i = 0; i < 100; i++) {
        await new Promise((ok) => setTimeout(ok, 100));
        if (await avaliar(`return location.href!=="about:blank" && document.readyState==="complete"`).catch(() => false)) break;
      }
      await new Promise((ok) => setTimeout(ok, 400));
    },
    tamanho: (width, height, escala = 1) => enviar("Emulation.setDeviceMetricsOverride",
      { width, height, deviceScaleFactor: escala, mobile: width < 700 }),
    semMovimento: () => enviar("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }),
    async foto(opcoes = {}) { return Buffer.from((await enviar("Page.captureScreenshot", { format: "png", ...opcoes })).data, "base64"); },
    async fechar() {
      const saiu = new Promise((ok) => processo.once("exit", ok));
      // A conexão pode cair antes da resposta, então só a saída do processo conta.
      enviar("Browser.close").catch(() => {});
      const prazo = setTimeout(() => processo.kill(), 5000);
      await saiu; clearTimeout(prazo); ws.close();
      try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* O sistema limpa a pasta temporária. */ }
    },
  };
}
