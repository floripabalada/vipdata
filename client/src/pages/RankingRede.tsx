import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { PageHeader } from "@/components/PageHeader";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from "recharts";
import {
  Trophy, DollarSign, Users, TrendingUp, Scissors, Calendar,
  ArrowUpDown, BarChart3, Download, FileText
} from "lucide-react";
import { format, subDays, startOfMonth, endOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { exportToExcel, exportToPdf } from "@/lib/exportUtils";

const PERIODS = [
  { label: "Hoje", value: "today" },
  { label: "Últimos 7 dias", value: "7d" },
  { label: "Últimos 30 dias", value: "30d" },
  { label: "Este mês", value: "month" },
  { label: "Personalizado", value: "custom" },
];

const SORT_OPTIONS = [
  { label: "Faturamento", value: "faturamento" },
  { label: "Atendimentos", value: "atendimentos" },
  { label: "Ticket Médio", value: "ticketMedio" },
  { label: "Fat./Dia", value: "fatPorDia" },
  { label: "Clientes", value: "clientesUnicos" },
  { label: "Serviços", value: "servicosTotais" },
];

function getPeriodDates(period: string, customStart?: string, customEnd?: string) {
  const today = new Date();
  const fmt = (d: Date) => format(d, "yyyy-MM-dd");
  switch (period) {
    case "today": return { inicio: fmt(today), fim: fmt(today) };
    case "7d": return { inicio: fmt(subDays(today, 6)), fim: fmt(today) };
    case "30d": return { inicio: fmt(subDays(today, 29)), fim: fmt(today) };
    case "month": return { inicio: fmt(startOfMonth(today)), fim: fmt(endOfMonth(today)) };
    case "custom": return { inicio: customStart ?? fmt(startOfMonth(today)), fim: customEnd ?? fmt(today) };
    default: return { inicio: fmt(startOfMonth(today)), fim: fmt(endOfMonth(today)) };
  }
}

function formatCurrency(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
}

function formatCurrencyShort(v: number) {
  if (v >= 1000) {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);
  }
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 }).format(v);
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) return <span className="text-lg">🥇</span>;
  if (rank === 2) return <span className="text-lg">🥈</span>;
  if (rank === 3) return <span className="text-lg">🥉</span>;
  return (
    <span className="text-xs font-bold text-muted-foreground w-6 text-center">{rank}º</span>
  );
}

interface UnitKpis {
  orgId: number;
  orgNome: string;
  faturamento: number;
  atendimentos: number;
  ticketMedio: number;
  clientesUnicos: number;
  clientesNovos: number;
  extrasQtd: number;
  extrasValor: number;
  servicosTotais: number;
  diasTrabalhados: number;
  fatPorDia: number;
}

const CHART_COLORS = [
  "#70dc8f", "#e9c349", "#60a5fa", "#f87171", "#a78bfa",
  "#34d399", "#fb923c", "#38bdf8", "#f472b6", "#4ade80",
];

