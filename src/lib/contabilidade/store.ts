import { randomBytes } from "crypto";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { CORES, dadosVazios, ehData, type Categoria, type Dados, type Imposto, type Lancamento, type Relatorio, type Tipo } from "./types";

// Os dados ficam num bucket PRIVADO do Supabase Storage ("contabilidade"), criado pelo próprio código
// (não precisa rodar SQL). Só o servidor lê, com a service role, depois de conferir a senha.
// Cada gravação é um arquivo NOVO (v/<9999999999999 - agora>-<rand>.json): o mais recente vem primeiro
// na listagem e o CDN nunca devolve cópia velha. Os 40 últimos ficam como histórico/backup.
// No PC (fora da Vercel) grava num arquivo temporário, pra teste não mexer nos dados reais.
const BUCKET = "contabilidade";
const GUARDAR = 40;
const LOCAL = path.join(os.tmpdir(), "barr4k-contabilidade", "dados.json");
const naVercel = () => !!process.env.VERCEL;

let bucketOk = false;
async function garanteBucket() {
  if (bucketOk) return;
  const { data } = await supabaseAdmin.storage.getBucket(BUCKET);
  if (!data) {
    const { error } = await supabaseAdmin.storage.createBucket(BUCKET, { public: false });
    if (error && !/exist/i.test(error.message)) throw new Error(`Não consegui criar o bucket: ${error.message}`);
  }
  bucketOk = true;
}

export async function lerDados(): Promise<Dados> {
  if (!naVercel()) {
    const raw = await fs.readFile(LOCAL, "utf8").then(JSON.parse).catch(() => null);
    return raw ? limpar(raw) : dadosVazios();
  }
  await garanteBucket();
  const { data: lista, error } = await supabaseAdmin.storage.from(BUCKET).list("v", { limit: 1, sortBy: { column: "name", order: "asc" } });
  if (error) throw new Error(error.message);
  const ultimo = lista?.find((f) => f.name.endsWith(".json"));
  if (!ultimo) return dadosVazios();
  const { data: blob, error: e2 } = await supabaseAdmin.storage.from(BUCKET).download(`v/${ultimo.name}`);
  if (e2 || !blob) throw new Error(e2?.message ?? "Falha ao ler os dados");
  return limpar(JSON.parse(await blob.text()));
}

export async function gravarDados(d: Dados): Promise<Dados> {
  const limpo = limpar({ ...d, atualizadoEm: new Date().toISOString() });
  const json = JSON.stringify(limpo);
  if (!naVercel()) {
    await fs.mkdir(path.dirname(LOCAL), { recursive: true });
    await fs.writeFile(LOCAL, json, "utf8");
    return limpo;
  }
  await garanteBucket();
  const nome = `v/${String(9999999999999 - Date.now()).padStart(13, "0")}-${randomBytes(3).toString("hex")}.json`;
  const { error } = await supabaseAdmin.storage.from(BUCKET).upload(nome, json, { contentType: "application/json", upsert: false });
  if (error) throw new Error(error.message);
  // limpa versões antigas (não trava a resposta se falhar)
  try {
    const { data: todas } = await supabaseAdmin.storage.from(BUCKET).list("v", { limit: 200, sortBy: { column: "name", order: "asc" } });
    const velhas = (todas ?? []).slice(GUARDAR).map((f) => `v/${f.name}`);
    if (velhas.length) await supabaseAdmin.storage.from(BUCKET).remove(velhas);
  } catch {}
  return limpo;
}

// ---------- Limpeza (nunca confia no que veio do navegador) ----------
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const tipo = (v: unknown): Tipo => (v === "saida" ? "saida" : "entrada");
const cor = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : CORES[0]);
export const idValido = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{1,40}$/.test(v);

export function limparCategorias(raw: unknown): Categoria[] {
  const vistos = new Set<string>();
  const cats = (Array.isArray(raw) ? raw : []).slice(0, 80).flatMap((x): Categoria[] => {
    const o = (x ?? {}) as Record<string, unknown>;
    const nome = str(o.nome, 30);
    if (!idValido(o.id) || !nome || vistos.has(o.id)) return [];
    vistos.add(o.id);
    return [{ id: o.id, nome, tipo: tipo(o.tipo), cor: cor(o.cor), ...(o.fora === true ? { fora: true } : {}) }];
  });
  // sempre sobra pelo menos uma categoria de cada tipo
  for (const t of ["entrada", "saida"] as Tipo[]) {
    if (!cats.some((c) => c.tipo === t)) {
      const padrao = dadosVazios().categorias.find((c) => c.tipo === t && c.id.startsWith("outros"))!;
      cats.push({ ...padrao, id: vistos.has(padrao.id) ? `${padrao.id}-${Date.now() % 100000}` : padrao.id });
    }
  }
  return cats;
}

