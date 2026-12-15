"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { useDialog } from "@/components/ui/Dialog";
import { CORES, type Categoria, type Lancamento, type Tipo } from "@/lib/contabilidade/types";

/** Criar, renomear, trocar a cor e apagar categorias. */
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
        {lista.filter((c) => c.tipo === tipo).map((c) => (
          <li key={c.id} className="relative flex items-center gap-2">
            <button type="button" onClick={() => setCorAberta(corAberta === c.id ? null : c.id)} className="h-9 w-9 shrink-0 rounded-lg border border-[var(--line)]" style={{ background: c.cor }} aria-label="Trocar cor" />
            <input value={c.nome} maxLength={30} onChange={(e) => muda(c.id, { nome: e.target.value })} className="ct-field !py-2" />
            <button type="button" onClick={() => apagar(c)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5 hover:text-[var(--out)]" aria-label="Apagar"><Trash2 className="h-4 w-4" /></button>
            {corAberta === c.id && (
              <div className="absolute left-0 top-11 z-10 grid grid-cols-6 gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card-2)] p-2 shadow-2xl">
                {CORES.map((cor) => (
                  <button key={cor} type="button" onClick={() => { muda(c.id, { cor }); setCorAberta(null); }}
                    className={`h-7 w-7 rounded-md ${c.cor === cor ? "ring-2 ring-white" : ""}`} style={{ background: cor }} aria-label={cor} />
                ))}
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
