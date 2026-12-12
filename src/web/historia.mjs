// Conduz a história em 5 etapas pelo próprio scroll (avançando ao descer e revertendo ao subir),
// com animação fluida de mola 60fps para a Lina, crossfade sem travamentos e sincronia com o Three.js.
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

const ROTULOS = ["IOF", "Câmbio", "Spread", "Taxa", "Cotas"];

// Assinatura de movimento contínuo por etapa para dar vida à Lina
const HUMOR_LINA = [
  { bobAmp: 2.6, bobVel: 2.3, swayAmp: 1.6, rotBase: 1.2, rotAmp: 1.5, pulo: false }, // 0: explicando
  { bobAmp: 2.2, bobVel: 2.1, swayAmp: 3.4, rotBase: 0.0, rotAmp: 3.0, pulo: false }, // 1: comparando
  { bobAmp: 1.8, bobVel: 1.8, swayAmp: 1.4, rotBase: -1.6, rotAmp: 1.3, pulo: false }, // 2: alerta
  { bobAmp: 2.4, bobVel: 2.0, swayAmp: 2.2, rotBase: 0.6, rotAmp: 2.2, pulo: false }, // 3: cofrinho
  { bobAmp: 6.5, bobVel: 3.0, swayAmp: 2.0, rotBase: 0.0, rotAmp: 2.4, pulo: true },  // 4: comemorando
];