export function limparLancamento(raw: unknown, cats: Categoria[]): Lancamento | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  const valor = typeof o.valor === "number" && isFinite(o.valor) ? Math.round(o.valor) : 0;
  if (valor <= 0 || valor > 100_000_000_000) return null; // até 1 bilhão
  const data = str(o.data, 10);
  if (!ehData(data)) return null;
  const t = tipo(o.tipo);
  // categoria precisa existir e ser do mesmo tipo; senão cai na primeira do tipo
  const cat = cats.find((c) => c.id === o.categoria && c.tipo === t) ?? cats.find((c) => c.tipo === t)!;
  return {
    id: idValido(o.id) ? o.id : novoId(),
    tipo: t,
    conta: o.conta === "pf" ? "pf" : "pj", // lançamentos antigos (sem conta) ficam na empresa
    valor,
    descricao: str(o.descricao, 80),
    origem: str(o.origem, 60),
    comprovante: caminhoValido(o.comprovante) ? o.comprovante : "",
    categoria: cat.id,
    data,
    obs: str(o.obs, 300),
    criadoEm: str(o.criadoEm, 40) || new Date().toISOString(),
  };
}

export const ehMes = (v: unknown): v is string => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

export function limparImposto(raw: unknown): Imposto | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && isFinite(v) && v > 0 ? Math.min(Math.round(v), 100_000_000_000) : 0);
  const temPartes = ["impostos", "honorarios", "inss"].some((k) => typeof o[k] === "number");
  // registro antigo (só "valor"): tudo vai pra "impostos"
  const impostos = temPartes ? num(o.impostos) : num(o.valor);
  const honorarios = temPartes ? num(o.honorarios) : 0;
  const inss = temPartes ? num(o.inss) : 0;
  const valor = impostos + honorarios + inss;
  if (!ehMes(o.mes) || valor <= 0) return null;
  const pagoEm = str(o.pagoEm, 10);
  return {
    mes: o.mes,
    valor,
    impostos,
    honorarios,
    inss,
    pagoEm: ehData(pagoEm) ? pagoEm : "",
    comprovante: caminhoValido(o.comprovante) ? o.comprovante : "",
    obs: str(o.obs, 300),
    criadoEm: str(o.criadoEm, 40) || new Date().toISOString(),
  };
}

export function limparRelatorio(raw: unknown): Relatorio | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  if (!ehMes(o.mes)) return null;
  const arquivos = (Array.isArray(o.arquivos) ? o.arquivos : [])
    .map((a) => (a ?? {}) as Record<string, unknown>)
    .filter((a) => caminhoValido(a.caminho))
    .slice(0, 20)
    .map((a) => ({ caminho: a.caminho as string, nome: str(a.nome, 120) || "arquivo" }));
  const texto = str(o.texto, 5000);
  if (!arquivos.length && !texto) return null;
  const agora = new Date().toISOString();
  return { mes: o.mes, arquivos, texto, criadoEm: str(o.criadoEm, 40) || agora, atualizadoEm: agora };
}

/** Algum lançamento, imposto ou relatório ainda usa esse arquivo? (pra não apagar comprovante em uso) */
export const comprovanteEmUso = (d: Dados, c: string) =>
  d.lancamentos.some((x) => x.comprovante === c) || d.impostos.some((x) => x.comprovante === c) || d.relatorios.some((r) => r.arquivos.some((a) => a.caminho === c));

export const caminhoValido = (v: unknown): v is string => typeof v === "string" && /^c\/[a-z0-9-]{1,60}\.(jpg|png|webp|pdf|xlsx|xls|csv|docx)$/.test(v);

// ---------- Comprovantes (fotos/PDF), no mesmo bucket privado, em c/<id>.<ext> ----------
const LOCAL_C = path.join(os.tmpdir(), "barr4k-contabilidade");
export const TIPOS_COMPROVANTE: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf",
  // relatório do contador também pode vir em planilha/Word
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx", "application/vnd.ms-excel": "xls", "text/csv": "csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};