export default function RankingRede() {
  const today = new Date();
  const [period, setPeriod] = useState("month");
  const [customStart, setCustomStart] = useState(format(startOfMonth(today), "yyyy-MM-dd"));
  const [customEnd, setCustomEnd] = useState(format(today, "yyyy-MM-dd"));
  const [sortBy, setSortBy] = useState("faturamento");
  const dates = useMemo(() => getPeriodDates(period, customStart, customEnd), [period, customStart, customEnd]);

  // Buscar lista de orgs
  const { data: orgsData, isLoading: loadingOrgs } = trpc.orgs.list.useQuery();

  // Buscar KPIs de cada unidade em paralelo
  const orgIds = useMemo(() => {
    if (!orgsData) return [];
    return (orgsData as any[]).filter((o: any) => o.status === "active").map((o: any) => o.id as number);
  }, [orgsData]);

  // Buscar KPIs de todas as unidades (sem filtro de orgId = todas as unidades)
  const { data: allKpis, isLoading: loadingKpis } = trpc.dashboard.rankingRede.useQuery({
    dataInicio: dates.inicio,
    dataFim: dates.fim,
  });

  const rankedUnits = useMemo(() => {
    if (!allKpis) return [];
    const units = allKpis as UnitKpis[];
    return [...units].sort((a, b) => {
      const va = Number((a as any)[sortBy] ?? 0);
      const vb = Number((b as any)[sortBy] ?? 0);
      return vb - va;
    });
  }, [allKpis, sortBy]);

  const chartData = useMemo(() => {
    return rankedUnits.slice(0, 15).map((u) => ({
      nome: u.orgNome.replace(/^Barbearia VIP\s*[-–]\s*/i, "").replace(/^VIP\s*/i, ""),
      value: Number((u as any)[sortBy] ?? 0),
    }));
  }, [rankedUnits, sortBy]);

  const sortLabel = SORT_OPTIONS.find(s => s.value === sortBy)?.label ?? sortBy;
  const isLoading = loadingOrgs || loadingKpis;

  function handleExportExcel() {
    if (!rankedUnits.length) return;
    const rows = rankedUnits.map((u, i) => ({
      "#": i + 1,
      "Unidade": u.orgNome,
      "Faturamento (R$)": u.faturamento.toFixed(2),
      "Atendimentos": u.atendimentos,
      "Ticket Médio (R$)": u.ticketMedio.toFixed(2),
      "Fat./Dia (R$)": u.fatPorDia.toFixed(2),
      "Clientes Únicos": u.clientesUnicos,
      "Clientes Novos": u.clientesNovos,
      "Serviços Totais": u.servicosTotais,
      "Dias Trabalhados": u.diasTrabalhados,
    }));
    const periodo = period === "custom" ? `${customStart}_${customEnd}` : period;
    exportToExcel(rows, `ranking_rede_${periodo}`, "Ranking de Rede");
  }

  function handleExportPdf() {
    if (!rankedUnits.length) return;
    const rows = rankedUnits.map((u, i) => ({
      pos: i + 1,
      nome: u.orgNome.replace(/^Barbearia VIP\s*[-–]\s*/i, ""),
      fat: formatCurrency(u.faturamento),
      atend: u.atendimentos,
      ticket: formatCurrency(u.ticketMedio),
      fatDia: formatCurrency(u.fatPorDia),
      clientes: u.clientesUnicos,
      dias: u.diasTrabalhados,
    }));
    const periodo = period === "custom" ? `${customStart} a ${customEnd}` : PERIODS.find(p => p.value === period)?.label ?? period;
    exportToPdf(
      "Ranking de Rede — Barbearia VIP",
      `Período: ${periodo} | Ordenado por: ${sortLabel}`,
      [
        { header: "#", dataKey: "pos" },
        { header: "Unidade", dataKey: "nome" },
        { header: "Faturamento", dataKey: "fat" },
        { header: "Atendimentos", dataKey: "atend" },
        { header: "Ticket Médio", dataKey: "ticket" },
        { header: "Fat./Dia", dataKey: "fatDia" },
        { header: "Clientes", dataKey: "clientes" },
        { header: "Dias Trab.", dataKey: "dias" },
      ],
      rows,
      `ranking_rede_${period === "custom" ? customStart + "_" + customEnd : period}`
    );
  }

  const totalFaturamento = useMemo(() =>
    rankedUnits.reduce((acc, u) => acc + u.faturamento, 0),
    [rankedUnits]
  );
  const totalAtendimentos = useMemo(() =>
    rankedUnits.reduce((acc, u) => acc + u.atendimentos, 0),
    [rankedUnits]
  );
  const mediaTicket = useMemo(() =>
    totalAtendimentos > 0 ? totalFaturamento / totalAtendimentos : 0,
    [totalFaturamento, totalAtendimentos]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ranking de Rede"
        subtitle="Comparativo de desempenho entre todas as unidades"
        icon={<Trophy className="h-5 w-5" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs gap-1.5 whitespace-nowrap"
              onClick={handleExportExcel}
              disabled={!rankedUnits.length}
              title="Exportar Excel"
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs gap-1.5 whitespace-nowrap"
              onClick={handleExportPdf}
              disabled={!rankedUnits.length}
              title="Exportar PDF"
            >
              <FileText className="h-3.5 w-3.5" />
              PDF
            </Button>
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="w-44 h-8 text-sm">
                <ArrowUpDown className="h-3.5 w-3.5 mr-1.5 text-muted-foreground shrink-0" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map(s => (
                  <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger className="w-40 h-8 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIODS.map(p => (
                  <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {period === "custom" && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={customStart}
                  onChange={e => setCustomStart(e.target.value)}
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <span className="text-xs text-muted-foreground">até</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={e => setCustomEnd(e.target.value)}
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            )}
          </div>
        }
      />

      {/* KPIs da Rede */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-card border border-border rounded-xl p-4 flex flex-col gap-1">
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Faturamento Total da Rede</span>
          {isLoading ? (
            <div className="h-8 w-32 bg-muted/30 rounded animate-pulse" />
          ) : (
            <span className="text-2xl font-bold text-primary">{formatCurrency(totalFaturamento)}</span>
          )}
          <span className="text-[10px] text-muted-foreground">{rankedUnits.length} unidades activas</span>
        </div>
        <div className="bg-card border border-border rounded-xl p-4 flex flex-col gap-1">
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Atendimentos Totais</span>
          {isLoading ? (
            <div className="h-8 w-24 bg-muted/30 rounded animate-pulse" />
          ) : (
            <span className="text-2xl font-bold text-foreground">{totalAtendimentos.toLocaleString("pt-BR")}</span>
          )}
          <span className="text-[10px] text-muted-foreground">Toda a rede</span>
        </div>
        <div className="bg-card border border-border rounded-xl p-4 flex flex-col gap-1">
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Ticket Médio da Rede</span>
          {isLoading ? (
            <div className="h-8 w-24 bg-muted/30 rounded animate-pulse" />
          ) : (
            <span className="text-2xl font-bold text-foreground">{formatCurrency(mediaTicket)}</span>
          )}
          <span className="text-[10px] text-muted-foreground">Média ponderada</span>
        </div>
      </div>

      {/* Gráfico de barras */}
      <div className="bg-card border border-border rounded-xl p-4">
        <div className="flex items-center gap-2 mb-4">
          <BarChart3 className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">Top 15 Unidades — {sortLabel}</span>
        </div>
        {isLoading ? (
          <div className="h-64 bg-muted/10 rounded animate-pulse" />
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={chartData} margin={{ top: 4, right: 8, left: 8, bottom: 60 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis
                dataKey="nome"
                tick={{ fill: "#888", fontSize: 10 }}
                angle={-35}
                textAnchor="end"
                interval={0}
              />
              <YAxis
                tick={{ fill: "#888", fontSize: 10 }}
                tickFormatter={(v) => {
                  if (sortBy === "faturamento" || sortBy === "fatPorDia" || sortBy === "ticketMedio" || sortBy === "extrasValor") {
                    return `R$${(v / 1000).toFixed(0)}k`;
                  }
                  return v.toLocaleString("pt-BR");
                }}
              />
              <Tooltip
                contentStyle={{ background: "#1a1a1a", border: "1px solid #333", borderRadius: "8px", fontSize: 12 }}
                formatter={(value: any) => {
                  if (sortBy === "faturamento" || sortBy === "fatPorDia" || sortBy === "ticketMedio" || sortBy === "extrasValor") {
                    return [formatCurrency(Number(value)), sortLabel];
                  }
                  return [Number(value).toLocaleString("pt-BR"), sortLabel];
                }}
              />
              <Bar dataKey="value" radius={[3, 3, 0, 0]}>
                {chartData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Tabela de ranking */}
      <div className="bg-card border border-border rounded-xl overflow-x-auto">
        <div className="px-4 py-3 border-b border-border/50 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">Ranking Completo — Ordenado por {sortLabel}</span>
        </div>
        {isLoading ? (
          <div className="p-4 space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-12 bg-muted/10 rounded animate-pulse" />
            ))}
          </div>
        ) : rankedUnits.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground text-sm">
            Nenhum dado encontrado para o período seleccionado.
          </div>
        ) : (
          <div className="divide-y divide-border/30 min-w-[700px]">
            {/* Cabeçalho */}
            <div className="grid grid-cols-[2rem_1fr_repeat(6,minmax(0,1fr))] gap-3 px-4 py-2 bg-muted/5 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              <span>#</span>
              <span>Unidade</span>
              <span className="text-right">Faturamento</span>
              <span className="text-right">Atend.</span>
              <span className="text-right">Ticket Médio</span>
              <span className="text-right">Fat./Dia</span>
              <span className="text-right">Clientes</span>
              <span className="text-right">Serviços</span>
            </div>
            {rankedUnits.map((unit, idx) => {
              const rank = idx + 1;
              const isTop3 = rank <= 3;
              return (
                <div
                  key={unit.orgId}
                  className={`grid grid-cols-[2rem_1fr_repeat(6,minmax(0,1fr))] gap-3 px-4 py-3 items-center hover:bg-muted/5 transition-colors ${isTop3 ? "bg-primary/3" : ""}`}
                >
                  <div className="flex items-center justify-center">
                    <RankBadge rank={rank} />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-semibold text-foreground truncate">{unit.orgNome}</span>
                    {unit.diasTrabalhados > 0 && (
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <Calendar className="h-2.5 w-2.5" />
                        {unit.diasTrabalhados} dias
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <span className={`text-sm font-semibold ${sortBy === "faturamento" ? "text-primary" : "text-foreground"}`}>
                      {formatCurrencyShort(unit.faturamento)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className={`text-sm font-semibold ${sortBy === "atendimentos" ? "text-primary" : "text-foreground"}`}>
                      {unit.atendimentos.toLocaleString("pt-BR")}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className={`text-sm font-semibold ${sortBy === "ticketMedio" ? "text-primary" : "text-foreground"}`}>
                      {formatCurrencyShort(unit.ticketMedio)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className={`text-sm font-semibold ${sortBy === "fatPorDia" ? "text-primary" : "text-foreground"}`}>
                      {formatCurrencyShort(unit.fatPorDia)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className={`text-sm font-semibold ${sortBy === "clientesUnicos" ? "text-primary" : "text-foreground"}`}>
                      {unit.clientesUnicos.toLocaleString("pt-BR")}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className={`text-sm font-semibold ${sortBy === "servicosTotais" ? "text-primary" : "text-foreground"}`}>
                      {unit.servicosTotais.toLocaleString("pt-BR")}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