export function iniciarHistoria(obterCaminho, cena3d, aoTerminar) {
  const experiencia = $("experiencia");
  const hero = $("simular");
  const secao = $("jornada");
  const barra = $("hBarra");
  const legenda = $("palcoLegenda");
  const boneco = $("hLinaBoneco");
  const sombraLina = $("hLinaSombra");
  const poses = [...secao.querySelectorAll(".hLina-boneco [data-tela]")];
  const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)");

  let caminho = null;
  let tela = 0;
  let ultimaChave = "";
  let scrollPendente = false;
  let destinoProgramatico = null;

  // Pré-decodifica todas as poses da Lina na GPU para troca instantânea sem engasgos
  for (const img of poses) {
    img.loading = "eager";
    img.decoding = "async";
    img.decode?.().catch(() => {});
  }

  // Monta botões clicáveis na barra das 5 etapas
  barra.innerHTML = ROTULOS.map((rotulo, i) =>
    `<li><button type="button" data-etapa="${i}" aria-pressed="${i === 0}"><span>${i + 1}</span><b>${rotulo}</b></button></li>`,
  ).join("");

  // Motor de física de mola (60fps GPU-only) para respiração, balanço e salto suave da Lina
  const mola = { y: 0, vy: 0, sx: 1, vsx: 0, sy: 1, vsy: 0, rot: 0, vrot: 0 };
  let humorAtual = { ...HUMOR_LINA[0] };
  let linaVisivel = true;
  let linaRaf = 0;
  let linaUltimo = performance.now();
  let linaTempo = 0;

  function dispararImpulso(direcao = 1) {
    if (reduzido.matches) return;
    mola.vy = -125;
    mola.vsx = 0.72;
    mola.vsy = -0.68;
    mola.vrot = direcao * 34;
    iniciarLoopLina();
  }

  function atualizarLina(agora) {
    linaRaf = 0;
    if (!linaVisivel || !boneco) return;
    if (reduzido.matches) {
      boneco.style.transform = "";
      if (sombraLina) sombraLina.style.transform = "";
      return;
    }

    const dt = Math.min(0.04, Math.max(0.001, (agora - linaUltimo) / 1000));
    linaUltimo = agora;
    linaTempo += dt;

    // Integra mola amortecida para posição vertical, squash-and-stretch e inclinação
    const kPos = 190, dPos = 18;
    const kEsc = 240, dEsc = 20;
    const kRot = 170, dRot = 17;

    mola.vy += (-kPos * mola.y - dPos * mola.vy) * dt;
    mola.y += mola.vy * dt;

    mola.vsx += (-kEsc * (mola.sx - 1) - dEsc * mola.vsx) * dt;
    mola.sx += mola.vsx * dt;

    mola.vsy += (-kEsc * (mola.sy - 1) - dEsc * mola.vsy) * dt;
    mola.sy += mola.vsy * dt;

    mola.vrot += (-kRot * mola.rot - dRot * mola.vrot) * dt;
    mola.rot += mola.vrot * dt;

    // Interpola suavemente o humor da etapa atual
    const alvo = HUMOR_LINA[tela] ?? HUMOR_LINA[0];
    const mist = Math.min(1, dt * 6);
    humorAtual.bobAmp += (alvo.bobAmp - humorAtual.bobAmp) * mist;
    humorAtual.bobVel += (alvo.bobVel - humorAtual.bobVel) * mist;
    humorAtual.swayAmp += (alvo.swayAmp - humorAtual.swayAmp) * mist;
    humorAtual.rotBase += (alvo.rotBase - humorAtual.rotBase) * mist;
    humorAtual.rotAmp += (alvo.rotAmp - humorAtual.rotAmp) * mist;

    const onda = Math.sin(linaTempo * humorAtual.bobVel);
    const onda2 = Math.cos(linaTempo * (humorAtual.bobVel * 0.72));
    const bobIdle = alvo.pulo
      ? -Math.abs(onda) * humorAtual.bobAmp
      : onda * humorAtual.bobAmp;
    const swayIdle = onda2 * humorAtual.swayAmp;
    const rotIdle = humorAtual.rotBase + onda2 * humorAtual.rotAmp;
    const respira = Math.sin(linaTempo * 1.9) * 0.015;

    const tx = swayIdle;
    const ty = mola.y + bobIdle;
    const sx = Math.max(0.86, Math.min(1.16, mola.sx - respira));
    const sy = Math.max(0.86, Math.min(1.16, mola.sy + respira));
    const rot = mola.rot + rotIdle;

    boneco.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

    if (sombraLina) {
      const altura = Math.max(0, -ty);
      const escalaSombra = Math.max(0.68, 1 - altura * 0.018);
      sombraLina.style.transform = `translate3d(${(tx * 0.25).toFixed(2)}px, 0, 0) scaleX(${escalaSombra.toFixed(3)})`;
    }

    linaRaf = requestAnimationFrame(atualizarLina);
  }

  function iniciarLoopLina() {
    if (!linaVisivel || linaRaf || reduzido.matches) return;
    linaUltimo = performance.now();
    linaRaf = requestAnimationFrame(atualizarLina);
  }

  new IntersectionObserver(([entry]) => {
    linaVisivel = entry.isIntersecting;
    if (linaVisivel) iniciarLoopLina();
    else if (linaRaf) { cancelAnimationFrame(linaRaf); linaRaf = 0; }
  }, { threshold: 0.01 }).observe(secao);

  reduzido.addEventListener?.("change", () => {
    if (reduzido.matches && boneco) {
      if (linaRaf) { cancelAnimationFrame(linaRaf); linaRaf = 0; }
      boneco.style.transform = "";
      if (sombraLina) sombraLina.style.transform = "";
    } else {
      iniciarLoopLina();
    }
  });

  function arrumarMesa(linha) {
    const massas = contarMassinhas(caminho.partes);
    const custos = ["iof", "spread", "taxa"];
    const cobradas = caminho.linhas.slice(0, tela + 1).map((l) => l.id);
    const foi = massas.filter((m) => custos.includes(m.id) && cobradas.includes(m.id));
    const levou = foi.reduce((s, m) => s + m.n, 0);
    const resta = { id: tela === 0 ? "reais" : "cambio", n: Math.max(0, 100 - levou) };
    const ficaLista = tela === 4 ? massas.filter((m) => !custos.includes(m.id)) : [resta];

    $("hFica").innerHTML = pilha(ficaLista);
    $("hFoi").innerHTML = foi.length
      ? foi.map((m) => pilha([m], m.id === linha.id ? "nova" : "")).join("")
      : '<span class="nota">Nenhum custo ainda</span>';
    const ficaTxt = "Com você: " + dizerMassinhas(Math.max(0, 100 - levou));
    const foiTxt = "Custos: " + (levou > 0 ? dizerMassinhas(levou) : "0 massinhas");
    $("hFicaTexto").textContent = ficaTxt;
    $("hFoiTexto").textContent = foiTxt;
    $("legendaFica").textContent = ficaTxt;
    $("legendaFoi").textContent = foiTxt;
  }

  function renderizarEtapa(forcar = false, direcao = 0) {
    caminho = obterCaminho();
    if (!caminho) {
      secao.hidden = true;
      return;
    }
    secao.hidden = false;
    const linha = caminho.linhas[tela];
    if (!linha) return;
    const chave = [tela, caminho.inicial, caminho.final, caminho.custoBrl, caminho.sobraUsd, linha.id].join("|");
    if (!forcar && chave === ultimaChave) return;
    const mudouTela = Number(secao.dataset.telaAtual ?? -1) !== tela;
    ultimaChave = chave;
    secao.dataset.telaAtual = String(tela);

    const ultima = tela === 4;
    arrumarMesa(linha);
    $("hPasso").textContent = "Etapa " + (tela + 1) + " de 5 · " + linha.nome;
    $("hTitulo").textContent = TITULOS[linha.id](caminho);
    $("hFrase").textContent = linha.frase;
    $("hValores").innerHTML = "<span>" + linha.antes + '</span><i class="seta" aria-hidden="true"></i><span class="sr">virou</span><strong>'
      + linha.depois + "</strong>" + (linha.custo === null ? "" : "<em>Custo: " + brl(linha.custo) + "</em>");

    [...barra.querySelectorAll("button")].forEach((btn, i) => {
      btn.setAttribute("aria-pressed", String(i === tela));
      btn.classList.toggle("feita", i <= tela);
    });

    // Crossfade suave entre poses sem usar hidden (evita reflow e piscadas)
    poses.forEach((img) => {
      const ativa = Number(img.dataset.tela) === tela;
      img.classList.toggle("ativa", ativa);
      img.setAttribute("aria-hidden", String(!ativa));
    });
    if (mudouTela && direcao !== 0) {
      dispararImpulso(direcao);
    }

    $("hVoltar").disabled = tela === 0;
    $("hSeguir").textContent = ultima ? "Ver recibo completo" : "Próxima etapa";
    secao.dataset.etapa = linha.id;
  }

  function calcularScroll() {
    scrollPendente = false;
    if (!caminho || secao.hidden) {
      cena3d?.definirScroll(0, 0);
      return;
    }
    const vh = Math.max(1, window.innerHeight);
    const heroRect = hero.getBoundingClientRect();
    const jornRect = secao.getBoundingClientRect();

    const transicaoHero = Math.max(1, heroRect.height * 0.72);
    const heroRatio = Math.max(0, Math.min(1, -heroRect.top / transicaoHero));

    const pista = Math.max(1, jornRect.height - vh);
    const jornadaRatio = Math.max(0, Math.min(1, -jornRect.top / pista));

    cena3d?.definirScroll(heroRatio, jornadaRatio);

    const emJornada = heroRatio > 0.55 && jornRect.bottom > vh * 0.35;
    experiencia.classList.toggle("em-jornada", emJornada);
    if (legenda) legenda.classList.toggle("ativa", emJornada);

    // Durante pulo programático por clique/teclado, mantém a etapa alvo travada sem piscar pelas etapas do meio
    if (destinoProgramatico) {
      const chegou = Math.abs(window.scrollY - destinoProgramatico.alvoY) < 24;
      const expirou = performance.now() > destinoProgramatico.expiraEm;
      if (chegou || expirou) {
        destinoProgramatico = null;
      } else {
        return;
      }
    }

    if (emJornada) {
      const novaTela = Math.min(4, Math.max(0, Math.floor(jornadaRatio * 4.999)));
      if (novaTela !== tela) {
        const dir = novaTela > tela ? 1 : -1;
        tela = novaTela;
        renderizarEtapa(false, dir);
      }
    }
  }

  function aoRolar() {
    if (scrollPendente) return;
    scrollPendente = true;
    requestAnimationFrame(calcularScroll);
  }

  // Se a pessoa rolar manualmente com roda do mouse ou toque, libera imediatamente a trava programática
  const cancelarTrava = () => { destinoProgramatico = null; };
  window.addEventListener("wheel", cancelarTrava, { passive: true });
  window.addEventListener("touchstart", cancelarTrava, { passive: true });

  function irParaEtapa(indice, focar = false) {
    if (!caminho) return;
    if (indice > 4) {
      destinoProgramatico = null;
      aoTerminar?.();
      return;
    }
    const anterior = tela;
    const nova = Math.max(0, Math.min(4, indice));
    const dir = nova >= anterior ? 1 : -1;
    tela = nova;
    renderizarEtapa(true, dir);
    cena3d?.definirEtapa(tela);

    const vh = Math.max(1, window.innerHeight);
    const topoSecao = window.scrollY + secao.getBoundingClientRect().top;
    const pista = Math.max(1, secao.offsetHeight - vh);
    const alvoY = Math.round(topoSecao + ((tela + 0.5) / 5) * pista);

    if (!reduzido.matches) {
      destinoProgramatico = { tela, alvoY, expiraEm: performance.now() + 950 };
    } else {
      destinoProgramatico = null;
    }

    window.scrollTo({ top: alvoY, behavior: reduzido.matches ? "auto" : "smooth" });
    experiencia.classList.add("em-jornada");
    if (legenda) legenda.classList.add("ativa");
    if (focar) $("hTitulo").focus({ preventScroll: true });
  }

  $("hVoltar").onclick = () => irParaEtapa(tela - 1, true);
  $("hSeguir").onclick = () => irParaEtapa(tela + 1, true);
  barra.onclick = (e) => {
    const btn = e.target.closest("[data-etapa]");
    if (btn) irParaEtapa(Number(btn.dataset.etapa), true);
  };
  secao.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" && tela < 4) { e.preventDefault(); irParaEtapa(tela + 1, true); }
    if (e.key === "ArrowLeft" && tela > 0) { e.preventDefault(); irParaEtapa(tela - 1, true); }
  });

  window.addEventListener("scroll", aoRolar, { passive: true });
  window.addEventListener("resize", aoRolar, { passive: true });

  iniciarLoopLina();

  return {
    atualizar() {
      renderizarEtapa(true, 0);
      calcularScroll();
    },
    abrir() {
      irParaEtapa(0, true);
    },
    irParaEtapa,
  };
}
