// Espaço inseparável: o símbolo da moeda nunca se separa do valor na quebra de linha.
export const fmt = (v, min = 2, max = min) => new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: min, maximumFractionDigits: max,
}).format(v);
export const brl = (value) => "R$ " + fmt(value);
export const usd = (value) => "US$ " + fmt(value);
export const taxa = (value) => "R$ " + fmt(value, 2, 7);
export const pct = (fracao) => fmt(Number(fracao) * 100, 0, 2) + "%";
export const unidades = (value) => fmt(value, 0) + (String(value) === "1" ? " cota" : " cotas");
export function escapar(texto) {
  return String(texto).replace(/[&<>"']/g, (caractere) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[caractere]);
}
