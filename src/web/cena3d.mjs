// Cena Three.js de massinha tátil: moeda R$ ⇄ US$, 100 massinhas 3D conduzidas pelo scroll
// e camadas de profundidade com parallax de mouse e sombras projetadas em 1/4 da velocidade.
import * as THREE from "./vendor/three-0.187.0/three.module.js";
import { contarMassinhas } from "./caminho.mjs";

const CORES = {
  reais: new THREE.Color("#d9b896"),
  cambio: new THREE.Color("#4ea58b"),
  iof: new THREE.Color("#c94739"),
  spread: new THREE.Color("#e39822"),
  taxa: new THREE.Color("#8f5eb9"),
  cotas: new THREE.Color("#17799f"),
  sobra: new THREE.Color("#49b3d6"),
};

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

function rng(semente) {
  let s = semente >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s + 0.5) / 4294967296;
  };
}

// Textura procedural de argila/massinha (relevo suave + marcas orgânicas de dedo).
function criarMapaMassinha() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 256, 256);
  const rand = rng(4217);
  for (let i = 0; i < 420; i++) {
    const x = rand() * 256, y = rand() * 256, r = 6 + rand() * 22;
    const tom = Math.round(112 + rand() * 32);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${tom},${tom},${tom},0.22)`);
    g.addColorStop(1, "rgba(128,128,128,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(155,155,155,0.14)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    const y0 = rand() * 256;
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(85, y0 + (rand() - 0.5) * 32, 170, y0 + (rand() - 0.5) * 32, 256, y0 + (rand() - 0.5) * 20);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

// Face da moeda em massinha (cor + mapa de relevo correspondente para luz real).
function criarFaceMoeda({ simbolo, subtitulo, fundo, aro, texto, brilho }) {
  const tam = 512;
  const corCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  corCanvas.width = corCanvas.height = bumpCanvas.width = bumpCanvas.height = tam;
  const c = corCanvas.getContext("2d");
  const b = bumpCanvas.getContext("2d");

  const grad = c.createRadialGradient(tam * 0.38, tam * 0.32, 24, tam * 0.5, tam * 0.5, tam * 0.52);
  grad.addColorStop(0, brilho);
  grad.addColorStop(1, fundo);
  c.fillStyle = grad;
  c.fillRect(0, 0, tam, tam);

  b.fillStyle = "#767676";
  b.fillRect(0, 0, tam, tam);

  const rand = rng(simbolo === "R$" ? 91 : 204);
  for (let i = 0; i < 240; i++) {
    const x = rand() * tam, y = rand() * tam, r = 2 + rand() * 14;
    c.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(20,49,60,0.05)";
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  c.strokeStyle = aro;
  c.lineWidth = 28;
  c.beginPath();
  c.arc(tam / 2, tam / 2, tam * 0.42, 0, Math.PI * 2);
  c.stroke();

  b.strokeStyle = "#e6e6e6";
  b.lineWidth = 32;
  b.beginPath();
  b.arc(tam / 2, tam / 2, tam * 0.42, 0, Math.PI * 2);
  b.stroke();

  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const px = tam / 2 + Math.cos(ang) * tam * 0.34;
    const py = tam / 2 + Math.sin(ang) * tam * 0.34;
    c.fillStyle = aro;
    c.beginPath();
    c.arc(px, py, 6, 0, Math.PI * 2);
    c.fill();
    b.fillStyle = "#d2d2d2";
    b.beginPath();
    b.arc(px, py, 7, 0, Math.PI * 2);
    b.fill();
  }

  c.fillStyle = texto;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = '800 176px "Arial Rounded MT Bold", "Segoe UI", system-ui, sans-serif';
  c.fillText(simbolo, tam / 2, tam * 0.48);

  b.fillStyle = "#ffffff";
  b.textAlign = "center";
  b.textBaseline = "middle";
  b.font = '800 176px "Arial Rounded MT Bold", "Segoe UI", system-ui, sans-serif';
  b.fillText(simbolo, tam / 2, tam * 0.48);

  c.font = '700 34px "Arial Rounded MT Bold", "Segoe UI", system-ui, sans-serif';
  c.globalAlpha = 0.78;
  c.fillText(subtitulo, tam / 2, tam * 0.72);
  c.globalAlpha = 1;

  const map = new THREE.CanvasTexture(corCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;
  return { map, bumpMap };
}

function criarMoeda(bumpMassa) {
  const grupo = new THREE.Group();
  const raio = 1.18, meiaEspessura = 0.16;

  const perfil = [
    new THREE.Vector2(0.0, -meiaEspessura),
    new THREE.Vector2(raio * 0.86, -meiaEspessura),
    new THREE.Vector2(raio * 0.96, -meiaEspessura * 0.76),
    new THREE.Vector2(raio, -meiaEspessura * 0.3),
    new THREE.Vector2(raio, meiaEspessura * 0.3),
    new THREE.Vector2(raio * 0.96, meiaEspessura * 0.76),
    new THREE.Vector2(raio * 0.86, meiaEspessura),
    new THREE.Vector2(0.0, meiaEspessura),
  ];
  const corpoGeo = new THREE.LatheGeometry(perfil, 56);
  corpoGeo.rotateX(Math.PI / 2);
  const corpoMat = new THREE.MeshStandardMaterial({
    color: "#d99a4e",
    roughness: 0.72,
    metalness: 0.08,
    bumpMap: bumpMassa,
    bumpScale: 0.035,
  });
  const corpo = new THREE.Mesh(corpoGeo, corpoMat);
  corpo.castShadow = true;
  corpo.receiveShadow = true;
  grupo.add(corpo);

  const faceR = criarFaceMoeda({
    simbolo: "R$",
    subtitulo: "REAL",
    fundo: "#d9b48c",
    brilho: "#f2dbc0",
    aro: "#b8451c",
    texto: "#14313c",
  });
  const discoGeo = new THREE.CircleGeometry(raio * 0.89, 56);
  const frente = new THREE.Mesh(
    discoGeo,
    new THREE.MeshStandardMaterial({
      map: faceR.map,
      bumpMap: faceR.bumpMap,
      bumpScale: 0.06,
      roughness: 0.76,
      metalness: 0.04,
    }),
  );
  frente.position.z = meiaEspessura + 0.004;
  frente.castShadow = true;
  frente.receiveShadow = true;
  grupo.add(frente);

  const faceU = criarFaceMoeda({
    simbolo: "US$",
    subtitulo: "DÓLAR",
    fundo: "#3a947d",
    brilho: "#72c7ad",
    aro: "#14313c",
    texto: "#fffaf2",
  });
  const verso = new THREE.Mesh(
    discoGeo,
    new THREE.MeshStandardMaterial({
      map: faceU.map,
      bumpMap: faceU.bumpMap,
      bumpScale: 0.06,
      roughness: 0.74,
      metalness: 0.05,
    }),
  );
  verso.rotation.y = Math.PI;
  verso.position.z = -(meiaEspessura + 0.004);
  verso.castShadow = true;
  verso.receiveShadow = true;
  grupo.add(verso);

  const aroGeo = new THREE.TorusGeometry(raio * 0.97, 0.065, 16, 64);
  const aroMat = new THREE.MeshStandardMaterial({
    color: "#e2a13a",
    roughness: 0.68,
    metalness: 0.06,
    bumpMap: bumpMassa,
    bumpScale: 0.03,
  });
  const aro = new THREE.Mesh(aroGeo, aroMat);
  aro.castShadow = true;
  grupo.add(aro);

  return grupo;
}

function alocarEsferas(caminho) {
  const massas = contarMassinhas(caminho.partes);
  const mapa = Object.fromEntries(massas.map((p) => [p.id, p.n]));
  const ids = ["iof", "spread", "taxa", "sobra", "cotas"].filter((id) => (mapa[id] ?? 0) > 0);
  const base = {};
  let soma = 0;
  for (const id of ids) {
    base[id] = Math.max(1, Math.floor(mapa[id]));
    soma += base[id];
  }
  while (soma > 100) {
    const maior = ids.reduce((a, b) => (base[a] > base[b] ? a : b));
    base[maior] -= 1;
    soma -= 1;
  }
  const restos = ids.map((id) => [id, mapa[id] - base[id]]).sort((a, b) => b[1] - a[1]);
  let k = 0;
  while (soma < 100 && restos.length) {
    base[restos[k % restos.length][0]] += 1;
    soma += 1;
    k += 1;
  }

  const lista = [];
  const ordem = ["iof", "spread", "taxa", "sobra", "cotas"];
  for (const id of ordem) {
    const qtd = base[id] ?? 0;
    const escala = qtd === 1 && (mapa[id] ?? 0) < 0.72 ? Math.max(0.68, Math.sqrt(mapa[id])) : 1;
    for (let i = 0; i < qtd; i++) {
      lista.push({ id, ordemNoGrupo: i, totalNoGrupo: qtd, escala });
    }
  }
  return lista;
}

export function iniciarCena3D(canvas, wrapper) {
  if (!canvas || !wrapper) return { atualizarDados() {}, definirScroll() {}, definirEtapa() {}, redimensionar() {} };

  const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  } catch {
    wrapper.classList.add("sem-webgl");
    return { atualizarDados() {}, definirScroll() {}, definirEtapa() {}, redimensionar() {} };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
  camera.position.set(0, 0.1, 8.6);

  // Iluminação de estúdio suave para textura de massinha
  const hemi = new THREE.HemisphereLight("#f4fbfe", "#3b6575", 1.25);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight("#fff8ee", 2.05);
  keyLight.position.set(4.2, 6.2, 7.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 22;
  keyLight.shadow.camera.left = -6.5;
  keyLight.shadow.camera.right = 6.5;
  keyLight.shadow.camera.top = 5.5;
  keyLight.shadow.camera.bottom = -5.5;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.radius = 4;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight("#ffd9b3", 0.72);
  rimLight.position.set(-5.5, -2.0, 3.2);
  scene.add(rimLight);

  // Plano invisível que recebe sombras projetadas no fundo (parallax em 1/4 da velocidade)
  const sombraPlano = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 18),
    new THREE.ShadowMaterial({ color: "#0e2a35", opacity: 0.15 }),
  );
  sombraPlano.position.set(0, 0, -2.25);
  sombraPlano.receiveShadow = true;
  scene.add(sombraPlano);

  const bumpMassa = criarMapaMassinha();

  const palcoGrupo = new THREE.Group();
  scene.add(palcoGrupo);

  // Moeda R$ ⇄ US$ (em zona aérea dedicada, nunca colide com as massinhas)
  const moeda = criarMoeda(bumpMassa);
  palcoGrupo.add(moeda);

  // 100 massinhas 3D instanciadas (1 draw call)
  const esferaGeo = new THREE.SphereGeometry(0.104, 22, 16);
  const esferaMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.78,
    metalness: 0.03,
    bumpMap: bumpMassa,
    bumpScale: 0.04,
  });
  const massinhas = new THREE.InstancedMesh(esferaGeo, esferaMat, 100);
  massinhas.castShadow = true;
  massinhas.receiveShadow = true;
  massinhas.frustumCulled = false;
  palcoGrupo.add(massinhas);

  // Bandeja de custos (canto inferior direito da área 3D) e base das cotas (esquerda-centro)
  const bandejaCustos = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.78, 0.08, 40),
    new THREE.MeshStandardMaterial({ color: "#f6e6df", roughness: 0.84, metalness: 0.02, bumpMap: bumpMassa, bumpScale: 0.02, transparent: true, opacity: 0 }),
  );
  bandejaCustos.position.set(1.30, -1.24, -0.05);
  bandejaCustos.receiveShadow = true;
  palcoGrupo.add(bandejaCustos);

  const baseCotas = new THREE.Mesh(
    new THREE.CylinderGeometry(1.08, 1.16, 0.09, 48),
    new THREE.MeshStandardMaterial({ color: "#dceef4", roughness: 0.82, metalness: 0.02, bumpMap: bumpMassa, bumpScale: 0.02, transparent: true, opacity: 0 }),
  );
  baseCotas.position.set(-0.68, -1.24, 0.05);
  baseCotas.receiveShadow = true;
  palcoGrupo.add(baseCotas);

  // Elementos flutuantes de massinha posicionados nas margens externas para parallax sem obstruir a cena
  const flutuantesGrupo = new THREE.Group();
  scene.add(flutuantesGrupo);
  const paletaFlutuante = ["#e8743f", "#e2a13a", "#49b3d6", "#4e9b83", "#8f5eb9", "#f4d7bc"];
  const randF = rng(731);
  const flutuantes = [];
  const discoMiniGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.055, 24);
  discoMiniGeo.rotateX(Math.PI / 2);

  const posicoesMargem = [
    [-4.3, 1.9, 1.6], [-4.5, -1.5, 0.4], [-3.9, 0.3, -1.7],
    [4.4, 2.0, 1.4], [4.6, -1.7, 1.8], [4.2, 0.1, -1.6],
    [0.15, 2.5, -1.4], [2.2, -2.35, -0.8], [-1.9, -2.4, -1.5],
    [3.8, 2.4, -1.8],
  ];

  for (let i = 0; i < posicoesMargem.length; i++) {
    const [xBase, yBase, z] = posicoesMargem[i];
    const camada = z > 1.0 ? "frente" : z > -1.0 ? "meio" : "fundo";
    const raio = camada === "frente" ? 0.16 + randF() * 0.06 : 0.13 + randF() * 0.07;
    const eMoedinha = i % 3 === 1;
    const geo = eMoedinha ? discoMiniGeo : new THREE.SphereGeometry(raio, 18, 14);
    const mat = new THREE.MeshStandardMaterial({
      color: paletaFlutuante[i % paletaFlutuante.length],
      roughness: camada === "frente" ? 0.68 : 0.82,
      metalness: eMoedinha ? 0.09 : 0.03,
      bumpMap: bumpMassa,
      bumpScale: 0.03,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(xBase, yBase, z);
    mesh.castShadow = camada !== "fundo";
    flutuantesGrupo.add(mesh);
    flutuantes.push({
      mesh,
      base: new THREE.Vector3(xBase, yBase, z),
      fatorParallax: camada === "frente" ? 0.56 : camada === "meio" ? 0.28 : 0.12,
      vel: 0.45 + randF() * 0.8,
      fase: randF() * Math.PI * 2,
      eMoedinha,
    });
  }

  // Deformações orgânicas determinísticas por bolinha
  const randM = rng(10200);
  const variacaoEsfera = Array.from({ length: 100 }, () => ({
    sx: 0.93 + randM() * 0.13,
    sy: 0.92 + randM() * 0.13,
    sz: 0.93 + randM() * 0.13,
    rx: randM() * Math.PI,
    ry: randM() * Math.PI,
    fase: randM() * Math.PI * 2,
    orbitaAng: randM() * Math.PI * 2,
    orbitaRaio: 1.72 + randM() * 0.62,
    orbitaY: (randM() - 0.5) * 1.75,
  }));

  let alocacao = Array.from({ length: 100 }, (_, i) => ({
    id: i < 1 ? "iof" : i < 3 ? "spread" : i < 8 ? "taxa" : i < 10 ? "sobra" : "cotas",
    ordemNoGrupo: i,
    totalNoGrupo: 10,
    escala: 1,
  }));
  let operacao = "compra";
  let scrollHero = 0;
  let progressoJornada = 0;
  let progressoSuave = 0;
  let heroSuave = 0;
  let mouseAlvo = { x: 0, y: 0 };
  let mouseAtual = { x: 0, y: 0 };
  let visivel = true;
  let mobile = false;
  let tempo = 0;
  let ultimoFrame = performance.now();
  let rafId = 0;
  let precisaDesenhar = true;

  const dummy = new THREE.Object3D();
  const corTmp = new THREE.Color();
  const posInicio = new THREE.Vector3();
  const posGrade = new THREE.Vector3();
  const posAlvo = new THREE.Vector3();
  const posFinal = new THREE.Vector3();

  // Grade 10x10 na zona A: x ∈ [-1.60, +0.25], y ∈ [-1.08, +0.76] — deixa ampla margem para a moeda!
  function posicaoGrade(idx, out) {
    const col = 9 - Math.floor(idx / 10);
    const lin = idx % 10;
    const esp = 0.205;
    out.set((col - 4.5) * esp - 0.68, (4.5 - lin) * esp - 0.16, Math.sin(idx * 0.6) * 0.04);
    return out;
  }

  // Bandeja de custos na zona B: x = +1.30, y = -1.10..
  function posicaoCusto(ordemGeral, out) {
    const camada = Math.floor(ordemGeral / 7);
    const slot = ordemGeral % 7;
    if (slot === 0) {
      out.set(1.30, -1.09 + camada * 0.19, -0.05);
    } else {
      const ang = ((slot - 1) / 6) * Math.PI * 2 + camada * 0.45;
      const r = 0.23;
      out.set(1.30 + Math.cos(ang) * r, -1.09 + camada * 0.19, -0.05 + Math.sin(ang) * r);
    }
    return out;
  }

  // Pilhas finais de cotas em dólar na zona C: x ≈ -0.68, y ∈ [-1.08, +0.16]
  function posicaoCotaFinal(ordem, total, out) {
    const colunas = Math.min(20, Math.max(8, Math.ceil(total / 5)));
    const pilha = ordem % colunas;
    const altura = Math.floor(ordem / colunas);
    const porLinha = Math.ceil(Math.sqrt(colunas * 1.2));
    const cx = pilha % porLinha;
    const cz = Math.floor(pilha / porLinha);
    const totalZ = Math.ceil(colunas / porLinha);
    const esp = 0.23;
    out.set(
      (cx - (porLinha - 1) / 2) * esp - 0.68,
      -1.08 + altura * 0.195,
      (cz - (totalZ - 1) / 2) * esp + 0.05,
    );
    return out;
  }

  // Sobra em dólar claramente separada entre as cotas e a bandeja de custos
  function posicaoSobraFinal(ordem, total, out) {
    const ang = total <= 1 ? 0 : (ordem / total) * Math.PI * 2;
    const r = total <= 1 ? 0 : 0.15 + Math.floor(ordem / 6) * 0.12;
    out.set(0.36 + Math.cos(ang) * r, -0.84 + Math.floor(ordem / 6) * 0.19 + Math.sin(ordem) * 0.03, 0.34 + Math.sin(ang) * r);
    return out;
  }

  function redimensionar() {
    const rect = wrapper.getBoundingClientRect();
    const w = Math.max(1, Math.round(canvas.clientWidth || rect.width));
    const h = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight));
    mobile = window.innerWidth < 960;
    camera.aspect = w / h;
    camera.fov = mobile ? 43 : 35;
    camera.position.z = mobile ? 9.8 : 8.5;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    precisaDesenhar = true;
  }

  function desenharQuadro(dt) {
    const semMovimento = reduzido.matches;
    const fatorLerp = semMovimento ? 1 : Math.min(1, dt * 11.5);
    progressoSuave = lerp(progressoSuave, progressoJornada, fatorLerp);
    heroSuave = lerp(heroSuave, scrollHero, fatorLerp);
    mouseAtual.x = lerp(mouseAtual.x, semMovimento ? 0 : mouseAlvo.x, Math.min(1, dt * 6));
    mouseAtual.y = lerp(mouseAtual.y, semMovimento ? 0 : mouseAlvo.y, Math.min(1, dt * 6));
    if (!semMovimento) tempo += dt;

    const p = progressoSuave;
    const h = heroSuave;

    // Fases dos 5 atos no scroll (0..1)
    const atoIof = smooth(0.02, 0.14, p);
    const atoCambio = smooth(0.20, 0.34, p);
    const atoSpread = smooth(0.40, 0.54, p);
    const atoTaxa = smooth(0.60, 0.73, p);
    const atoFinal = smooth(0.76, 0.89, p);

    // Enquadramento responsivo baseado no frustum real da câmera
    const meiaAltura = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    const meiaLargura = meiaAltura * camera.aspect;
    const palcoX = mobile ? 0 : lerp(meiaLargura * 0.48, meiaLargura * 0.42, h);
    const palcoY = mobile ? lerp(meiaAltura * 0.56, meiaAltura * 0.45, h) : lerp(0.18, 0.0, h);
    const escalaDesktop = Math.min(1.02, (meiaLargura * 0.46) / 2.05);
    const escalaMobile = Math.min(0.72, (meiaLargura * 0.86) / 2.05);
    const palcoEscala = mobile ? lerp(escalaMobile * 0.88, escalaMobile, h) : lerp(escalaDesktop * 1.04, escalaDesktop, h);
    palcoGrupo.position.set(
      palcoX + mouseAtual.x * 0.22,
      palcoY - mouseAtual.y * 0.16,
      0,
    );
    palcoGrupo.scale.setScalar(palcoEscala);
    palcoGrupo.rotation.y = mouseAtual.x * 0.14;
    palcoGrupo.rotation.x = mouseAtual.y * 0.10;

    // Luz + sombra projetada em 1/4 da velocidade do parallax do mouse
    keyLight.position.x = 4.2 - mouseAtual.x * 1.05;
    keyLight.position.y = 6.2 + mouseAtual.y * 0.85;
    sombraPlano.position.x = mouseAtual.x * 0.055;
    sombraPlano.position.y = -mouseAtual.y * 0.04;

    // Moeda R$ ⇄ US$ em zona aérea exclusiva (nunca entra no meio das massinhas!)
    // Atos 0..3: pedestal aéreo à direita (+1.32, +0.94); no Câmbio, gira 180° no próprio eixo sem invadir a grade;
    // Ato 4: desliza por arco alto até flutuar sobre as cotas (-0.68, +1.18).
    const escalaBaseMoeda = mobile ? lerp(0.86, 0.43, h) : lerp(1.10, 0.47, h);
    const destaqueCambio = Math.sin(atoCambio * Math.PI);
    const destaqueFinal = atoFinal * 0.08;
    moeda.scale.setScalar(escalaBaseMoeda + destaqueCambio * 0.10 * h + destaqueFinal * h);

    const moedaX = lerp(0, lerp(1.32, -0.68, atoFinal), h);
    const arcoAltoFinal = Math.sin(atoFinal * Math.PI) * 0.34;
    const flutuacaoMoeda = semMovimento ? 0 : Math.sin(tempo * 1.45) * 0.06;
    const moedaY = lerp(flutuacaoMoeda, lerp(0.94, 1.18, atoFinal) + arcoAltoFinal + flutuacaoMoeda * 0.7, h);
    const moedaZ = lerp(0.35, 0.24 + destaqueCambio * 0.32, h);
    moeda.position.set(moedaX, moedaY, moedaZ);

    const baseFlip = operacao === "resgate" ? Math.PI : 0;
    const giroHero = semMovimento ? 0.22 : Math.sin(tempo * 0.85) * 0.40;
    const giroCambio = operacao === "resgate" ? -atoCambio * Math.PI : atoCambio * Math.PI;
    moeda.rotation.y = baseFlip + lerp(giroHero, giroCambio + (semMovimento ? 0 : Math.sin(tempo * 0.7) * 0.12), h);
    moeda.rotation.x = (semMovimento ? 0.08 : Math.cos(tempo * 0.65) * 0.08) + mouseAtual.y * 0.16;
    moeda.rotation.z = semMovimento ? 0 : Math.sin(tempo * 0.5) * 0.04;

    // Bandejas aparecem suavemente durante o scrollytelling
    const visBandeja = h * smooth(0.0, 0.15, p);
    bandejaCustos.material.opacity = visBandeja * 0.92;
    bandejaCustos.scale.setScalar(lerp(0.6, 1, visBandeja));
    baseCotas.material.opacity = h * atoFinal * 0.92;
    baseCotas.scale.setScalar(lerp(0.6, 1, atoFinal));

    // Atualiza as 100 massinhas 3D
    const totalIof = alocacao.filter((x) => x.id === "iof").length;
    const totalSpread = alocacao.filter((x) => x.id === "spread").length;

    for (let i = 0; i < 100; i++) {
      const item = alocacao[i];
      const v = variacaoEsfera[i];

      // No Hero, halo orbital fora do raio da moeda; na Jornada, desdobra na grade 10x10
      const angHero = v.orbitaAng + tempo * (0.18 + (i % 5) * 0.03);
      posInicio.set(
        Math.cos(angHero) * v.orbitaRaio,
        v.orbitaY + Math.sin(tempo + v.fase) * 0.09,
        Math.sin(angHero) * 0.55 - 0.65,
      );
      posicaoGrade(i, posGrade);

      const tDesdobrar = smooth(0, 1, h);
      posFinal.lerpVectors(posInicio, posGrade, tDesdobrar);

      // Onda de cor Real -> Dólar na etapa de Câmbio
      const ondaCambio = smooth(0, 1, clamp01(atoCambio * 1.45 - (i / 100) * 0.45));
      corTmp.copy(CORES.reais).lerp(CORES.cambio, ondaCambio);

      let progressoSaida = 0;
      let ordemCusto = 0;

      if (item.id === "iof") {
        progressoSaida = atoIof;
        ordemCusto = item.ordemNoGrupo;
        corTmp.lerp(CORES.iof, smooth(0, 0.55, atoIof));
      } else if (item.id === "spread") {
        progressoSaida = atoSpread;
        ordemCusto = totalIof + item.ordemNoGrupo;
        corTmp.lerp(CORES.spread, smooth(0, 0.55, atoSpread));
      } else if (item.id === "taxa") {
        progressoSaida = atoTaxa;
        ordemCusto = totalIof + totalSpread + item.ordemNoGrupo;
        corTmp.lerp(CORES.taxa, smooth(0, 0.55, atoTaxa));
      } else if (item.id === "sobra") {
        corTmp.lerp(CORES.sobra, atoFinal);
        if (atoFinal > 0.001) {
          posicaoSobraFinal(item.ordemNoGrupo, item.totalNoGrupo, posAlvo);
          posFinal.lerp(posAlvo, atoFinal);
          posFinal.y += Math.sin(atoFinal * Math.PI) * 0.22;
        }
      } else {
        corTmp.lerp(CORES.cotas, atoFinal);
        if (atoFinal > 0.001) {
          posicaoCotaFinal(item.ordemNoGrupo, item.totalNoGrupo, posAlvo);
          posFinal.lerp(posAlvo, atoFinal);
          posFinal.y += Math.sin(atoFinal * Math.PI) * 0.18;
        }
      }

      if (progressoSaida > 0.001) {
        posicaoCusto(ordemCusto, posAlvo);
        posFinal.lerp(posAlvo, progressoSaida);
        // Arco baixo e elegante por fora da grade, sem nunca cruzar a moeda aérea
        posFinal.y += Math.sin(progressoSaida * Math.PI) * 0.16;
        posFinal.z += Math.sin(progressoSaida * Math.PI) * 0.36;
      }

      const escalaHero = i % 6 === 0 ? 0.85 : 0.001;
      const escalaAtual = lerp(escalaHero, item.escala, tDesdobrar);
      const respiro = semMovimento ? 0 : Math.sin(tempo * 1.6 + v.fase) * 0.015 * (1 - atoFinal * 0.6);

      dummy.position.set(posFinal.x, posFinal.y + respiro, posFinal.z);
      dummy.rotation.set(v.rx + tempo * 0.14 * (1 - atoFinal), v.ry + tempo * 0.11 * (1 - atoFinal), 0);
      dummy.scale.set(v.sx * escalaAtual, v.sy * escalaAtual, v.sz * escalaAtual);
      dummy.updateMatrix();
      massinhas.setMatrixAt(i, dummy.matrix);
      massinhas.setColorAt(i, corTmp);
    }
    massinhas.instanceMatrix.needsUpdate = true;
    if (massinhas.instanceColor) massinhas.instanceColor.needsUpdate = true;

    // Elementos flutuantes nas margens externas (parallax de mouse sem invadir a cena)
    for (const f of flutuantes) {
      const flutua = semMovimento ? 0 : Math.sin(tempo * f.vel + f.fase) * 0.14;
      const desvX = mouseAtual.x * f.fatorParallax;
      const desvY = -mouseAtual.y * f.fatorParallax * 0.65;
      f.mesh.visible = !mobile;
      if (!mobile) {
        f.mesh.position.set(
          f.base.x + desvX,
          f.base.y + flutua + desvY + h * (f.fatorParallax * 0.6),
          f.base.z,
        );
        if (f.eMoedinha) {
          f.mesh.rotation.y = tempo * 0.8 + f.fase + mouseAtual.x * 0.45;
          f.mesh.rotation.x = 0.35 + mouseAtual.y * 0.3;
        } else {
          f.mesh.rotation.y = tempo * 0.3 + f.fase;
        }
      }
    }

    wrapper.style.setProperty("--mx", mouseAtual.x.toFixed(4));
    wrapper.style.setProperty("--my", mouseAtual.y.toFixed(4));
    wrapper.style.setProperty("--scroll-p", p.toFixed(4));

    renderer.render(scene, camera);
    precisaDesenhar = false;
  }

  function loop(agora) {
    rafId = 0;
    if (!visivel) return;
    const dt = Math.min(0.05, Math.max(0.001, (agora - ultimoFrame) / 1000));
    ultimoFrame = agora;
    desenharQuadro(dt);
    if (!reduzido.matches || precisaDesenhar) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function agendar() {
    precisaDesenhar = true;
    if (!visivel) return;
    if (reduzido.matches) {
      desenharQuadro(0.016);
    } else if (!rafId) {
      ultimoFrame = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  }

  window.addEventListener("pointermove", (e) => {
    if (reduzido.matches || !visivel) return;
    mouseAlvo.x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    mouseAlvo.y = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  }, { passive: true });

  window.addEventListener("pointerleave", () => {
    mouseAlvo.x = 0;
    mouseAlvo.y = 0;
  }, { passive: true });

  window.addEventListener("resize", () => {
    redimensionar();
    agendar();
  }, { passive: true });

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  });
  canvas.addEventListener("webglcontextrestored", () => agendar());

  reduzido.addEventListener?.("change", () => agendar());

  new IntersectionObserver(([entry]) => {
    visivel = entry.isIntersecting;
    if (visivel) agendar();
    else if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }, { threshold: 0.01 }).observe(wrapper);

  redimensionar();
  agendar();

  return {
    atualizarDados(caminho) {
      if (!caminho) return;
      operacao = caminho.operacao;
      alocacao = alocarEsferas(caminho);
      agendar();
    },
    definirScroll(heroRatio, jornadaRatio) {
      scrollHero = clamp01(heroRatio);
      progressoJornada = clamp01(jornadaRatio);
      agendar();
    },
    definirEtapa(indice) {
      scrollHero = 1;
      progressoJornada = clamp01((indice + 0.5) / 5);
      agendar();
    },
    redimensionar,
  };
}
