// Usa o site num navegador de verdade, como uma pessoa usaria. Rode: node scripts/conferir-tela.mjs [arquivo.html]
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { servir, abrirNavegador } from "./navegador.mjs";

const raiz = fileURLToPath(new URL("../src/web", import.meta.url));
const s = await servir(raiz), n = await abrirNavegador();
const endereco = process.argv[2] ? pathToFileURL(path.resolve(process.argv[2])).href : s.url;
const texto = (sel) => n.avaliar(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\u00a0/g," ").trim()`);
const clicar = (sel) => n.avaliar(`document.querySelector(${JSON.stringify(sel)}).click(); await new Promise(r=>setTimeout(r,150))`);
const digitar = (sel, v, evento = "input") => n.avaliar(`const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event("${evento}",{bubbles:true}))`);
const pronto = `for(let i=0;i<200&&document.documentElement.dataset.pronto===undefined;i++)await new Promise(r=>setTimeout(r,50));`;
const abrir = async (url) => { await n.abrir(url); await n.avaliar(pronto); };
let feitos = 0, falhas = 0;
async function caso(nome, f) {
  try { await f(); feitos++; console.log("ok    " + nome); }
  catch (e) { falhas++; console.log("FALHA " + nome + "\n      " + e.message.split("\n").slice(0, 12).join("\n      ")); }
}
await n.semMovimento(); await n.tamanho(1280, 800); await abrir(endereco);
const resultado = () => n.avaliar("return document.querySelector('#reciboTitulo .sr').textContent.replace(/\\u00a0/g,' ')");

await caso("abre com R$ 1.000: 18 cotas no hero e no recibo, R$ 79,41 de custo e sobra visível", async () => {
  assert.equal(await texto("#heroResultado"), "18 cotas");
  assert.equal(await resultado(), "18 cotas");
  assert.equal(await texto("#totalCusto"), "R$ 79,41");
  assert.match(await texto("[data-pilha=sobra]"), /US\$ 4,12/);
  assert.equal(await n.avaliar("return document.querySelectorAll('.etapa').length"), 5);
});

await caso("sem Buyiticoinn, sem cota tokenizada, sem texto de fundo e sem avisos de fictício", async () => {
  const html = await n.avaliar("return document.body.innerHTML.toLowerCase()");
  const txt = await n.avaliar("return document.body.innerText.toLowerCase()");
  assert.doesNotMatch(html, /buyiticoinn|tokenizada|etherscan/);
  assert.doesNotMatch(txt, /fictíci|inventad|de mentira|faz de conta/);
  assert.equal(await n.avaliar("return document.querySelector('.fundo-tipografia') === null"), true);
});

for (const [k, cotas, custo] of [["B", "179 cotas", "R$ 355,00"], ["C", "196 cotas", "R$ 375,00"], ["A", "197 cotas", "R$ 350,00"]]) {
  await caso("exemplo " + k + " confere com o kit e volta ao recibo", async () => {
    await clicar(`[data-kit=${k}]`);
    assert.equal(await resultado(), cotas);
    assert.equal(await texto("#totalCusto"), custo);
    assert.ok(await n.avaliar("return Math.abs(document.querySelector('#recibo-bloco').getBoundingClientRect().top) < 90"));
  });
}

await caso("mudar o valor depois do exemplo C volta para a Ipê", async () => {
  await clicar("[data-kit=C]"); await digitar("#aporte", "1.000,00");
  assert.match(await texto("#contexto"), /^Ipê/);
});

await caso("valores inválidos explicam o problema e o recibo volta", async () => {
  for (const v of ["", "abc", "0", "-5", "10"]) {
    await digitar("#aporte", v);
    assert.ok((await texto("#erro")).length > 10, "sem explicação para " + v);
    assert.ok(await n.avaliar("return document.querySelector('#abrirHistoria').disabled"));
  }
  await digitar("#aporte", "10.200,00");
  assert.equal(await resultado(), "197 cotas");
});

await caso("limite de custo avisa quando passa", async () => {
  await digitar("#limite", "300"); assert.match(await texto("#alerta"), /passou R\$ 50,00/);
  await digitar("#limite", "400"); assert.match(await texto("#alerta"), /dentro/);
  await digitar("#limite", "");
});

await caso("resgate devolve R$ 9.604,00", async () => {
  await clicar("#resgatar"); assert.equal(await resultado(), "R$ 9.604,00"); await clicar("#resgatar");
});

await caso("jornada 3D no scroll: 5 etapas, Lina fluida sem hidden, teclado, reversão ao subir e saída para o recibo", async () => {
  await clicar("#abrirHistoria");
  assert.equal(await n.avaliar("return document.querySelectorAll('.hLina-boneco img').length"), 5);
  assert.equal(await n.avaliar("return [...document.querySelectorAll('.hLina-boneco img')].every(i=>!i.hidden)"), true);
  for (let i = 1; i <= 5; i++) {
    assert.match(await texto("#hPasso"), new RegExp("^Etapa " + i + " de 5", "i"));
    assert.equal(await n.avaliar("return Number(document.querySelector('.hLina-boneco img.ativa')?.dataset.tela)"), i - 1);
    if (i === 2) {
      for (const key of ["ArrowLeft", "ArrowRight"]) {
        await n.enviar("Input.dispatchKeyEvent", { type: "keyDown", key });
        await n.avaliar("await new Promise(r=>setTimeout(r,80))");
      }
      assert.match(await texto("#hPasso"), /^Etapa 2/i);
    }
    await clicar("#hSeguir");
  }
  assert.ok(await n.avaliar("return Math.abs(document.querySelector('#recibo-bloco').getBoundingClientRect().top) < 120"));
  // Verifica que rolar para cima reverte a etapa na pista de scroll
  await n.avaliar(`
    const j = document.querySelector('#jornada');
    const topo = window.scrollY + j.getBoundingClientRect().top;
    const pista = j.offsetHeight - window.innerHeight;
    window.scrollTo(0, Math.round(topo + pista * 0.72));
    await new Promise(r=>setTimeout(r,150));
  `);
  assert.match(await texto("#hPasso"), /^Etapa 4 de 5/i);
  await n.avaliar(`
    const j = document.querySelector('#jornada');
    const topo = window.scrollY + j.getBoundingClientRect().top;
    const pista = j.offsetHeight - window.innerHeight;
    window.scrollTo(0, Math.round(topo + pista * 0.1));
    await new Promise(r=>setTimeout(r,150));
  `);
  assert.match(await texto("#hPasso"), /^Etapa 1 de 5/i);
});

await caso("desafio: três respostas certas", async () => {
  await clicar('[data-ir="comecar"]'); await digitar("#relato", "o imposto levou um pouco"); await clicar('[data-ir="perguntas"]');
  const ok = ["R$ 350,00", "quantidade inteira", "não sobrou dinheiro"];
  for (const t of ok) {
    await n.avaliar(`[...document.querySelectorAll("[data-opcao]")].find(b=>b.innerText.replace(/\\u00a0/g," ").includes(${JSON.stringify(t)})).click()`);
    assert.match(await texto("#desafio"), /Isso mesmo/); await clicar('[data-ir="proxima"]');
  }
  assert.match(await texto("#desafio"), /acertou 3 de 3/);
});

await caso("as três pilhas somam o dinheiro inteiro", async () => {
  for (const v of ["1.000,00", "10.200,00", "87,13", "1.234.567,89"]) {
    await digitar("#aporte", v);
    const [partes, soma] = await n.avaliar(`const c=(e)=>Math.round(Number(e.textContent.replace(/[^\\d,]/g,"").replace(",","."))*100);
      return [[...document.querySelectorAll("[data-pilha] b")].reduce((t,e)=>t+c(e),0), c(document.querySelector(".soma b"))]`);
    assert.equal(partes, soma, v);
    assert.match(await texto(".soma b"), new RegExp(v.replaceAll(".", "\\.") + "$"));
  }
  await clicar("[data-kit=A]");
});

await caso("trocar de instituição muda o recibo e o topo mostra o resultado", async () => {
  await clicar('[data-id="farol"]');
  assert.equal(await resultado(), "198 cotas");
  await n.avaliar("document.querySelector('#instituicoes').scrollIntoView(); await new Promise(r=>setTimeout(r,200))");
  assert.equal(await texto("#marcaTexto"), "R$ 10.200,00 viram 198 cotas");
  await clicar("[data-kit=A]");
});

await caso("outro dia: escolher o dia 12 e usar no recibo", async () => {
  await digitar("#dia", "12"); assert.match(await texto("#diasFrase"), /mais caro/);
  await clicar("#usarDia"); assert.match(await texto("#contexto"), /dia 12/); await clicar("[data-kit=A]");
});

await caso("Pix, carteira em dólar, gráfico +25%, resgate e extrato", async () => {
  await clicar("#iniciarRodada"); await clicar("[data-acao=pix]");
  assert.equal(await texto("#totalCotas"), "197");
  assert.equal(await n.avaliar("return document.querySelectorAll('.extrato li').length"), 1);
  assert.ok(await n.avaliar("return document.querySelectorAll('#dolarChart polyline').length === 1"));
  await clicar("[data-acao=vender]"); await digitar("#mercado", "queda", "change");
  assert.match(await texto("#projecao"), /8\.638,70/);
  await clicar("#ocultarSaldo");
  assert.equal(await n.avaliar("return [...document.querySelectorAll('#carteira .valorPrivado')].every(e=>getComputedStyle(e).visibility==='hidden')"), true);
  await clicar("#ocultarSaldo"); await clicar("[data-acao=resgatar]");
  assert.match(await texto("#walletContent"), /8\.638,70/); assert.equal(await texto("#totalCotas"), "0");
});

await caso("pagamento com cartão (débito) registra na carteira e no extrato", async () => {
  await clicar("#iniciarRodada");
  await clicar('[data-meio="cartao"]');
  await clicar('[data-cartao="cartao_debito"]');
  await clicar('[data-acao="cartao"]');
  assert.equal(await texto("#totalCotas"), "197");
  assert.match(await texto("#walletContent"), /Cartão de débito/i);
  assert.match(await texto("#activityList"), /Compra paga com Cartão de débito/i);
  await clicar("[data-acao=vender]"); await clicar("[data-acao=resgatar]");
  assert.equal(await texto("#totalCotas"), "0");
});

await caso("documentos mudam a orientação, mas não o recibo", async () => {
  const antes = await texto("#recibo");
  for (const [k, t] of [["pendente", /Falta/], ["revisao", /Beta/], ["completo", /recebidos/i]]) { await digitar("#kyc", k, "change"); assert.match(await texto("#kycInfo"), t); }
  assert.equal(await texto("#recibo"), antes);
});

if (!process.argv[2]) await caso("o link reabre a mesma simulação", async () => {
  await abrir(s.url + "?v=2&aporte=10200.00&proposta=farol&dia=30&operacao=compra&limite=100");
  assert.match(await texto("#contexto"), /^Farol, dia 30/); assert.match(await texto("#alerta"), /passou/);
});

for (const largura of [320, 375, 768, 1280]) await caso("sem rolagem lateral e sem alvos pequenos em " + largura + " px", async () => {
  await n.tamanho(largura, 800); await abrir(endereco);
  assert.ok(await n.avaliar("return document.documentElement.scrollWidth <= innerWidth"));
  assert.deepEqual(await n.avaliar(`return [...document.querySelectorAll("button,summary,select,input")].filter(e=>e.checkVisibility()&&e.getBoundingClientRect().height<24).map(e=>e.id||e.innerText)`), []);
});

await caso("menu do celular abre, leva à seção e fecha com Esc", async () => {
  await n.tamanho(375, 800); await abrir(endereco);
  await clicar("#menu"); assert.ok(await n.avaliar("return document.querySelector('#secoes a').checkVisibility()"));
  await n.enviar("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape" });
  assert.equal(await n.avaliar("return document.querySelector('#secoes a').checkVisibility()"), false);
});

await caso("internet lenta: o valor digitado antes de carregar é aproveitado", async () => {
  if (process.argv[2]) return;
  await n.enviar("Network.enable"); await n.enviar("Network.setCacheDisabled", { cacheDisabled: true });
  await n.enviar("Network.emulateNetworkConditions", { offline: false, latency: 900, downloadThroughput: -1, uploadThroughput: -1 });
  await n.enviar("Page.navigate", { url: s.url });
  await n.avaliar("for(let i=0;i<200&&!document.querySelector('#aporte');i++)await new Promise(r=>setTimeout(r,20))");
  assert.equal(await n.avaliar("return document.documentElement.dataset.pronto"), undefined);
  await digitar("#aporte", "2.500,00"); await clicar("#iniciarRodada"); await n.avaliar(pronto);
  assert.match(await texto("#reciboTipo"), /2\.500,00/);
});

await caso("nenhum erro no console", async () => {
  const erros = n.eventos.filter((e) => e.method === "Runtime.exceptionThrown" || (e.method === "Runtime.consoleAPICalled" && e.params.type === "error"));
  assert.deepEqual(erros.map((e) => JSON.stringify(e.params).slice(0, 300)), []);
});

console.log(`\n${feitos} verificações passaram, ${falhas} falharam.`);
await n.fechar(); s.fechar();
process.exitCode = falhas ? 1 : 0;
