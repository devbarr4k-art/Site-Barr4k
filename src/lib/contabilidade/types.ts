// Tipos e regras compartilhados entre o servidor e a tela.
// Valores sempre em CENTAVOS (inteiro) pra não dar erro de arredondamento: R$ 1.500,00 = 150000.

export type Tipo = "entrada" | "saida";

// "Quem recebeu?" (ou quem pagou): a empresa (notas, paga imposto) ou ele como pessoa física (aluguel, coisas pontuais).
// As categorias ficam por baixo, como subcategorias.
export type Conta = "pj" | "pf";
export const CONTAS: Record<Conta, { nome: string; curto: string }> = {
  pj: { nome: "BARR4K PRODUÇÕES LTDA", curto: "Barr4k Produções" },
  pf: { nome: "PESSOA FÍSICA", curto: "Pessoa Física" },
};

/** fora: categoria "desligada" no olhinho; os lançamentos continuam lá, mas não entram em nenhuma soma */
export type Categoria = { id: string; nome: string; tipo: Tipo; cor: string; fora?: boolean };

export type Lancamento = {
  id: string;
  tipo: Tipo;
  conta: Conta;
  valor: number; // centavos
  descricao: string;
  origem: string; // empresa / de onde veio (ou pra quem foi, nas saídas)
  comprovante: string; // caminho do arquivo no bucket privado ("" = sem)
  categoria: string; // id da categoria
  data: string; // AAAA-MM-DD
  obs: string;
  criadoEm: string;
};

// Imposto é pago de uma vez por mês (não por recebimento): um registro por mês.
export type Imposto = {
  mes: string; // AAAA-MM (mês de referência)
  valor: number; // centavos: total = impostos + honorarios + inss (conta como saída)
  impostos: number; // centavos
  honorarios: number; // centavos (contador)
  inss: number; // centavos
  pagoEm: string; // AAAA-MM-DD (dia que pagou)
  comprovante: string;
  obs: string;
  criadoEm: string;
};

// Relatório do mês (o que o contador manda, prints, anotações): arquivos + texto, um registro por mês.
export type Anexo = { caminho: string; nome: string };
export type Relatorio = {
  mes: string; // AAAA-MM
  arquivos: Anexo[];
  texto: string;
  criadoEm: string;
  atualizadoEm: string;
};

export type Dados = { lancamentos: Lancamento[]; categorias: Categoria[]; impostos: Imposto[]; relatorios: Relatorio[]; atualizadoEm: string };

export const CORES = [
  "#8b3dff", "#b07cff", "#4f7bff", "#22d3ee", "#34d399", "#a3e635",
  "#facc15", "#fb923c", "#f87171", "#f472b6", "#e879f9", "#94a3b8",
];

// Categorias de partida, pensadas na rotina dele (parcerias, publis, afiliado, agência, sorteios...).
// Imposto não é categoria: é lançado à parte, um valor por mês ("Imposto de dezembro").
// Ele pode renomear, trocar cor, criar e apagar na aba Categorias.
export const CATEGORIAS_PADRAO: Categoria[] = [
  { id: "parceria", nome: "Parceria", tipo: "entrada", cor: "#8b3dff" },
  { id: "publi", nome: "Publi", tipo: "entrada", cor: "#b07cff" },
  { id: "afiliado", nome: "Afiliado", tipo: "entrada", cor: "#4f7bff" },
  { id: "twitch", nome: "Twitch / Lives", tipo: "entrada", cor: "#22d3ee" },
  { id: "agencia", nome: "BB Agency", tipo: "entrada", cor: "#facc15" },
  { id: "outros-e", nome: "Outros", tipo: "entrada", cor: "#94a3b8" },
  { id: "moradia", nome: "Moradia", tipo: "saida", cor: "#f87171" },
  { id: "alimentacao", nome: "Alimentação", tipo: "saida", cor: "#fb923c" },
  { id: "transporte", nome: "Transporte", tipo: "saida", cor: "#facc15" },
  { id: "sorteios", nome: "Sorteios", tipo: "saida", cor: "#b07cff" },
  { id: "equipe", nome: "Equipe / Editor", tipo: "saida", cor: "#4f7bff" },
  { id: "assinaturas", nome: "Assinaturas", tipo: "saida", cor: "#22d3ee" },
  { id: "lazer", nome: "Lazer", tipo: "saida", cor: "#f472b6" },
  { id: "investimentos", nome: "Investimentos", tipo: "saida", cor: "#34d399" },
  { id: "outros-s", nome: "Outros", tipo: "saida", cor: "#94a3b8" },
];

export const dadosVazios = (): Dados => ({ lancamentos: [], categorias: CATEGORIAS_PADRAO.map((c) => ({ ...c })), impostos: [], relatorios: [], atualizadoEm: "" });

// ---------- Datas ----------
export const hojeISO = () => {
  // data de São Paulo, não do servidor (a Vercel roda em UTC)
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return p; // en-CA já sai AAAA-MM-DD
};
export const ehData = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
export const somaMeses = (iso: string, n: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  const alvo = new Date(y, m - 1 + n, 1);
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  return `${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, "0")}-${String(Math.min(d, ultimo)).padStart(2, "0")}`;
};

// ---------- Dinheiro ----------
const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const brl = (centavos: number) => BRL.format(centavos / 100);
export const brlCurto = (centavos: number) => {
  const v = centavos / 100;
  if (Math.abs(v) >= 1_000_000) return `R$ ${(v / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (Math.abs(v) >= 10_000) return `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return brl(centavos);
};

/** "1.500", "1500,50", "R$ 1.500,00", "1500.5" → centavos (ou null) */
export function lerValor(txt: string): number | null {
  let s = txt.replace(/[^\d,.-]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/\.\d{3}($|\.)/.test(s)) s = s.replace(/\./g, ""); // 1.500 = mil e quinhentos
  const n = Number(s);
  if (!isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}
