// Tudo o que é feito de massinha: os números do resultado e as 100 bolinhas do dinheiro.
// Cada algarismo é uma sequência de rolinhos: [largura, caminhos]. A textura vem dos filtros no HTML.
const ROLINHOS = {
  0: [64, ["M32 12C14 12 12 34 12 50S14 88 32 88 52 66 52 50 50 12 32 12Z"]],
  1: [40, ["M10 27C18 24 24 18 27 12", "M27 13V88"]],
  2: [62, ["M13 30C13 6 50 6 49 31 48 50 24 62 13 87", "M13 87C26 84 38 90 51 86"]],
  3: [60, ["M13 20C22 7 47 9 46 28 45 43 33 47 25 47", "M25 47C40 46 50 54 49 68 47 92 18 93 11 78"]],
  4: [66, ["M36 12C30 34 20 50 11 63", "M11 64C26 61 40 66 56 63", "M43 36V88"]],
  5: [60, ["M47 13C36 11 27 14 17 12", "M17 13C16 25 14 34 14 45", "M14 46C28 35 50 42 49 64 48 92 20 92 11 79"]],
  6: [62, ["M42 11C24 22 12 42 12 64 12 94 51 94 50 66 49 44 20 42 13 62"]],
  7: [58, ["M11 14C24 11 36 16 48 13", "M48 14C38 40 27 62 23 88"]],
  8: [62, ["M31 48C10 44 12 12 31 12S52 44 31 48C6 52 8 88 31 88S56 52 31 48Z"]],
  9: [62, ["M49 37C43 57 13 56 13 33 13 5 51 6 50 36 50 58 40 76 24 88"]],
  ".": [22, ["M11 87V88"]],
  ",": [24, ["M14 86C14 92 11 97 8 100"]],
};

export function numeroDeMassinha(texto) {
  let x = 0;
  const grupos = [...texto].filter((c) => ROLINHOS[c]).map((c) => {
    const [largura, caminhos] = ROLINHOS[c], inicio = x;
    x += largura + 5;
    return '<g transform="translate(' + inicio + ' 0)">' + caminhos.map((d) => '<path d="' + d + '"/>').join("") + "</g>";
  });
  return '<svg class="numero" aria-hidden="true" viewBox="0 0 ' + (x - 5) + ' 100" style="--l:' + (x - 5) + '">' + grupos.join("") + "</svg>";
}

// Uma massinha vale 1% do dinheiro. A fração que sobra vira uma massinha menor, com área proporcional.
export function pilha(partes, classe = "") {
  const bolinhas = partes.map(({ id, n }) => {
    const inteiras = Math.floor(n + 1e-6), resto = n - inteiras;
    const cor = ' style="--c:var(--m-' + id + ")";
    return ("<i" + cor + '"></i>').repeat(inteiras)
      + (resto > .15 || !inteiras ? "<i" + cor + ";--t:" + Math.max(.4, Math.sqrt(resto)).toFixed(2) + '"></i>' : "");
  }).join("");
  return bolinhas && '<span class="pilha ' + classe + '" aria-hidden="true">' + bolinhas + "</span>";
}

export const dizerMassinhas = (n) => n < .95 ? "menos de 1 massinha"
  : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + (n < 1.05 ? " massinha" : " massinhas");
