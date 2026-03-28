import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useUnit } from "@/contexts/UnitContext";
import { PageHeader } from "@/components/PageHeader";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from "recharts";
import {
  Trophy, DollarSign, Users, TrendingUp, Scissors, Calendar,
  ArrowUpDown, BarChart3, Download, FileText, Lock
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

// Célula mascarada — mostra cadeado para dados de outras unidades
function MaskedCell({ children, masked }: { children: React.ReactNode; masked: boolean }) {
  if (masked) {
    return (
      <span className="inline-flex items-center gap-1 text-muted-foreground/40 select-none" title="Dado restrito">
        <Lock className="h-3 w-3" />
        <span className="text-xs">—</span>
      </span>
    );
  }
  return <>{children}</>;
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

  // Contexto de autenticação e unidade
  const { user } = useAuth();
  const { activeOrgId, activeOrg, isMaster } = useUnit();

  // Modo restrito: utilizador não é admin E está a ver uma unidade específica (não "todas")
  // isMaster = true significa que o utilizador pode ver todas as unidades (admin ou gestor com acesso total)
  // activeOrgId != null significa que há uma unidade específica seleccionada
  const isAdmin = user?.role === "admin";
  // Restrito quando: não é admin E tem uma unidade activa seleccionada (não "todas")
  const isRestricted = !isAdmin && activeOrgId != null;
  const myOrgId = activeOrgId;

  // Buscar lista de orgs
  const { data: orgsData, isLoading: loadingOrgs } = trpc.orgs.list.useQuery();

  // Buscar KPIs de todas as unidades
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

  // Dados da unidade própria (para KPIs do topo em modo restrito)
  const myUnit = useMemo(() => {
    if (!isRestricted || myOrgId == null) return null;
    return rankedUnits.find(u => u.orgId === myOrgId) ?? null;
  }, [rankedUnits, isRestricted, myOrgId]);

  // Gráfico: em modo restrito, mostrar todas as barras mas sem tooltip de valor nas outras
  const chartData = useMemo(() => {
    return rankedUnits.slice(0, 15).map((u) => {
      const isOwn = u.orgId === myOrgId;
      const rawValue = Number((u as any)[sortBy] ?? 0);
      return {
        nome: u.orgNome.replace(/^Barbearia VIP\s*[-–]\s*/i, "").replace(/^VIP\s*/i, ""),
        // Em modo restrito, outras unidades recebem valor 0 no gráfico (barra vazia)
        value: isRestricted && !isOwn ? 0 : rawValue,
        isOwn,
        realValue: rawValue,
      };
    });
  }, [rankedUnits, sortBy, isRestricted, myOrgId]);

  const sortLabel = SORT_OPTIONS.find(s => s.value === sortBy)?.label ?? sortBy;
  const isLoading = loadingOrgs || loadingKpis;

  // KPIs do topo:
  // - Modo livre (admin ou "todas"): totais da rede
  // - Modo restrito (unidade específica): dados da unidade própria (excepto ticket médio = rede)
  const totalFaturamento = useMemo(() => {
    if (isRestricted) return myUnit?.faturamento ?? 0;
    return rankedUnits.reduce((acc, u) => acc + u.faturamento, 0);
  }, [rankedUnits, isRestricted, myUnit]);

  const totalAtendimentos = useMemo(() => {
    if (isRestricted) return myUnit?.atendimentos ?? 0;
    return rankedUnits.reduce((acc, u) => acc + u.atendimentos, 0);
  }, [rankedUnits, isRestricted, myUnit]);

  // Ticket médio da rede — sempre calculado sobre toda a rede
  const totalFatRede = useMemo(() =>
    rankedUnits.reduce((acc, u) => acc + u.faturamento, 0),
    [rankedUnits]
  );
  const totalAtendRede = useMemo(() =>
    rankedUnits.reduce((acc, u) => acc + u.atendimentos, 0),
    [rankedUnits]
  );
  const mediaTicketRede = useMemo(() =>
    totalAtendRede > 0 ? totalFatRede / totalAtendRede : 0,
    [totalFatRede, totalAtendRede]
  );

  function handleExportExcel() {
    if (!rankedUnits.length) return;
    const rows = rankedUnits.map((u, i) => {
      const masked = isRestricted && u.orgId !== myOrgId;
      return {
        "#": i + 1,
        "Unidade": u.orgNome,
        "Faturamento (R$)": masked ? "—" : u.faturamento.toFixed(2),
        "Atendimentos": masked ? "—" : u.atendimentos,
        "Ticket Médio (R$)": formatCurrency(u.ticketMedio),
        "Fat./Dia (R$)": masked ? "—" : u.fatPorDia.toFixed(2),
        "Clientes Únicos": masked ? "—" : u.clientesUnicos,
        "Clientes Novos": masked ? "—" : u.clientesNovos,
        "Serviços Totais": masked ? "—" : u.servicosTotais,
        "Dias Trabalhados": u.diasTrabalhados,
      };
    });
    const periodo = period === "custom" ? `${customStart}_${customEnd}` : period;
    exportToExcel(rows, `ranking_rede_${periodo}`, "Ranking de Rede");
  }

  function handleExportPdf() {
    if (!rankedUnits.length) return;
    const rows = rankedUnits.map((u, i) => {
      const masked = isRestricted && u.orgId !== myOrgId;
      return {
        pos: i + 1,
        nome: u.orgNome.replace(/^Barbearia VIP\s*[-–]\s*/i, ""),
        fat: masked ? "—" : formatCurrency(u.faturamento),
        atend: masked ? "—" : u.atendimentos,
        ticket: formatCurrency(u.ticketMedio),
        fatDia: masked ? "—" : formatCurrency(u.fatPorDia),
        clientes: masked ? "—" : u.clientesUnicos,
        dias: u.diasTrabalhados,
      };
    });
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ranking de Rede"
        subtitle={isRestricted && activeOrg
          ? `Posição da sua unidade no ranking — ${activeOrg.nome.replace(/^Barbearia VIP\s*[-–]\s*/i, "")}`
          : "Comparativo de desempenho entre todas as unidades"
        }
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

      {/* KPIs do topo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-card border border-border rounded-xl p-4 flex flex-col gap-1">
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
            {isRestricted ? "Faturamento da Unidade" : "Faturamento Total da Rede"}
          </span>
          {isLoading ? (
            <div className="h-8 w-32 bg-muted/30 rounded animate-pulse" />
          ) : (
            <span className="text-2xl font-bold text-primary">{formatCurrency(totalFaturamento)}</span>
          )}
          <span className="text-[10px] text-muted-foreground">
            {isRestricted
              ? (activeOrg?.nome.replace(/^Barbearia VIP\s*[-–]\s*/i, "") ?? "Sua unidade")
              : `${rankedUnits.length} unidades activas`
            }
          </span>
        </div>
        <div className="bg-card border border-border rounded-xl p-4 flex flex-col gap-1">
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
            {isRestricted ? "Atendimentos da Unidade" : "Atendimentos Totais"}
          </span>
          {isLoading ? (
            <div className="h-8 w-24 bg-muted/30 rounded animate-pulse" />
          ) : (
            <span className="text-2xl font-bold text-foreground">{totalAtendimentos.toLocaleString("pt-BR")}</span>
          )}
          <span className="text-[10px] text-muted-foreground">
            {isRestricted ? "Sua unidade" : "Toda a rede"}
          </span>
        </div>
        <div className="bg-card border border-border rounded-xl p-4 flex flex-col gap-1">
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Ticket Médio da Rede</span>
          {isLoading ? (
            <div className="h-8 w-24 bg-muted/30 rounded animate-pulse" />
          ) : (
            <span className="text-2xl font-bold text-foreground">{formatCurrency(mediaTicketRede)}</span>
          )}
          <span className="text-[10px] text-muted-foreground">Média ponderada da rede</span>
        </div>
      </div>

      {/* Aviso de modo restrito */}
      {isRestricted && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-yellow-500/30 bg-yellow-500/5 text-yellow-400 text-xs">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>
            Você está a ver o ranking como <strong>{activeOrg?.nome.replace(/^Barbearia VIP\s*[-–]\s*/i, "")}</strong>.
            Os dados de faturamento, atendimentos, clientes e serviços das outras unidades estão ocultos.
            Para ver todos os dados, seleccione <strong>"Todas as Unidades"</strong> no selector do menu lateral.
          </span>
        </div>
      )}

      {/* Gráfico de barras */}
      <div className="bg-card border border-border rounded-xl p-4">
        <div className="flex items-center gap-2 mb-4">
          <BarChart3 className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">
            Top 15 Unidades — {sortLabel}
            {isRestricted && <span className="text-xs text-muted-foreground ml-2">(valores de outras unidades ocultos)</span>}
          </span>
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
                formatter={(value: any, name: any, props: any) => {
                  // Em modo restrito, não mostrar valor de outras unidades no tooltip
                  if (isRestricted && !props.payload?.isOwn) {
                    return ["Dado restrito", sortLabel];
                  }
                  if (sortBy === "faturamento" || sortBy === "fatPorDia" || sortBy === "ticketMedio" || sortBy === "extrasValor") {
                    return [formatCurrency(Number(props.payload?.realValue ?? value)), sortLabel];
                  }
                  return [Number(props.payload?.realValue ?? value).toLocaleString("pt-BR"), sortLabel];
                }}
              />
              <Bar dataKey="value" radius={[3, 3, 0, 0]}>
                {chartData.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={isRestricted && !entry.isOwn
                      ? "rgba(255,255,255,0.08)"  // barra quase invisível para outras unidades
                      : CHART_COLORS[index % CHART_COLORS.length]
                    }
                  />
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
              const isOwn = unit.orgId === myOrgId;
              // Mascarar dados de outras unidades em modo restrito
              const masked = isRestricted && !isOwn;

              return (
                <div
                  key={unit.orgId}
                  className={`grid grid-cols-[2rem_1fr_repeat(6,minmax(0,1fr))] gap-3 px-4 py-3 items-center hover:bg-muted/5 transition-colors
                    ${isTop3 && !isRestricted ? "bg-primary/3" : ""}
                    ${isOwn && isRestricted ? "bg-primary/8 border-l-2 border-primary" : ""}
                    ${masked ? "opacity-60" : ""}
                  `}
                >
                  <div className="flex items-center justify-center">
                    <RankBadge rank={rank} />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className={`text-sm font-semibold truncate ${isOwn && isRestricted ? "text-primary" : "text-foreground"}`}>
                      {unit.orgNome}
                      {isOwn && isRestricted && (
                        <Badge className="ml-1.5 text-[9px] px-1 py-0 h-4 bg-primary/20 text-primary border-primary/30">Sua unidade</Badge>
                      )}
                    </span>
                    {unit.diasTrabalhados > 0 && (
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <Calendar className="h-2.5 w-2.5" />
                        {unit.diasTrabalhados} dias
                      </span>
                    )}
                  </div>
                  {/* Faturamento */}
                  <div className="text-right">
                    <MaskedCell masked={masked}>
                      <span className={`text-sm font-semibold ${sortBy === "faturamento" ? "text-primary" : "text-foreground"}`}>
                        {formatCurrencyShort(unit.faturamento)}
                      </span>
                    </MaskedCell>
                  </div>
                  {/* Atendimentos */}
                  <div className="text-right">
                    <MaskedCell masked={masked}>
                      <span className={`text-sm font-semibold ${sortBy === "atendimentos" ? "text-primary" : "text-foreground"}`}>
                        {unit.atendimentos.toLocaleString("pt-BR")}
                      </span>
                    </MaskedCell>
                  </div>
                  {/* Ticket Médio — visível para todos */}
                  <div className="text-right">
                    <span className={`text-sm font-semibold ${sortBy === "ticketMedio" ? "text-primary" : "text-foreground"}`}>
                      {formatCurrencyShort(unit.ticketMedio)}
                    </span>
                  </div>
                  {/* Fat./Dia */}
                  <div className="text-right">
                    <MaskedCell masked={masked}>
                      <span className={`text-sm font-semibold ${sortBy === "fatPorDia" ? "text-primary" : "text-foreground"}`}>
                        {formatCurrencyShort(unit.fatPorDia)}
                      </span>
                    </MaskedCell>
                  </div>
                  {/* Clientes */}
                  <div className="text-right">
                    <MaskedCell masked={masked}>
                      <span className={`text-sm font-semibold ${sortBy === "clientesUnicos" ? "text-primary" : "text-foreground"}`}>
                        {unit.clientesUnicos.toLocaleString("pt-BR")}
                      </span>
                    </MaskedCell>
                  </div>
                  {/* Serviços */}
                  <div className="text-right">
                    <MaskedCell masked={masked}>
                      <span className={`text-sm font-semibold ${sortBy === "servicosTotais" ? "text-primary" : "text-foreground"}`}>
                        {unit.servicosTotais.toLocaleString("pt-BR")}
                      </span>
                    </MaskedCell>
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
