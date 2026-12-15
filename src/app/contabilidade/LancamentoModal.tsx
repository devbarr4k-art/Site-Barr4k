"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Check, FileText, Paperclip, Plus, X } from "lucide-react";
import { brl, hojeISO, lerValor, type Categoria, type Lancamento, type Tipo } from "@/lib/contabilidade/types";

export type Rascunho = Partial<Lancamento> & { tipo: Tipo };

const centavosParaCampo = (c?: number) => (c ? (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");

/** Reduz a foto (máx. 1600 px, JPEG) antes de enviar: comprovante continua legível e sobe rápido. */
async function reduzirImagem(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) return file;
  const escala = Math.min(1, 1600 / Math.max(img.width, img.height));
  const cv = document.createElement("canvas");
  cv.width = Math.round(img.width * escala);
  cv.height = Math.round(img.height * escala);
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#fff"; // PNG transparente não fica preto
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  return new Promise((ok) => cv.toBlob((b) => ok(b ?? file), "image/jpeg", 0.85));
}

export default function LancamentoModal({
  inicial, categorias, origens, onFechar, onSalvar, onNovaCategoria, onApagarCategoria,
}: {
  inicial: Rascunho;
  categorias: Categoria[];
  origens: string[];
  onFechar: () => void;
  onSalvar: (l: Rascunho, repetir: number) => Promise<void>;
  /** Cria a categoria e já salva (fica pra todos os próximos lançamentos); devolve o id */
  onNovaCategoria: (nome: string, tipo: Tipo) => Promise<string>;
  /** Pergunta e apaga a categoria (os lançamentos dela vão pra outra); true = apagou */
  onApagarCategoria: (c: Categoria) => Promise<boolean>;
}) {
  const editando = !!inicial.id;
  const [tipo, setTipo] = useState<Tipo>(inicial.tipo);
  const [valor, setValor] = useState(centavosParaCampo(inicial.valor));
  const [imposto, setImposto] = useState(centavosParaCampo(inicial.imposto));
  const [origem, setOrigem] = useState(inicial.origem ?? "");
  const [descricao, setDescricao] = useState(inicial.descricao ?? "");
  const [data, setData] = useState(inicial.data ?? hojeISO());
  const [obs, setObs] = useState(inicial.obs ?? "");
  const [comprovante, setComprovante] = useState(inicial.comprovante ?? "");
  const [repetir, setRepetir] = useState(1);
  const cats = categorias.filter((c) => c.tipo === tipo);
  const [categoria, setCategoria] = useState(inicial.categoria && cats.some((c) => c.id === inicial.categoria) ? inicial.categoria : cats[0]?.id ?? "");
  const [enviando, setEnviando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [novaCat, setNovaCat] = useState<string | null>(null); // null = fechado
  const [criandoCat, setCriandoCat] = useState(false);
  const [editandoCats, setEditandoCats] = useState(false); // mostra o × pra apagar

  const apagarCategoria = async (c: Categoria) => {
    if (await onApagarCategoria(c)) {
      if (categoria === c.id) setCategoria(cats.find((x) => x.id !== c.id)?.id ?? "");
    }
  };
  const valorRef = useRef<HTMLInputElement>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => valorRef.current?.focus(), 80);
    // Esc fecha o formulário, menos quando está digitando categoria nova ou com um popup de confirmação aberto
    const esc = (e: KeyboardEvent) =>
      e.key === "Escape" && !(e.target as HTMLElement)?.closest?.("[data-nova-cat]") && !document.querySelector('[class*="z-[300]"]') && onFechar();
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { clearTimeout(t); window.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [onFechar]);

  const trocarTipo = (t: Tipo) => {
    setTipo(t);
    setCategoria(categorias.find((c) => c.tipo === t)?.id ?? "");
  };

  const criarCategoria = async () => {
    const nome = (novaCat ?? "").replace(/\s+/g, " ").trim().slice(0, 30);
    if (!nome) return setNovaCat(null);
    // já existe com esse nome? só seleciona
    const igual = cats.find((c) => c.nome.toLowerCase() === nome.toLowerCase());
    if (igual) { setCategoria(igual.id); setNovaCat(null); return; }
    setCriandoCat(true);
    setErro("");
    try {
      setCategoria(await onNovaCategoria(nome, tipo));
      setNovaCat(null);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setCriandoCat(false);
    }
  };

  const v = lerValor(valor);
  const imp = tipo === "entrada" ? lerValor(imposto) ?? 0 : 0;

  const enviarArquivo = async (file: File) => {
    setErro("");
    setEnviando(true);
    try {
      const fd = new FormData();
      fd.append("arquivo", await reduzirImagem(file));
      const res = await fetch("/api/contabilidade/comprovante", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Não consegui enviar o comprovante.");
      setComprovante(json.caminho);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!v) return setErro("Coloque o valor.");
    if (imp > v) return setErro("O imposto não pode ser maior que o valor.");
    setSalvando(true);
    setErro("");
    try {
      await onSalvar({ ...inicial, tipo, valor: v, imposto: imp, origem, descricao, data, obs, comprovante, categoria }, repetir);
    } catch (err) {
      setErro((err as Error).message);
      setSalvando(false);
    }
  };

  const entrada = tipo === "entrada";
  const cor = entrada ? "var(--in)" : "var(--out)";

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <form onSubmit={salvar} className="ct flex max-h-[94svh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[var(--line)] !bg-[var(--card)] sm:rounded-3xl" translate="no">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <h2 className="ct-title text-lg">{editando ? "Editar" : entrada ? "Adicionar recebimento" : "Adicionar saída"}</h2>
          <button type="button" onClick={onFechar} className="grid h-9 w-9 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5" aria-label="Fechar"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto px-5 py-5" data-lenis-prevent>
          {/* Recebimento × Saída */}
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg)] p-1">
            {([["entrada", "Recebimento", ArrowDownLeft], ["saida", "Saída", ArrowUpRight]] as const).map(([t, nome, Icone]) => (
              <button key={t} type="button" onClick={() => trocarTipo(t)}
                className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition-colors ${tipo === t ? (t === "entrada" ? "bg-[var(--in)]/15 text-[var(--in)]" : "bg-[var(--out)]/15 text-[var(--out)]") : "text-[var(--muted)]"}`}>
                <Icone className="h-4 w-4" /> {nome}
              </button>
            ))}
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Valor</span>
            <div className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-4 focus-within:border-[var(--accent)]">
              <span className="text-lg font-bold text-[var(--muted)]">R$</span>
              <input ref={valorRef} inputMode="decimal" value={valor} placeholder="0,00"
                onChange={(e) => setValor(e.target.value.replace(/[^\d.,]/g, ""))}
                onBlur={() => v && setValor(centavosParaCampo(v))}
                className="w-full bg-transparent py-3 text-3xl font-black outline-none" style={{ color: cor }} />
            </div>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{entrada ? "Empresa / origem" : "Pra quem / onde"}</span>
            <input list="ct-origens" value={origem} onChange={(e) => setOrigem(e.target.value)} maxLength={60}
              placeholder={entrada ? "Ex.: CSGOBig, Ryvon, Twitch..." : "Ex.: editor, aluguel, iFood..."} className="ct-field" />
            <datalist id="ct-origens">{origens.map((o) => <option key={o} value={o} />)}</datalist>
          </label>

          {entrada && (
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Imposto pago <span className="normal-case tracking-normal">(opcional)</span></span>
              <div className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 focus-within:border-[var(--accent)]">
                <span className="font-bold text-[var(--muted)]">R$</span>
                <input inputMode="decimal" value={imposto} placeholder="0,00"
                  onChange={(e) => setImposto(e.target.value.replace(/[^\d.,]/g, ""))}
                  onBlur={() => imp && setImposto(centavosParaCampo(imp))}
                  className="w-full bg-transparent py-2.5 outline-none" />
              </div>
              {v && imp > 0 && imp <= v ? (
                <span className="mt-1.5 block text-xs text-[var(--muted)]">
                  {((imp / v) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% de imposto · líquido <b className="text-[var(--in)]">{brl(v - imp)}</b>
                </span>
              ) : null}
            </label>
          )}

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Categoria</span>
              <button type="button" onClick={() => { setEditandoCats((x) => !x); setNovaCat(null); }}
                className={`text-xs font-semibold ${editandoCats ? "text-[var(--accent-2)]" : "text-[var(--muted)] hover:text-[var(--text)]"}`}>
                {editandoCats ? "Pronto" : "Editar"}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {editandoCats && cats.map((c) => (
                <span key={c.id} className="flex items-center gap-2 rounded-full border border-[var(--line)] py-1 pl-3 pr-1 text-sm">
                  <span className="h-2 w-2 rounded-full" style={{ background: c.cor }} /> {c.nome}
                  <button type="button" onClick={() => apagarCategoria(c)} aria-label={`Apagar ${c.nome}`}
                    className="grid h-6 w-6 place-items-center rounded-full bg-[var(--out)]/15 text-[var(--out)] transition-colors hover:bg-[var(--out)] hover:text-white">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
              {!editandoCats && cats.map((c) => (
                <button key={c.id} type="button" onClick={() => setCategoria(c.id)}
                  className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors ${categoria === c.id ? "border-transparent text-white" : "border-[var(--line)] text-[var(--muted)] hover:text-[var(--text)]"}`}
                  style={categoria === c.id ? { background: `${c.cor}33`, boxShadow: `inset 0 0 0 1px ${c.cor}` } : undefined}>
                  <span className="h-2 w-2 rounded-full" style={{ background: c.cor }} /> {c.nome}
                </button>
              ))}
              {editandoCats ? null : novaCat === null ? (
                <button type="button" onClick={() => setNovaCat("")}
                  className="flex items-center gap-1.5 rounded-full border border-dashed border-[var(--line)] px-3 py-1.5 text-sm text-[var(--accent-2)] transition-colors hover:border-[var(--accent)]">
                  <Plus className="h-3.5 w-3.5" /> Nova categoria
                </button>
              ) : (
                <div data-nova-cat className="flex items-center gap-1 rounded-full border border-[var(--accent)] bg-[var(--bg)] py-0.5 pl-3 pr-1">
                  <input autoFocus value={novaCat} maxLength={30} placeholder="Nome da categoria"
                    onChange={(e) => setNovaCat(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") { e.preventDefault(); criarCategoria(); }
                      if (e.key === "Escape") { e.stopPropagation(); setNovaCat(null); }
                    }}
                    className="w-36 bg-transparent py-1 text-sm outline-none" />
                  <button type="button" onClick={criarCategoria} disabled={criandoCat} aria-label="Criar categoria"
                    className="grid h-7 w-7 place-items-center rounded-full bg-[var(--accent)] text-white disabled:opacity-50"><Check className="h-3.5 w-3.5" /></button>
                  <button type="button" onClick={() => setNovaCat(null)} aria-label="Cancelar"
                    className="grid h-7 w-7 place-items-center rounded-full text-[var(--muted)] hover:bg-white/5"><X className="h-3.5 w-3.5" /></button>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Data</span>
              <input type="date" value={data} onChange={(e) => setData(e.target.value)} required className="ct-field" />
            </label>
            {!editando ? (
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Repetir</span>
                <select value={repetir} onChange={(e) => setRepetir(Number(e.target.value))} className="ct-field">
                  <option value={1}>Só esse mês</option>
                  {[2, 3, 4, 5, 6, 12].map((n) => <option key={n} value={n}>{n} meses seguidos</option>)}
                </select>
              </label>
            ) : <div />}
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Descrição <span className="normal-case tracking-normal">(opcional)</span></span>
            <input value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={80} placeholder={entrada ? "Ex.: parceria de dezembro" : "Ex.: edição dos vídeos"} className="ct-field" />
          </label>

          {/* Comprovante */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Comprovante <span className="normal-case tracking-normal">(foto ou PDF)</span></span>
            <input ref={arquivoRef} type="file" accept="image/*,application/pdf" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) enviarArquivo(f); e.target.value = ""; }} />
            {comprovante ? (
              <div className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-2">
                {comprovante.endsWith(".pdf") ? (
                  <span className="grid h-16 w-16 place-items-center rounded-lg bg-[var(--card-2)] text-[var(--muted)]"><FileText className="h-6 w-6" /></span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/contabilidade/comprovante?c=${encodeURIComponent(comprovante)}`} alt="Comprovante" className="h-16 w-16 rounded-lg object-cover" />
                )}
                <a href={`/api/contabilidade/comprovante?c=${encodeURIComponent(comprovante)}`} target="_blank" rel="noreferrer" className="flex-1 text-sm text-[var(--accent-2)] hover:underline">Ver comprovante</a>
                <button type="button" onClick={() => arquivoRef.current?.click()} className="text-sm text-[var(--muted)] hover:text-[var(--text)]">Trocar</button>
                <button type="button" onClick={() => setComprovante("")} className="grid h-8 w-8 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5 hover:text-[var(--out)]" aria-label="Tirar comprovante"><X className="h-4 w-4" /></button>
              </div>
            ) : (
              <button type="button" disabled={enviando} onClick={() => arquivoRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--line)] py-4 text-sm text-[var(--muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text)] disabled:opacity-60">
                <Paperclip className="h-4 w-4" /> {enviando ? "Enviando..." : "Anexar imagem"}
              </button>
            )}
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Observação <span className="normal-case tracking-normal">(opcional)</span></span>
            <textarea value={obs} onChange={(e) => setObs(e.target.value)} maxLength={300} rows={2} className="ct-field resize-none" />
          </label>
        </div>

        <div className="flex flex-col gap-2 border-t border-[var(--line)] px-5 py-4">
          {erro && <p className="text-sm text-[var(--out)]">{erro}</p>}
          <button disabled={salvando || enviando || !v} className="ct-btn w-full py-3.5">
            {salvando ? "Salvando..." : editando ? "Salvar alterações" : repetir > 1 ? `Adicionar nos próximos ${repetir} meses` : entrada ? "Adicionar recebimento" : "Adicionar saída"}
          </button>
        </div>
      </form>
    </div>
  );
}
