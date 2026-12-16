"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import {
  ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Download, LogOut, Minus, Paperclip,
  Building2, ClipboardList, EyeOff, Pencil, Plus, Receipt, Search, Tags, Trash2, UserRound, Wallet, type LucideIcon,
} from "lucide-react";
import { useDialog } from "@/components/ui/Dialog";
import Pagination, { usePagination } from "@/components/ui/Pagination";
import { brl, CONTAS, CORES, hojeISO, type Conta, type Categoria, type Dados, type Imposto, type Relatorio, type Lancamento, type Tipo } from "@/lib/contabilidade/types";
import { linkComprovante } from "./comprovante";
import { Barras, pct, Pizza, type Barra, type Fatia } from "./Graficos";
import CategoriaDetalhe from "./CategoriaDetalhe";
import TotaisCategorias from "./TotaisCategorias";
import RelatorioModal from "./RelatorioModal";
import LancamentoModal, { type Rascunho } from "./LancamentoModal";
import CategoriasModal from "./CategoriasModal";
import Calendario from "./Calendario";
import ImpostoModal, { nomeMes } from "./ImpostoModal";
import { dentro, desloca, ehTudo, FAIXA_TUDO, faixaAno, faixaMes, MESES, MESES_CURTO, mesInteiro, modoDe, nomeFaixa, type Faixa, type Modo } from "./periodo";

const chaveMes = (ano: number, mes: number) => `${ano}-${String(mes + 1).padStart(2, "0")}`;
const dataBR = (iso: string) => iso.split("-").reverse().join("/");

type Totais = { entradas: number; saidas: number; imposto: number; saldo: number };

/** Imposto é por mês: entra no período quando o mês inteiro está dentro dele */
const mesDentro = (mes: string, f: Faixa) => { const m = faixaMes(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1); return m.de >= f.de && m.ate <= f.ate; };
const comImposto = (t: Totais, imps: Imposto[]): Totais => {
  const imposto = imps.reduce((a, i) => a + i.valor, 0);
  return { ...t, imposto, saldo: t.entradas - imposto - t.saidas };
};
type Item = { kind: "l"; l: Lancamento; data: string } | { kind: "i"; i: Imposto; data: string };

function totais(ls: Lancamento[]): Totais {
  let entradas = 0, saidas = 0;
  for (const l of ls) {
    if (l.tipo === "entrada") entradas += l.valor;
    else saidas += l.valor;
  }
  return { entradas, saidas, imposto: 0, saldo: entradas - saidas };
}

/** Junta por chave, do maior pro menor (mostra todas; nada de "Outros" inventado) */
function fatiar(ls: Lancamento[], chave: (l: Lancamento) => { id: string; nome: string; cor?: string }): Fatia[] {
  const m = new Map<string, Fatia>();
  for (const l of ls) {
    const k = chave(l);
    const f = m.get(k.id) ?? { id: k.id, nome: k.nome, cor: k.cor ?? "", valor: 0 };
    f.valor += l.valor;
    m.set(k.id, f);
  }
  return [...m.values()].sort((a, b) => b.valor - a.valor).map((f, i) => ({ ...f, cor: f.cor || CORES[i % CORES.length] }));
}

const variacao = (agora: number, antes: number) => (antes > 0 ? ((agora - antes) / antes) * 100 : null);

