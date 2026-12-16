// Período = intervalo de datas (AAAA-MM-DD, as duas pontas incluídas).
// Mês e ano são só intervalos "redondos"; o calendário escolhe qualquer intervalo de dias.

export type Faixa = { de: string; ate: string };

export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const MESES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const paraData = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const somaDias = (s: string, n: number) => { const d = paraData(s); d.setDate(d.getDate() + n); return iso(d); };
export const ultimoDia = (ano: number, mes: number) => new Date(ano, mes + 1, 0).getDate();

export const faixaMes = (ano: number, mes: number): Faixa => {
  const d = new Date(ano, mes, 1); // aceita mês fora de 0-11 (vira o ano)
  return { de: iso(d), ate: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(ultimoDia(d.getFullYear(), d.getMonth()))}` };
};
export const faixaAno = (ano: number): Faixa => ({ de: `${ano}-01-01`, ate: `${ano}-12-31` });
/** "Tudo": desde o primeiro lançamento até o último */
export const FAIXA_TUDO: Faixa = { de: "0000-01-01", ate: "9999-12-31" };
export const ehTudo = (f: Faixa) => f.de === FAIXA_TUDO.de && f.ate === FAIXA_TUDO.ate;

/** Quantos dias tem a faixa (de e até contam) */
export const nDias = (f: Faixa) => Math.round((paraData(f.ate).getTime() - paraData(f.de).getTime()) / 86400000) + 1;

/** É um mês inteiro? devolve {ano, mes} */
export function mesInteiro(f: Faixa) {
  const d = paraData(f.de);
  if (d.getDate() !== 1) return null;
  const m = faixaMes(d.getFullYear(), d.getMonth());
  return m.ate === f.ate ? { ano: d.getFullYear(), mes: d.getMonth() } : null;
}
export function anoInteiro(f: Faixa) {
  const a = Number(f.de.slice(0, 4));
  return f.de === `${a}-01-01` && f.ate === `${a}-12-31` ? a : null;
}

export type Modo = "mes" | "ano" | "tudo" | "dias";
export const modoDe = (f: Faixa): Modo => (ehTudo(f) ? "tudo" : mesInteiro(f) ? "mes" : anoInteiro(f) !== null ? "ano" : "dias");

/** Anda n períodos pra frente/trás: mês inteiro anda de mês, ano de ano, intervalo livre pelo próprio tamanho */
export function desloca(f: Faixa, n: number): Faixa {
  if (ehTudo(f)) return f;
  const m = mesInteiro(f);
  if (m) return faixaMes(m.ano, m.mes + n);
  const a = anoInteiro(f);
  if (a !== null) return faixaAno(a + n);
  const passo = nDias(f) * n;
  return { de: somaDias(f.de, passo), ate: somaDias(f.ate, passo) };
}

const dm = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
const dmy = (s: string) => `${dm(s)}/${s.slice(0, 4)}`;

/** "dezembro 2026", "2026", "05/12/2026" ou "05/12 – 20/12/2026" (curto: "dez/2026") */
export function nomeFaixa(f: Faixa, curto = false) {
  if (ehTudo(f)) return curto ? "tudo" : "Desde o começo";
  const m = mesInteiro(f);
  if (m) return curto ? `${MESES_CURTO[m.mes]}/${m.ano}` : `${MESES[m.mes]} ${m.ano}`;
  const a = anoInteiro(f);
  if (a !== null) return String(a);
  if (f.de === f.ate) return dmy(f.de);
  if (f.de.slice(0, 4) === f.ate.slice(0, 4)) return `${dm(f.de)} – ${dmy(f.ate)}`;
  return `${dmy(f.de)} – ${dmy(f.ate)}`;
}

export const dentro = (data: string, f: Faixa) => data >= f.de && data <= f.ate;