export async function salvarComprovante(arquivo: Blob, tipo: string): Promise<string> {
  const ext = TIPOS_COMPROVANTE[tipo];
  if (!ext) throw new Error("Envie imagem (JPG, PNG, WEBP), PDF, planilha (XLSX, CSV) ou Word (DOCX).");
  const nome = `c/${novoId()}.${ext}`;
  const bytes = Buffer.from(await arquivo.arrayBuffer());
  if (!naVercel()) {
    await fs.mkdir(path.join(LOCAL_C, "c"), { recursive: true });
    await fs.writeFile(path.join(LOCAL_C, nome), bytes);
    return nome;
  }
  await garanteBucket();
  const { error } = await supabaseAdmin.storage.from(BUCKET).upload(nome, bytes, { contentType: tipo, upsert: false });
  if (error) throw new Error(error.message);
  return nome;
}

/** Local: devolve os bytes. Vercel: devolve um link temporário (5 min) do Supabase. */
export async function abrirComprovante(nome: string): Promise<{ url: string } | { bytes: Buffer; tipo: string } | null> {
  if (!caminhoValido(nome)) return null;
  if (!naVercel()) {
    const bytes = await fs.readFile(path.join(LOCAL_C, nome)).catch(() => null);
    const ext = nome.split(".").pop()!;
    const tipo = Object.entries(TIPOS_COMPROVANTE).find(([, e]) => e === ext)?.[0] ?? "application/octet-stream";
    return bytes ? { bytes, tipo } : null;
  }
  const { data } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(nome, 300);
  return data?.signedUrl ? { url: data.signedUrl } : null;
}

export async function apagarComprovantes(nomes: string[]) {
  const ok = nomes.filter(caminhoValido);
  if (!ok.length) return;
  try {
    if (!naVercel()) await Promise.all(ok.map((n) => fs.rm(path.join(LOCAL_C, n), { force: true })));
    else await supabaseAdmin.storage.from(BUCKET).remove(ok);
  } catch {}
}

export const novoId = () => `${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;

function limpar(raw: unknown): Dados {
  const o = (raw ?? {}) as Record<string, unknown>;
  const categorias = limparCategorias(Array.isArray(o.categorias) ? o.categorias : dadosVazios().categorias);
  const lancamentos = (Array.isArray(o.lancamentos) ? o.lancamentos : [])
    .slice(0, 50_000)
    .map((l) => limparLancamento(l, categorias))
    .filter((l): l is Lancamento => !!l);
  let impostos: Imposto[];
  if (Array.isArray(o.impostos)) {
    const porMes = new Map<string, Imposto>();
    for (const x of o.impostos.slice(0, 1200)) { const i = limparImposto(x); if (i) porMes.set(i.mes, i); }
    impostos = [...porMes.values()];
  } else {
    // dados antigos tinham "imposto" em cada recebimento: soma por mês e vira o imposto do mês
    const soma = new Map<string, number>();
    for (const x of Array.isArray(o.lancamentos) ? o.lancamentos : []) {
      const r = (x ?? {}) as Record<string, unknown>;
      const v = typeof r.imposto === "number" && isFinite(r.imposto) ? Math.round(r.imposto) : 0;
      if (v > 0 && typeof r.data === "string" && ehData(r.data)) soma.set(r.data.slice(0, 7), (soma.get(r.data.slice(0, 7)) ?? 0) + v);
    }
    impostos = [...soma].map(([mes, valor]) => ({ mes, valor, impostos: valor, honorarios: 0, inss: 0, pagoEm: "", comprovante: "", obs: "", criadoEm: new Date().toISOString() }));
  }
  impostos.sort((a, b) => a.mes.localeCompare(b.mes));
  const relMes = new Map<string, Relatorio>();
  if (Array.isArray(o.relatorios)) for (const x of o.relatorios.slice(0, 1200)) { const r = limparRelatorio(x); if (r) relMes.set(r.mes, { ...r, atualizadoEm: str((x as Record<string, unknown>).atualizadoEm, 40) || r.atualizadoEm }); }
  const relatorios = [...relMes.values()].sort((a, b) => a.mes.localeCompare(b.mes));
  return { categorias, lancamentos, impostos, relatorios, atualizadoEm: str(o.atualizadoEm, 40) };
}