export default function Painel({ inicial }: { inicial: Dados }) {
  const dialog = useDialog();
  const { data: session } = useSession();
  const [dados, setDados] = useState(inicial);
  const hoje = hojeISO();
  // período mostrado: mês, ano ou qualquer intervalo de dias escolhido no calendário
  const [faixa, setFaixa] = useState<Faixa>(() => faixaMes(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)) - 1));
  const [modal, setModal] = useState<Rascunho | null>(null);
  const [catAberta, setCatAberta] = useState<string | null>(null); // categoria clicada (total de sempre)
  const [relatorioMes, setRelatorioMes] = useState<string | null>(null); // janela "Relatório do mês" aberta nesse mês
  const [impostoMes, setImpostoMes] = useState<string | null>(null); // janela "Imposto do mês" aberta nesse mês
  const [categoriasAberto, setCategoriasAberto] = useState(false);
  const [pizzaEntrada, setPizzaEntrada] = useState<"categoria" | "conta">("categoria");
  // Conta olhada: tudo, só a empresa (Barr4k Produções) ou só a pessoa física
  const [contaFiltro, setContaFiltro] = useState<"todas" | Conta>("todas");
  const lancsTodos = useMemo(() => (contaFiltro === "todas" ? dados.lancamentos : dados.lancamentos.filter((l) => l.conta === contaFiltro)), [dados.lancamentos, contaFiltro]);
  // categorias desligadas no olhinho não entram em nenhuma soma (os lançamentos continuam na lista, riscados)
  const foraIds = useMemo(() => new Set(dados.categorias.filter((c) => c.fora).map((c) => c.id)), [dados.categorias]);
  const lancs = useMemo(() => lancsTodos.filter((l) => !foraIds.has(l.categoria)), [lancsTodos, foraIds]);
  // imposto é das notas da empresa: some quando olha só a pessoa física
  const imps = useMemo(() => (contaFiltro === "pf" ? [] : dados.impostos), [dados.impostos, contaFiltro]);
  const [filtro, setFiltro] = useState<"todos" | Tipo>("todos");
  const [busca, setBusca] = useState("");

  const catPorId = useMemo(() => new Map(dados.categorias.map((c) => [c.id, c])), [dados.categorias]);
  const cat = useCallback((id: string): Categoria => catPorId.get(id) ?? { id, nome: "—", tipo: "entrada", cor: "#64748b" }, [catPorId]);

  // ---------- Período ----------
  const modo: Modo = modoDe(faixa);
  const ano = modo === "tudo" ? Number(hoje.slice(0, 4)) : Number(faixa.de.slice(0, 4)); // ano da tabela "Valores mensais"
  const mesAtivo = mesInteiro(faixa);
  // Período de comparação: por padrão o anterior (mesmo tamanho); ele escolhe outro nas setas ou no calendário do "vs."
  const [comp, setComp] = useState<Faixa | null>(null);
  const cmp = comp ?? desloca(faixa, -1);
  const nomeComp = nomeFaixa(cmp);
  const nomeCompCurto = modo === "tudo" ? "" : nomeFaixa(cmp, true);
  const andarComp = (n: number) => setComp(desloca(cmp, n));
  const trocarModo = (m: "mes" | "ano" | "tudo") => {
    setComp(null);
    if (m === "tudo") return setFaixa(FAIXA_TUDO);
    const d = ehTudo(faixa) || faixa.ate < hoje || faixa.de > hoje ? (ehTudo(faixa) ? hoje : faixa.de) : hoje; // fica no mês/ano onde ele estava
    setFaixa(m === "mes" ? faixaMes(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1) : faixaAno(Number(d.slice(0, 4))));
  };
  const doPeriodoTodos = useMemo(
    () => lancsTodos.filter((l) => dentro(l.data, faixa)).sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm)),
    [lancsTodos, faixa],
  );
  const doPeriodo = useMemo(() => doPeriodoTodos.filter((l) => !foraIds.has(l.categoria)), [doPeriodoTodos, foraIds]);
  const impostosPeriodo = useMemo(() => imps.filter((i) => mesDentro(i.mes, faixa)), [imps, faixa]);
  const t = comImposto(totais(doPeriodo), impostosPeriodo);
  const tAntes = comImposto(totais(lancs.filter((l) => dentro(l.data, cmp))), imps.filter((i) => mesDentro(i.mes, cmp)));
  // mês que o botão de imposto abre: o mês olhado, ou o mês de hoje
  const mesDoBotao = mesAtivo ? chaveMes(mesAtivo.ano, mesAtivo.mes) : hoje.slice(0, 7);
  const impostoDoMes = mesAtivo ? dados.impostos.find((i) => i.mes === mesDoBotao) : undefined;
  const nomePeriodo = nomeFaixa(faixa);
  const emPeriodo = modo === "tudo" ? "ainda" : `em ${nomePeriodo}`;
  const andar = (n: number) => setFaixa(desloca(faixa, n));

  // ---------- Gráficos ----------
  const entradas = doPeriodo.filter((l) => l.tipo === "entrada");
  const saidas = doPeriodo.filter((l) => l.tipo === "saida");
  const porPizza = contaFiltro !== "todas" && pizzaEntrada === "conta" ? "categoria" : pizzaEntrada;
  const fatiasEntrada = porPizza === "conta"
      ? fatiar(entradas, (l) => ({ id: l.conta, nome: CONTAS[l.conta].curto, cor: l.conta === "pj" ? "#8b3dff" : "#22d3ee" }))
      : fatiar(entradas, (l) => { const c = cat(l.categoria); return { id: c.id, nome: c.nome, cor: c.cor }; });
  // entradas × saídas (o imposto aparece à parte, também é dinheiro que saiu)
  // imposto é saída: entra junto com as saídas; no meio aparece o que sobrou (entradas − saídas)
  const fatiasBalanco: Fatia[] = [
    { id: "entradas", nome: "Entradas", cor: "#34d399", valor: t.entradas },
    { id: "saidas", nome: "Saídas (com imposto)", cor: "#f87171", valor: t.saidas + t.imposto },
  ].filter((f) => f.valor > 0);
  const fatiasSaida = [
    ...fatiar(saidas, (l) => { const c = cat(l.categoria); return { id: c.id, nome: c.nome, cor: c.cor }; }),
    ...(t.imposto > 0 ? [{ id: "__imposto", nome: "Imposto", cor: "#e879f9", valor: t.imposto }] : []),
  ].sort((a, b) => b.valor - a.valor);

  // Valores mensais do ano escolhido (tabela + barras)
  const mensal: Barra[] = useMemo(
    () => MESES_CURTO.map((rotulo, i) => {
      const k = chaveMes(ano, i);
      const tt = totais(lancs.filter((l) => l.data.startsWith(k)));
      return { chave: k, rotulo, entradas: tt.entradas, saidas: tt.saidas, imposto: imps.find((x) => x.mes === k)?.valor ?? 0 };
    }),
    [lancs, imps, ano],
  );
  const totalAno = mensal.reduce((a, m) => ({ entradas: a.entradas + m.entradas, saidas: a.saidas + m.saidas, imposto: a.imposto + m.imposto }), { entradas: 0, saidas: 0, imposto: 0 });

  // ---------- Lista ----------
  // lançamentos + impostos do período, do mais novo pro mais antigo
  const itens: Item[] = useMemo(() => [
    ...doPeriodoTodos.map((l): Item => ({ kind: "l", l, data: l.data })),
    ...impostosPeriodo.map((i): Item => ({ kind: "i", i, data: i.pagoEm || faixaMes(Number(i.mes.slice(0, 4)), Number(i.mes.slice(5, 7)) - 1).ate })),
  ].sort((a, b) => b.data.localeCompare(a.data)), [doPeriodoTodos, impostosPeriodo]);
  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return itens.filter((it) => {
      if (it.kind === "i") {
        return filtro !== "entrada" && (!q || ["imposto", nomeMes(it.i.mes), it.i.obs, brl(it.i.valor)].some((s) => s.toLowerCase().includes(q)));
      }
      const l = it.l;
      return (filtro === "todos" || l.tipo === filtro) &&
        (!q || [l.descricao, l.origem, l.obs, cat(l.categoria).nome, brl(l.valor)].some((s) => s.toLowerCase().includes(q)));
    });
  }, [itens, filtro, busca, cat]);
  const pag = usePagination(lista, 10);


  // ---------- Servidor ----------
  const enviar = async (body: object) => {
    const res = await fetch("/api/contabilidade", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || `Erro ${res.status}`);
    setDados(json as Dados);
  };

  const salvar = async (l: Rascunho, repetir: number) => {
    await enviar({ acao: "salvar", lancamento: l, repetir });
    setModal(null);
    // pula pro mês do lançamento, pra ele ver o que acabou de pôr
    if (l.data && !dentro(l.data, faixa)) {
      const [y, m] = [Number(l.data.slice(0, 4)), Number(l.data.slice(5, 7)) - 1];
      setFaixa(modo === "ano" ? faixaAno(y) : faixaMes(y, m)); // (no "Tudo" sempre está dentro)
    }
  };

  // Categoria criada no formulário: já grava na lista (aparece nos próximos lançamentos e na aba Categorias)
  const novaCategoria = async (nome: string, tipo: Tipo) => {
    const usadas = new Set(dados.categorias.filter((c) => c.tipo === tipo).map((c) => c.cor));
    const cor = CORES.find((c) => !usadas.has(c)) ?? CORES[dados.categorias.length % CORES.length];
    const id = `c-${Date.now().toString(36)}`;
    await enviar({ acao: "categorias", categorias: [...dados.categorias, { id, nome, tipo, cor }] });
    return id;
  };

  // Olhinho: tira/volta a categoria das somas (não mexe nos lançamentos)
  const alternarFora = async (id: string) => {
    const categorias = dados.categorias.map((c) => (c.id === id ? { ...c, fora: !c.fora } : c));
    setDados((d) => ({ ...d, categorias })); // muda na hora; o servidor confirma
    try { await enviar({ acao: "categorias", categorias }); } catch (e) { dialog.error(e); }
  };

  // Apagar categoria pelo formulário (mesma regra da janela Categorias); true = apagou
  const apagarCategoria = async (c: Categoria) => {
    const doTipo = dados.categorias.filter((x) => x.tipo === c.tipo);
    if (doTipo.length <= 1) {
      await dialog.alert({ title: "Precisa sobrar uma", message: "Cada lado (recebimentos e saídas) precisa ter pelo menos uma categoria.", tone: "warning" });
      return false;
    }
    const destino = doTipo.find((x) => x.id !== c.id)!;
    const usados = dados.lancamentos.filter((l) => l.categoria === c.id).length;
    const ok = await dialog.confirm({
      title: `Apagar "${c.nome}"?`,
      message: usados ? `${usados} lançamento(s) dessa categoria vão para "${destino.nome}". Os valores continuam iguais.` : "Nenhum lançamento usa essa categoria.",
      confirmText: "Apagar",
      tone: "danger",
    });
    if (!ok) return false;
    try {
      await enviar({ acao: "categorias", categorias: dados.categorias.filter((x) => x.id !== c.id) });
      return true;
    } catch (e) {
      dialog.error(e);
      return false;
    }
  };

  // ---------- Relatório do mês ----------
  const relatorios = useMemo(() => [...(dados.relatorios ?? [])].sort((a, b) => b.mes.localeCompare(a.mes)), [dados.relatorios]);
  const pagRel = usePagination(relatorios, 6);
  const resumoDe = (mes: string) => {
    const tt = totais(dados.lancamentos.filter((l) => l.data.startsWith(mes) && !foraIds.has(l.categoria)));
    return { entradas: tt.entradas, saidas: tt.saidas, imposto: dados.impostos.find((x) => x.mes === mes)?.valor ?? 0 };
  };
  const salvarRelatorio = async (r: Relatorio) => {
    await enviar({ acao: "relatorio", relatorio: r });
    setRelatorioMes(null);
  };
  const excluirRelatorio = async (mes: string) => {
    const r = relatorios.find((x) => x.mes === mes);
    if (!r) return false;
    const ok = await dialog.confirm({
      title: `Excluir o relatório de ${nomeMes(mes)}?`,
      message: r.arquivos.length ? `${r.arquivos.length} arquivo(s) anexado(s) também serão apagados.` : "As anotações desse mês serão apagadas.",
      confirmText: "Excluir",
      tone: "danger",
    });
    if (!ok) return false;
    try {
      await enviar({ acao: "excluirRelatorio", mes });
      return true;
    } catch (e) {
      dialog.error(e);
      return false;
    }
  };

  const salvarImposto = async (i: Imposto) => {
    await enviar({ acao: "imposto", imposto: i });
    setImpostoMes(null);
  };
  const excluirImposto = async (mes: string) => {
    const i = dados.impostos.find((x) => x.mes === mes);
    if (!i) return false;
    const ok = await dialog.confirm({
      title: `Excluir o imposto de ${nomeMes(mes)}?`,
      message: `${brl(i.valor)}.${i.comprovante ? " O comprovante também será apagado." : ""}`,
      confirmText: "Excluir",
      tone: "danger",
    });
    if (!ok) return false;
    try { await enviar({ acao: "excluirImposto", mes }); return true; } catch (e) { dialog.error(e); return false; }
  };

  const excluir = async (l: Lancamento) => {
    const ok = await dialog.confirm({
      title: "Excluir lançamento?",
      message: `${l.tipo === "entrada" ? "Recebimento" : "Saída"} de ${brl(l.valor)}${l.origem ? ` (${l.origem})` : ""} em ${dataBR(l.data)}.${l.comprovante ? " O comprovante também será apagado." : ""}`,
      confirmText: "Excluir",
      tone: "danger",
    });
    if (!ok) return;
    try { await enviar({ acao: "excluir", id: l.id }); } catch (e) { dialog.error(e); }
  };

  const exportar = () => {
    const linhas = [
      ["Data", "Tipo", "Quem recebeu/pagou", "Categoria", "Descrição", "Valor", "Observação"],
      ...itens.map((it) => it.kind === "l"
        ? [dataBR(it.l.data), it.l.tipo === "entrada" ? "Recebimento" : "Saída", CONTAS[it.l.conta].nome, cat(it.l.categoria).nome, [it.l.origem, it.l.descricao].filter(Boolean).join(" · "),
           ((it.l.tipo === "entrada" ? it.l.valor : -it.l.valor) / 100).toFixed(2).replace(".", ","), it.l.obs]
        : [it.i.pagoEm ? dataBR(it.i.pagoEm) : nomeMes(it.i.mes), "Imposto", CONTAS.pj.nome, "Imposto", `Imposto de ${nomeMes(it.i.mes)}`,
           (-it.i.valor / 100).toFixed(2).replace(".", ","), it.i.obs]),
    ];
    const csv = "﻿" + linhas.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = modo === "tudo" ? "contabilidade-tudo.csv" : `contabilidade-${faixa.de}_a_${faixa.ate}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const novo = (tipo: Tipo) => {
    // se hoje está no período, a data é hoje; olhando outro período, sugere o 1º dia dele
    const data = dentro(hoje, faixa) ? hoje : faixa.de;
    setModal({ tipo, data });
  };

  const nome = (session?.user?.name as string | undefined) ?? "";

  return (
    <div className="ct -mt-20 min-h-svh overflow-x-clip pb-28 sm:pb-16" translate="no">
      <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 pt-6 sm:px-6 sm:pt-10">
        {/* Topo */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--accent)] sm:h-11 sm:w-11 text-white shadow-[0_0_30px_rgba(139,61,255,.45)]"><Wallet className="h-5 w-5" /></div>
            <div>
              <h1 className="ct-title text-xl sm:text-3xl">Contabilidade</h1>
              <p className="hidden text-sm text-[var(--muted)] sm:block">{nome ? `Olá, ${nome}` : "Seu controle financeiro"} · só você vê essa página</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button onClick={() => setCategoriasAberto(true)} className="ct-ghost text-sm max-sm:!px-2.5"><Tags className="h-4 w-4" /> <span className="hidden sm:inline">Categorias</span></button>
            <button onClick={exportar} disabled={!itens.length} className="ct-ghost text-sm disabled:opacity-40 max-sm:!px-2.5"><Download className="h-4 w-4" /> <span className="hidden sm:inline">Planilha</span></button>
            <Link href="/" className="ct-ghost hidden text-sm sm:inline-flex">Site</Link>
            <button onClick={() => signOut({ callbackUrl: "/" })} className="ct-ghost text-sm max-sm:!px-2.5" aria-label="Sair"><LogOut className="h-4 w-4" /></button>
          </div>
        </header>

        {/* Conta: tudo / Barr4k Produções LTDA / Pessoa Física */}
        <div className="-mb-1 flex gap-1 overflow-x-auto rounded-xl border border-[var(--line)] bg-[var(--card)] p-1 text-sm sm:self-start" data-lenis-prevent>
          {([["todas", "Tudo", Wallet], ["pj", CONTAS.pj.curto, Building2], ["pf", CONTAS.pf.curto, UserRound]] as const).map(([k, n, Icone]) => (
            <button key={k} onClick={() => setContaFiltro(k)}
              className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 font-semibold sm:px-3 transition-colors sm:flex-none ${contaFiltro === k ? "bg-[var(--accent)] text-white" : "text-[var(--muted)] hover:text-[var(--text)]"}`}>
              <Icone className="hidden h-4 w-4 sm:block" />
              <span className="sm:hidden">{k === "pj" ? "Barr4k LTDA" : n}</span><span className="hidden sm:inline">{n}</span>
            </button>
          ))}
        </div>

        {/* Período + botões de adicionar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div className="grid grid-cols-3 rounded-xl border border-[var(--line)] bg-[var(--card)] p-1 text-sm">
              {(["mes", "ano", "tudo"] as const).map((m) => (
                <button key={m} onClick={() => trocarModo(m)} className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${modo === m ? "bg-[var(--accent)] text-white" : "text-[var(--muted)]"}`}>{m === "mes" ? "Mês" : m === "ano" ? "Ano" : "Tudo"}</button>
              ))}
            </div>
            <div className="flex flex-1 items-center justify-between gap-1 rounded-xl border border-[var(--line)] bg-[var(--card)] p-1 sm:flex-none">
              <button onClick={() => andar(-1)} disabled={modo === "tudo"} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white/5 disabled:invisible" aria-label="Anterior"><ChevronLeft className="h-4 w-4" /></button>
              <span className={`min-w-36 text-center font-bold ${modo === "tudo" ? "" : "capitalize"}`}>{nomePeriodo}</span>
              <button onClick={() => andar(1)} disabled={modo === "tudo"} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white/5 disabled:invisible" aria-label="Próximo"><ChevronRight className="h-4 w-4" /></button>
              <Calendario valor={modo === "tudo" ? faixaAno(Number(hoje.slice(0, 4))) : faixa} hoje={hoje} titulo="Escolher os dias" onAplicar={(f) => { setFaixa(f); setComp(null); }} />
            </div>
            {/* Comparar com (escolhe o mês/ano que quiser) */}
            <div className={`w-full items-center gap-2 sm:w-auto ${modo === "tudo" ? "hidden" : "flex"}`}>
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">vs.</span>
              <div className={`flex flex-1 items-center justify-between gap-1 rounded-xl border border-dashed bg-[var(--card)] p-1 sm:flex-none ${comp ? "border-[var(--accent)]" : "border-[var(--line)]"}`}>
                <button onClick={() => andarComp(-1)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white/5" aria-label="Comparar com período anterior"><ChevronLeft className="h-4 w-4" /></button>
                <span className="min-w-36 text-center font-bold capitalize text-[var(--muted)]" title="Período usado na comparação dos números">{nomeComp}</span>
                <button onClick={() => andarComp(1)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white/5" aria-label="Comparar com período seguinte"><ChevronRight className="h-4 w-4" /></button>
                <Calendario valor={cmp} hoje={hoje} titulo="Comparar com os dias" onAplicar={setComp} />
              </div>
              {comp && (
                <button onClick={() => setComp(null)} className="text-xs font-semibold text-[var(--accent-2)] hover:underline" title="Voltar a comparar com o período anterior">
                  {modo === "mes" ? "Mês anterior" : modo === "ano" ? "Ano anterior" : "Dias anteriores"}
                </button>
              )}
            </div>
          </div>
          <div className="hidden shrink-0 gap-2 self-start whitespace-nowrap sm:flex">
            <button onClick={() => novo("entrada")} className="ct-btn !bg-[var(--in)] !text-[#052e1f]"><Plus className="h-4 w-4" /> Adicionar recebimento</button>
            <button onClick={() => novo("saida")} className="ct-ghost"><Minus className="h-4 w-4 text-[var(--out)]" /> Saída</button>
            <button onClick={() => setImpostoMes(mesDoBotao)} className="ct-ghost"><Receipt className="h-4 w-4 text-[#e879f9]" /> Imposto</button>
            <button onClick={() => setRelatorioMes(mesDoBotao)} className="ct-ghost"><ClipboardList className="h-4 w-4 text-[#22d3ee]" /> Relatório</button>
          </div>
        </div>

        {/* Números do período */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi comp={nomeCompCurto} titulo="Recebido" valor={t.entradas} antes={tAntes.entradas} cor="var(--in)" Icone={ArrowDownLeft} />
          <Kpi comp={nomeCompCurto} titulo="Imposto pago" valor={t.imposto} antes={tAntes.imposto} cor="#e879f9" Icone={Receipt} inverso
            extra={contaFiltro === "pf" ? "imposto fica na Barr4k Produções" : modo === "dias" ? "conta só meses inteiros" : t.entradas ? `${pct(t.imposto, t.entradas)} do recebido` : undefined}
            acao={contaFiltro === "pf" ? undefined :
              <button onClick={() => setImpostoMes(mesDoBotao)} className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#e879f9]/40 py-1.5 text-xs font-semibold text-[#f0abfc] transition-colors hover:border-[#e879f9] hover:bg-[#e879f9]/10">
                {impostoDoMes ? <><Pencil className="h-3.5 w-3.5" /> Editar imposto</> : <><Plus className="h-3.5 w-3.5" /> Imposto de {MESES_CURTO[Number(mesDoBotao.slice(5, 7)) - 1]}</>}
              </button>
            } />
          <Kpi comp={nomeCompCurto} titulo="Saídas" valor={t.saidas + t.imposto} antes={tAntes.saidas + tAntes.imposto} cor="var(--out)" Icone={ArrowUpRight} inverso
            extra={t.imposto ? `inclui ${brl(t.imposto)} de imposto` : undefined} />
          <Kpi comp={nomeCompCurto} titulo="Sobrou" valor={t.saldo} antes={tAntes.saldo} cor={t.saldo >= 0 ? "var(--accent-2)" : "var(--out)"} Icone={Wallet} extra="recebido − saídas (com imposto)" destaque />
        </section>

        {/* Pizzas */}
        {/* 3 pizzas: entradas por categoria, saídas por categoria, entradas × saídas */}
        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <div className="ct-card @container min-w-0 p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="ct-title text-base">Entradas</h2>
              <div className="flex rounded-lg bg-[var(--bg)] p-0.5 text-xs">
                {([["categoria", "Categoria"], ["conta", "Quem recebeu"]] as const).filter(([k]) => k !== "conta" || contaFiltro === "todas").map(([k, n]) => (
                  <button key={k} onClick={() => setPizzaEntrada(k)} className={`whitespace-nowrap rounded-md px-2.5 py-1 font-semibold ${porPizza === k ? "bg-[var(--card-2)] text-[var(--text)]" : "text-[var(--muted)]"}`}>{n}</button>
                ))}
              </div>
            </div>
            <Pizza titulo="Entradas" onAbrir={porPizza === "categoria" ? setCatAberta : undefined} fatias={fatiasEntrada} total={t.entradas} vazio={`Nenhum recebimento ${emPeriodo}.`} />
          </div>
          <div className="ct-card @container min-w-0 p-5">
            <h2 className="ct-title mb-4 flex min-h-7 items-center text-base">Saídas</h2>
            <Pizza titulo="Saídas" onAbrir={(id) => (id === "__imposto" ? setImpostoMes(mesDoBotao) : setCatAberta(id))} fatias={fatiasSaida} total={t.saidas + t.imposto} vazio={`Nenhuma saída ${emPeriodo}.`} />
          </div>
          <div className="ct-card @container min-w-0 p-5 md:col-span-2 xl:col-span-1">
            <h2 className="ct-title mb-4 flex min-h-7 items-center text-base">Entradas × Saídas</h2>
            <Pizza titulo="Entradas × Saídas" fatias={fatiasBalanco} total={t.entradas + t.saidas + t.imposto}
              centro={{ rotulo: t.saldo >= 0 ? "Sobrou" : "Faltou", valor: t.saldo, cor: t.saldo >= 0 ? "var(--in)" : "var(--out)" }} vazio={`Nada lançado ${emPeriodo}.`} />
          </div>
        </section>

        {/* Total de cada categoria (desde o começo ou por ano) */}
        <TotaisCategorias categorias={dados.categorias} lancamentos={lancsTodos} impostos={imps} onAbrir={setCatAberta} onImposto={() => setImpostoMes(mesDoBotao)} onAlternar={alternarFora} />

        {/* Valores mensais */}
        <section className="ct-card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="ct-title text-base">Valores mensais · {ano}</h2>
            <div className="flex items-center gap-4 text-xs text-[var(--muted)]">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--in)]" /> Recebido</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--out)]" /> Saídas</span>
            </div>
          </div>
          <Barras dados={mensal.map((m) => ({ ...m, saidas: m.saidas + m.imposto }))} ativo={mesAtivo ? chaveMes(mesAtivo.ano, mesAtivo.mes) : undefined} onEscolher={(k) => { setFaixa(faixaMes(ano, Number(k.slice(5, 7)) - 1)); setComp(null); }} />
          <div className="-mx-5 mt-5 overflow-x-auto px-5" data-lenis-prevent>
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-[var(--muted)]">
                  <th className="py-2 font-semibold">Mês</th>
                  <th className="py-2 text-right font-semibold">Recebido</th>
                  <th className="py-2 text-right font-semibold">Imposto</th>
                  <th className="py-2 text-right font-semibold">Saídas</th>
                  <th className="py-2 text-right font-semibold">Sobrou</th>
                </tr>
              </thead>
              <tbody>
                {mensal.map((m, i) => {
                  const sobra = m.entradas - m.imposto - m.saidas;
                  const vazio = !m.entradas && !m.saidas && !m.imposto;
                  return (
                    <tr key={m.chave} onClick={() => { setFaixa(faixaMes(ano, i)); setComp(null); }}
                      className={`cursor-pointer border-t border-[var(--line)] transition-colors hover:bg-white/[.03] ${mesAtivo?.ano === ano && mesAtivo.mes === i ? "bg-[var(--accent)]/10" : ""} ${vazio ? "text-[var(--muted)]" : ""}`}>
                      <td className="py-2.5 capitalize">{MESES[i]}</td>
                      <td className="py-2.5 text-right">{vazio ? "—" : brl(m.entradas)}</td>
                      <td className="py-2.5 text-right">{vazio ? "—" : brl(m.imposto)}</td>
                      <td className="py-2.5 text-right">{vazio ? "—" : brl(m.saidas)}</td>
                      <td className={`py-2.5 text-right font-bold ${vazio ? "" : sobra >= 0 ? "text-[var(--accent-2)]" : "text-[var(--out)]"}`}>{vazio ? "—" : brl(sobra)}</td>
                    </tr>
                  );
                })}
                <tr className="border-t-2 border-[var(--line)] font-black">
                  <td className="py-3">Total {ano}</td>
                  <td className="py-3 text-right text-[var(--in)]">{brl(totalAno.entradas)}</td>
                  <td className="py-3 text-right">{brl(totalAno.imposto)}</td>
                  <td className="py-3 text-right text-[var(--out)]">{brl(totalAno.saidas)}</td>
                  <td className="py-3 text-right text-[var(--accent-2)]">{brl(totalAno.entradas - totalAno.imposto - totalAno.saidas)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Lançamentos */}
        <section className="ct-card p-5">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="ct-title text-base">Lançamentos <span className="font-normal not-italic normal-case text-[var(--muted)]">· {nomePeriodo}</span></h2>
            <div className="flex gap-2">
              <div className="flex rounded-lg bg-[var(--bg)] p-0.5 text-xs">
                {([["todos", "Todos"], ["entrada", "Recebimentos"], ["saida", "Saídas"]] as const).map(([k, n]) => (
                  <button key={k} onClick={() => setFiltro(k)} className={`whitespace-nowrap rounded-md px-2.5 py-1.5 font-semibold ${filtro === k ? "bg-[var(--card-2)] text-[var(--text)]" : "text-[var(--muted)]"}`}>{n}</button>
                ))}
              </div>
              <label className="flex flex-1 items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 sm:w-52 sm:flex-none">
                <Search className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar" className="w-full bg-transparent py-1.5 text-sm outline-none" />
              </label>
            </div>
          </div>

          {lista.length === 0 ? (
            <div className="grid place-items-center rounded-xl border border-dashed border-[var(--line)] px-4 py-12 text-center text-sm text-[var(--muted)]">
              {itens.length ? "Nada encontrado com esse filtro." : (
                <div className="flex flex-col items-center gap-3">
                  <span>Nenhum lançamento {emPeriodo}.</span>
                  <button onClick={() => novo("entrada")} className="ct-btn text-sm"><Plus className="h-4 w-4" /> Adicionar recebimento</button>
                </div>
              )}
            </div>
          ) : (
            <ul className="flex flex-col">
              {pag.pageItems.map((it) => {
                if (it.kind === "i") {
                  const i = it.i;
                  return (
                    <li key={`imp-${i.mes}`} className="group flex items-center gap-3 border-t border-[var(--line)] py-3 first:border-t-0">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#e879f9]/15 text-[#e879f9]"><Receipt className="h-4 w-4" /></span>
                      <button onClick={() => setImpostoMes(i.mes)} className="min-w-0 flex-1 text-left">
                        <div className="flex items-center gap-1.5 truncate font-semibold capitalize">
                          Imposto de {nomeMes(i.mes)}
                          {i.comprovante && <Paperclip className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" aria-label="Tem comprovante" />}
                        </div>
                        <div className="truncate text-xs text-[var(--muted)]">{i.pagoEm ? `pago em ${dataBR(i.pagoEm)}` : "imposto do mês"}{i.obs ? ` · ${i.obs}` : ""}</div>
                      </button>
                      <div className="text-right font-bold text-[#e879f9]">− {brl(i.valor)}</div>
                      <div className="flex shrink-0 gap-0.5 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                        {i.comprovante && (
                          <a href={linkComprovante(i.comprovante)} target="_blank" rel="noreferrer" className="hidden h-8 w-8 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5 hover:text-[var(--text)] sm:grid" aria-label="Ver comprovante"><Receipt className="h-4 w-4" /></a>
                        )}
                        <button onClick={() => setImpostoMes(i.mes)} className="hidden h-8 w-8 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5 hover:text-[var(--text)] sm:grid" aria-label="Editar"><Pencil className="h-4 w-4" /></button>
                        <button onClick={() => excluirImposto(i.mes)} className="grid h-8 w-8 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5 hover:text-[var(--out)]" aria-label="Excluir"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </li>
                  );
                }
                const l = it.l;
                const c = cat(l.categoria);
                const entrada = l.tipo === "entrada";
                return (
                  <li key={l.id} className={`group flex items-center gap-3 border-t border-[var(--line)] py-3 first:border-t-0 ${c.fora ? "opacity-50" : ""}`} title={c.fora ? "Categoria fora da soma" : undefined}>
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: `${c.cor}22`, color: c.cor }}>
                      {entrada ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                    </span>
                    <button onClick={() => setModal(l)} className="min-w-0 flex-1 text-left">
                      <div className="flex items-center gap-1.5 truncate font-semibold">
                        <span className={c.fora ? "line-through" : ""}>{c.nome}</span>
                        {c.fora && <EyeOff className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" aria-label="Fora da soma" />}
                        {l.comprovante && <Paperclip className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" aria-label="Tem comprovante" />}
                      </div>
                      <div className="truncate text-xs text-[var(--muted)]">
                        {dataBR(l.data)} · {CONTAS[l.conta].curto}{l.origem ? ` · ${l.origem}` : ""}{l.descricao ? ` · ${l.descricao}` : ""}
                      </div>
                    </button>
                    <div className="text-right">
                      <div className={`font-bold ${c.fora ? "line-through" : ""}`} style={{ color: entrada ? "var(--in)" : "var(--out)" }}>{entrada ? "+" : "−"} {brl(l.valor)}</div>
                    </div>
                    <div className="flex shrink-0 gap-0.5 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                      {l.comprovante && (
                        <a href={linkComprovante(l.comprovante)} target="_blank" rel="noreferrer" className="hidden h-8 w-8 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5 hover:text-[var(--text)] sm:grid" aria-label="Ver comprovante"><Receipt className="h-4 w-4" /></a>
                      )}
                      <button onClick={() => setModal(l)} className="hidden h-8 w-8 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5 hover:text-[var(--text)] sm:grid" aria-label="Editar"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => excluir(l)} className="grid h-8 w-8 place-items-center rounded-lg text-[var(--muted)] hover:bg-white/5 hover:text-[var(--out)]" aria-label="Excluir"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <Pagination page={pag.page} pageCount={pag.pageCount} total={pag.total} pageSize={pag.pageSize} setPage={pag.setPage} className="mt-4" />
        </section>

        {/* Relatórios mensais */}
        <section className="ct-card p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="ct-title text-base">Relatórios mensais</h2>
            <button onClick={() => setRelatorioMes(mesDoBotao)} className="ct-ghost !py-1.5 text-sm"><Plus className="h-4 w-4" /> Relatório de {MESES_CURTO[Number(mesDoBotao.slice(5, 7)) - 1]}</button>
          </div>
          {relatorios.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--muted)]">Nenhum relatório ainda. Use o botão Relatório pra guardar o do mês.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {pagRel.pageItems.map((r) => (
                <li key={r.mes}>
                  <button onClick={() => setRelatorioMes(r.mes)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-white/5">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#22d3ee]/15 text-[#22d3ee]"><ClipboardList className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold capitalize">Relatório de {nomeMes(r.mes)}</span>
                      <span className="block truncate text-xs text-[var(--muted)]">
                        {r.arquivos.length > 0 && <><Paperclip className="mr-0.5 inline h-3 w-3" />{r.arquivos.length} arquivo{r.arquivos.length > 1 ? "s" : ""}{r.texto ? " · " : ""}</>}
                        {r.texto}
                      </span>
                    </span>
                    <Pencil className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Pagination page={pagRel.page} pageCount={pagRel.pageCount} total={pagRel.total} pageSize={pagRel.pageSize} setPage={pagRel.setPage} className="mt-4" />
        </section>
      </div>

      {/* Celular: botões fixos embaixo */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-[var(--line)] bg-[var(--bg)]/90 p-3 backdrop-blur sm:hidden">
        <button onClick={() => novo("entrada")} className="ct-btn flex-1 !bg-[var(--in)] py-3.5 !text-[#052e1f]"><Plus className="h-4 w-4" /> Recebimento</button>
        <button onClick={() => novo("saida")} className="ct-ghost px-4"><Minus className="h-4 w-4 text-[var(--out)]" /> Saída</button>
        <button onClick={() => setImpostoMes(mesDoBotao)} className="ct-ghost px-3.5" aria-label="Imposto do mês"><Receipt className="h-4 w-4 text-[#e879f9]" /></button>
        <button onClick={() => setRelatorioMes(mesDoBotao)} className="ct-ghost px-3.5" aria-label="Relatório do mês"><ClipboardList className="h-4 w-4 text-[#22d3ee]" /></button>
      </div>

      {catAberta && (
        <CategoriaDetalhe categoria={cat(catAberta)} lancamentos={lancsTodos} hoje={hoje}
          onFechar={() => setCatAberta(null)} onAbrir={(l) => { setCatAberta(null); setModal(l); }} />
      )}
      {modal && <LancamentoModal inicial={modal} categorias={dados.categorias} onFechar={() => setModal(null)} onSalvar={salvar} onNovaCategoria={novaCategoria} onApagarCategoria={apagarCategoria} />}
      {impostoMes && (
        <ImpostoModal mesInicial={impostoMes} impostos={dados.impostos} hoje={hoje} onFechar={() => setImpostoMes(null)} onSalvar={salvarImposto} onExcluir={excluirImposto} />
      )}
      {relatorioMes && (
        <RelatorioModal mesInicial={relatorioMes} relatorios={relatorios} resumoDe={resumoDe} onFechar={() => setRelatorioMes(null)} onSalvar={salvarRelatorio} onExcluir={excluirRelatorio} />
      )}
      {categoriasAberto && (
        <CategoriasModal categorias={dados.categorias} lancamentos={dados.lancamentos} onFechar={() => setCategoriasAberto(false)}
          onSalvar={async (c) => { await enviar({ acao: "categorias", categorias: c }); setCategoriasAberto(false); }} />
      )}
    </div>
  );
}

function Kpi({ comp, titulo, valor, antes, cor, Icone, extra, inverso, destaque, acao }: {
  acao?: React.ReactNode; comp: string; titulo: string; valor: number; antes: number; cor: string; Icone: LucideIcon; extra?: string; inverso?: boolean; destaque?: boolean;
}) {
  const v = variacao(valor, antes);
  // subir é bom no recebido/sobrou; no imposto e nas saídas, subir é ruim
  const bom = v === null ? null : inverso ? v <= 0 : v >= 0;
  return (
    <div className={`ct-card relative overflow-hidden p-4 sm:p-5 ${destaque ? "!border-[var(--accent)]/50" : ""}`}>
      {destaque && <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[var(--accent)]/25 blur-2xl" />}
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
        <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ background: "rgba(255,255,255,.04)", color: cor }}><Icone className="h-4 w-4" /></span>
        {titulo}
      </div>
      <div className="mt-3 truncate text-xl font-black sm:text-2xl" style={{ color: destaque ? cor : undefined }}>{brl(valor)}</div>
      {/* comparação com o período escolhido no "vs." */}
      {comp && <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-[var(--muted)]">
        {v !== null && <span className={`font-semibold ${bom ? "text-[var(--in)]" : "text-[var(--out)]"}`}>{v >= 0 ? "▲" : "▼"} {Math.abs(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%</span>}
        <span>{comp}: {brl(antes)}</span>
      </div>}
      {extra && <div className="mt-0.5 text-xs text-[var(--muted)]/80">{extra}</div>}
      {acao}
    </div>
  );
}
