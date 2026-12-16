"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Eye, EyeOff, Pipette, Plus, Trash2, X } from "lucide-react";
import { useDialog } from "@/components/ui/Dialog";
import { CORES, type Categoria, type Lancamento, type Tipo } from "@/lib/contabilidade/types";

// Paleta maior pra escolher (as 12 de sempre + tons extras); "Outra cor" abre o seletor do sistema.
const PALETA = [
  ...CORES,
  "#6d28d9", "#1d4ed8", "#0e7490", "#047857", "#4d7c0f", "#a16207",
  "#c2410c", "#b91c1c", "#be185d", "#7e22ce", "#475569", "#f5f5f4",
  "#c4b5fd", "#93c5fd", "#99f6e4", "#bbf7d0", "#fde68a", "#fecaca",
];

/** Criar, renomear, trocar a cor, mudar a ordem e apagar categorias. */
export default function CategoriasModal({
  categorias, lancamentos, onFechar, onSalvar,
}: {
  categorias: Categoria[];
  lancamentos: Lancamento[];
  onFechar: () => void;
  onSalvar: (c: Categoria[]) => Promise<void>;
}) {
  const dialog = useDialog();
  const [lista, setLista] = useState(categorias.map((c) => ({ ...c })));
  const [salvando, setSalvando] = useState(false);
  const [corAberta, setCorAberta] = useState<string | null>(null);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  // sobe/desce dentro do mesmo lado (recebimentos ou saídas); a ordem vale no formulário e nos filtros
  const mover = (id: string, dir: -1 | 1) => setLista((l) => {
    const c = l.find((x) => x.id === id)!;
    const doTipo = l.filter((x) => x.tipo === c.tipo);
    const alvo = doTipo[doTipo.indexOf(c) + dir];
    if (!alvo) return l;
    const a = l.indexOf(c), b = l.indexOf(alvo);
    const n = [...l];
    [n[a], n[b]] = [n[b], n[a]];
    return n;
  });
  const muda = (id: string, p: Partial<Categoria>) => setLista((l) => l.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const nova = (tipo: Tipo) => {
    const usadas = new Set(lista.map((c) => c.cor));
    setLista((l) => [...l, { id: `c-${Date.now().toString(36)}`, nome: "Nova categoria", tipo, cor: CORES.find((c) => !usadas.has(c)) ?? CORES[0] }]);
  };
  const apagar = async (c: Categoria) => {
    const doTipo = lista.filter((x) => x.tipo === c.tipo);
    if (doTipo.length <= 1) return dialog.alert({ title: "Precisa sobrar uma", message: "Cada lado (recebimentos e saídas) precisa ter pelo menos uma categoria.", tone: "warning" });
    const usados = lancamentos.filter((l) => l.categoria === c.id).length;
    const destino = doTipo.find((x) => x.id !== c.id)!;
    const ok = await dialog.confirm({
      title: `Apagar "${c.nome}"?`,
      message: usados ? `${usados} lançamento(s) dessa categoria vão para "${destino.nome}".` : "Nenhum lançamento usa essa categoria.",
      confirmText: "Apagar",
      tone: "danger",
    });
    if (ok) setLista((l) => l.filter((x) => x.id !== c.id));
  };

  const salvar = async () => {
    setSalvando(true);
    try {
      await onSalvar(lista.map((c) => ({ ...c, nome: c.nome.trim() || "Sem nome" })));
    } catch (e) {
      dialog.error(e);
      setSalvando(false);
    }
  };

  const bloco = (tipo: Tipo, titulo: string) => (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{titulo}</h3>
        <button type="button" onClick={() => nova(tipo)} className="flex items-center gap-1 text-sm text-[var(--accent-2)] hover:underline"><Plus className="h-4 w-4" /> Nova</button>
      </div>
      <ul className="flex flex-col gap-2">
        {lista.filter((c) => c.tipo === tipo).map((c, i, arr) => (
          <li key={c.id} className="relative flex items-center gap-2">
            <div className="flex shrink-0 flex-col">
              <button type="button" disabled={i === 0} onClick={() => mover(c.id, -1)} className="grid h-[18px] w-6 place-items-center rounded text-[var(--muted)] hover:bg-white/5 hover:text-[var(--text)] disabled:opacity-25" aria-label="Subir"><ChevronUp className="h-4 w-4" /></button>
              <button type="button" disabled={i === arr.length - 1} onClick={() => mover(c.id, 1)} className="grid h-[18px] w-6 place-items-center rounded text-[var(--muted)] hover:bg-white/5 hover:text-[var(--text)] disabled:opacity-25" aria-label="Descer"><ChevronDown className="h-4 w-4" /></button>
            </div>
            <button type="button" onClick={() => setCorAberta(corAberta === c.id ? null : c.id)} className="h-9 w-9 shrink-0 rounded-lg border border-[var(--line)]" style={{ background: c.cor }} aria-label="Trocar cor" />
            <input value={c.nome} maxLength={30} onChange={(e) => muda(c.id, { nome: e.target.value })} className={`ct-field !py-2 ${c.fora ? "line-through opacity-50" : ""}`} />
            <button type="button" onClick={() => muda(c.id, { fora: !c.fora })} title={c.fora ? "Fora da soma: clique pra voltar a somar" : "Tirar da soma (os lançamentos continuam)"}
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-white/5 ${c.fora ? "text-[var(--out)]" : "text-[var(--muted)] hover:text-[var(--text)]"}`} aria-label={c.fora ? "Voltar a somar" : "Tirar da soma"}>
              {c.fora ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            <button type="button" onClick={() => apagar(c)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5 hover:text-[var(--out)]" aria-label="Apagar"><Trash2 className="h-4 w-4" /></button>
            {corAberta === c.id && (
              <div className="absolute left-0 top-11 z-10 rounded-xl border border-[var(--line)] bg-[var(--card-2)] p-2 shadow-2xl">
                <div className="grid grid-cols-6 gap-1.5">
                  {PALETA.map((cor) => (
                    <button key={cor} type="button" onClick={() => { muda(c.id, { cor }); setCorAberta(null); }}
                      className={`h-7 w-7 rounded-md ${c.cor === cor ? "ring-2 ring-white" : ""}`} style={{ background: cor }} aria-label={cor} />
                  ))}
                </div>
                <label className="mt-2 flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1.5 text-sm text-[var(--muted)] hover:bg-white/5 hover:text-[var(--text)]">
                  <Pipette className="h-4 w-4" /> Outra cor
                  <input type="color" value={c.cor} onChange={(e) => muda(c.id, { cor: e.target.value })} className="ml-auto h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0" />
                </label>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div className="ct flex max-h-[94svh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[var(--line)] !bg-[var(--card)] sm:rounded-3xl" translate="no">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <h2 className="ct-title text-lg">Categorias</h2>
          <button onClick={onFechar} className="grid h-9 w-9 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5" aria-label="Fechar"><X className="h-5 w-5" /></button>
        </div>
        <div className="flex flex-col gap-6 overflow-y-auto px-5 py-5" data-lenis-prevent>
          {bloco("entrada", "Recebimentos")}
          {bloco("saida", "Saídas")}
        </div>
        <div className="border-t border-[var(--line)] px-5 py-4">
          <button onClick={salvar} disabled={salvando} className="ct-btn w-full py-3">{salvando ? "Salvando..." : "Salvar categorias"}</button>
        </div>
      </div>
    </div>
  );
}
