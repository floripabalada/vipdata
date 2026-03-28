import { useState, useMemo } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useUnit } from "@/contexts/UnitContext";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from "recharts";
import {
  LayoutDashboard, DollarSign, Users, TrendingUp, Scissors, Calendar,
  UserPlus, Gift, Briefcase, ArrowUpRight, User, RefreshCw, Download, FileText,
  Trophy
} from "lucide-react";
import { format, subDays, startOfMonth, endOfMonth } from "date-fns";
import { exportToExcel, exportToPdf } from "@/lib/exportUtils";
import { ptBR } from "date-fns/locale";
import { useLocation } from "wouter";

const PERIODS = [
  { label: "Hoje", value: "today" },
  { label: "Últimos 7 dias", value: "7d" },
  { label: "Últimos 30 dias", value: "30d" },
  { label: "Este mês", value: "month" },
  { label: "Personalizado", value: "custom" },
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
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);
}

function formatColabName(name: string) {
  return name.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
}

function shortColabName(name: string) {
  const parts = name.replace(/_/g, " ").trim().split(" ");
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1]}`;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-card border border-border rounded-lg p-3 shadow-vip text-sm">
      <p className="text-muted-foreground mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.name} style={{ color: p.color }} className="font-medium">
          {p.name}: {p.name === "Faturamento" ? formatCurrencyShort(p.value) : p.value}
        </p>
      ))}
    </div>
  );
};

// ─── KPI Card ──────────────────────────────────────────────────────────────
interface KpiCardProps {
  title: string;
  value: string;
  icon: React.ReactNode;
  iconColor: string;
  subtitle?: string;
  loading?: boolean;
}

function KpiCard({ title, value, icon, iconColor, subtitle, loading }: KpiCardProps) {
  return (
    <div className="bg-card border border-border rounded-xl p-4 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">{title}</span>
        <span className={iconColor}>{icon}</span>
      </div>
      {loading ? (
        <div className="h-8 w-24 bg-muted/30 rounded animate-pulse" />
      ) : (
        <span
          className="font-bold text-foreground leading-tight block min-w-0 overflow-hidden text-ellipsis whitespace-nowrap"
          style={{ fontSize: "clamp(0.85rem, 1.8vw, 1.2rem)" }}
          title={value}
        >{value}</span>
      )}
      {subtitle && <span className="text-[10px] text-muted-foreground">{subtitle}</span>}
    </div>
  );
}

// ─── Indicator Row (dentro do card de barbeiro) ────────────────────────────
function IndicatorRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-[3px]">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-xs font-semibold text-foreground">{value}</span>
    </div>
  );
}

// ─── Rank Badge ────────────────────────────────────────────────────────────
function RankBadge({ rank }: { rank: number }) {
  const colors = [
    "bg-[oklch(0.72_0.13_78)] text-black",       // 1º - dourado
    "bg-[oklch(0.75_0_0)] text-black",            // 2º - prata
    "bg-[oklch(0.55_0.1_50)] text-white",         // 3º - bronze
  ];
  const cls = colors[rank - 1] ?? "bg-muted text-muted-foreground";
  return (
    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${cls}`}>
      {rank}º
    </div>
  );
}

// ─── Barber Card ───────────────────────────────────────────────────────────
interface BarberData {
  colaboradorNome: string;
  colaboradorId: string;
  faturamento: number;
  atendimentos: number;
  ticketMedio: number;
  clientesUnicos: number;
  clientesNovos: number;
  diasTrabalhados: number;
  extrasQtd: number;
  extrasValor: number;
  servicosTotais: number;
  fatPorDia: number;
}

function BarberCard({ barber, rank }: { barber: BarberData; rank: number }) {
  const nome = formatColabName(barber.colaboradorNome);
  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      {/* Cabeçalho do card */}
      <div className="flex items-center gap-3 px-4 pt-4 pb-3 border-b border-border/50">
        <RankBadge rank={rank} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-foreground truncate">{nome}</span>
            <span className="text-[11px] font-medium text-primary bg-primary/10 rounded px-1.5 py-0.5 shrink-0">
              {formatCurrency(barber.fatPorDia)}/dia
            </span>
          </div>
          <div className="flex items-center gap-1 text-[11px] text-muted-foreground mt-0.5">
            <Calendar className="h-3 w-3 shrink-0" />
            <span>{barber.diasTrabalhados} dias trabalhados</span>
          </div>
        </div>
      </div>

      {/* Indicadores */}
      <div className="px-4 py-3 bg-muted/5 divide-y divide-border/30">
        <IndicatorRow label="Faturamento" value={formatCurrency(barber.faturamento)} />
        <IndicatorRow label="Atendimentos" value={barber.atendimentos.toLocaleString("pt-BR")} />
        <IndicatorRow label="Ticket Médio" value={formatCurrency(barber.ticketMedio)} />
        <IndicatorRow label="Faturamento / dia" value={formatCurrency(barber.fatPorDia)} />
        <IndicatorRow label="Serviços" value={barber.servicosTotais.toLocaleString("pt-BR")} />
        <IndicatorRow label="Extras (qtd)" value={barber.extrasQtd.toLocaleString("pt-BR")} />
        <IndicatorRow label="Extras (R$)" value={formatCurrency(barber.extrasValor)} />
        <IndicatorRow label="Clientes" value={barber.clientesUnicos.toLocaleString("pt-BR")} />
        <IndicatorRow label="Novos Clientes" value={barber.clientesNovos.toLocaleString("pt-BR")} />
      </div>
    </div>
  );
}

// ─── Dashboard Principal ───────────────────────────────────────────────────
export default function Dashboard() {
  const today = new Date();
  const [period, setPeriod] = useState("month");
  const [customStart, setCustomStart] = useState(format(startOfMonth(today), "yyyy-MM-dd"));
  const [customEnd, setCustomEnd] = useState(format(today, "yyyy-MM-dd"));
  const [selectedColab, setSelectedColab] = useState<string>("__all__");
  const dates = useMemo(() => getPeriodDates(period, customStart, customEnd), [period, customStart, customEnd]);
  const { activeOrgId } = useUnit();
  const orgFilter = activeOrgId ? { orgId: activeOrgId } : {};
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();

  const { data: orgsData } = trpc.orgs.list.useQuery();

  const triggerOrgSync = trpc.sync.triggerOrgSync.useMutation({
    onSuccess: () => {
      const orgName = activeOrgId
        ? (orgsData as any[])?.find((o: any) => o.id === activeOrgId)?.nome ?? `Unidade ${activeOrgId}`
        : "todas as unidades";
      toast.success(`Sincronização iniciada para ${orgName}. Os dados serão actualizados em breve.`);
      setTimeout(() => {
        utils.dashboard.kpis.invalidate();
        utils.dashboard.diario.invalidate();
        utils.dashboard.rankingCompleto.invalidate();
        utils.clientes.stats.invalidate();
      }, 5000);
    },
    onError: (err: any) => toast.error(`Erro ao sincronizar: ${err.message}`),
  });

  const triggerAllSync = trpc.sync.triggerAllSync.useMutation({
    onSuccess: () => {
      toast.success("Sincronização de todas as unidades iniciada. Os dados serão actualizados em breve.");
      setTimeout(() => {
        utils.dashboard.kpis.invalidate();
        utils.dashboard.diario.invalidate();
        utils.dashboard.rankingCompleto.invalidate();
        utils.clientes.stats.invalidate();
      }, 5000);
    },
    onError: (err: any) => toast.error(`Erro ao sincronizar: ${err.message}`),
  });

  const isSyncing = triggerOrgSync.isPending || triggerAllSync.isPending;

  function handleSync() {
    if (activeOrgId) {
      triggerOrgSync.mutate({ orgId: activeOrgId });
    } else {
      triggerAllSync.mutate();
    }
  }

  const { data: colaboradores } = trpc.colaboradores.list.useQuery(orgFilter);

  const colabOptions = useMemo(() => {
    if (!colaboradores) return [];
    const seen = new Set<string>();
    return colaboradores
      .filter((c: any) => {
        const nome = String(c.colaboradorNome ?? "");
        if (nome === "" || nome === "Colaborador Caixa") return false;
        if (seen.has(nome)) return false;
        seen.add(nome);
        return true;
      })
      .map((c: any) => ({
        value: String(c.colaboradorNome),
        label: formatColabName(String(c.colaboradorNome ?? "")),
      }))
      .sort((a: any, b: any) => a.label.localeCompare(b.label));
  }, [colaboradores]);

  const colaboradorFilter = selectedColab !== "__all__" ? { colaboradorNome: selectedColab } : {};

  const { data: kpis, isLoading: loadingKpis } = trpc.dashboard.kpis.useQuery({
    dataInicio: dates.inicio,
    dataFim: dates.fim,
    ...orgFilter,
    ...colaboradorFilter,
  });

  const { data: diario, isLoading: loadingDiario } = trpc.dashboard.diario.useQuery({
    dataInicio: dates.inicio,
    dataFim: dates.fim,
    ...orgFilter,
    ...colaboradorFilter,
  });

  // Ranking completo com todos os KPIs por colaborador
  const { data: rankingCompleto, isLoading: loadingRanking } = trpc.dashboard.rankingCompleto.useQuery({
    dataInicio: dates.inicio,
    dataFim: dates.fim,
    ...orgFilter,
  });

  const { data: clienteStats } = trpc.clientes.stats.useQuery(orgFilter);

  // Ranking da rede — para calcular a posição da unidade activa
  const { data: rankingRedeData, isLoading: loadingRankingRede } = trpc.dashboard.rankingRede.useQuery({
    dataInicio: dates.inicio,
    dataFim: dates.fim,
  });

  const rankingInfo = useMemo(() => {
    if (!rankingRedeData) return null;
    const units = rankingRedeData as any[];
    const sorted = [...units].sort((a, b) => Number(b.faturamento) - Number(a.faturamento));
    const total = sorted.length;
    if (!activeOrgId) {
      // Modo "todas as unidades": mostrar total de unidades activas
      return { pos: null, total, faturamento: null, orgNome: null };
    }
    const idx = sorted.findIndex((u: any) => u.orgId === activeOrgId);
    if (idx === -1) return { pos: null, total, faturamento: null, orgNome: null };
    const unit = sorted[idx];
    return {
      pos: idx + 1,
      total,
      faturamento: Number(unit.faturamento),
      orgNome: String(unit.orgNome ?? ""),
    };
  }, [rankingRedeData, activeOrgId]);

  // ─── Faturamento mensal 6 meses ──────────────────────────────────────────
  const { data: mensal6Meses, isLoading: loadingMensal6 } = trpc.dashboard.mensal6Meses.useQuery(
    activeOrgId ? { orgId: activeOrgId } : {}
  );

  const mensal6Data = useMemo(() => {
    if (!mensal6Meses) return [];
    return (mensal6Meses as any[]).map((m: any) => ({
      mes: m.mesLabel,
      Faturamento: Number(m.faturamento),
      Atendimentos: Number(m.atendimentos),
      "Ticket Médio": Number(m.ticketMedio),
    }));
  }, [mensal6Meses]);

  const chartData = useMemo(() => {
    if (!diario) return [];
    return diario.map((d: any) => {
      const raw: string = d.dia ?? "";
      const isoDate = raw.includes("/")
        ? `${raw.slice(6, 10)}-${raw.slice(3, 5)}-${raw.slice(0, 2)}`
        : raw;
      return {
        dia: format(new Date(isoDate + "T00:00:00"), "dd/MM", { locale: ptBR }),
        Faturamento: Number(d.faturamento),
        Atendimentos: Number(d.atendimentos),
      };
    });
  }, [diario]);

  // Filtra o ranking se um colaborador estiver seleccionado
  const rankingFiltrado = useMemo(() => {
    if (!rankingCompleto) return [];
    if (selectedColab !== "__all__") {
      return rankingCompleto.filter((r: any) => r.colaboradorNome === selectedColab);
    }
    return rankingCompleto;
  }, [rankingCompleto, selectedColab]);

  const selectedColabLabel = selectedColab === "__all__"
    ? "Todos os colaboradores"
    : colabOptions.find((c: any) => c.value === selectedColab)?.label ?? selectedColab;

  function handleExportExcel() {
    if (!rankingCompleto) return;
    const rows = (rankingCompleto as any[]).map((r: any, i: number) => ({
      "#": i + 1,
      "Colaborador": formatColabName(String(r.colaboradorNome ?? "")),
      "Faturamento (R$)": Number(r.faturamento).toFixed(2),
      "Atendimentos": Number(r.atendimentos),
      "Ticket Médio (R$)": Number(r.ticketMedio).toFixed(2),
      "Fat./Dia (R$)": Number(r.faturamentoPorDia).toFixed(2),
      "Dias Trabalhados": Number(r.diasTrabalhados),
      "Clientes Novos": Number(r.clientesNovos),
      "Extras (Qtd)": Number(r.extrasQtd),
      "Extras (R$)": Number(r.extrasValor).toFixed(2),
    }));
    const periodo = period === "custom" ? `${customStart}_${customEnd}` : period;
    exportToExcel(rows, `dashboard_${periodo}`, "Desempenho por Colaborador");
  }

  function handleExportPdf() {
    if (!rankingCompleto) return;
    const rows = (rankingCompleto as any[]).map((r: any, i: number) => ({
      pos: i + 1,
      nome: formatColabName(String(r.colaboradorNome ?? "")),
      fat: formatCurrency(Number(r.faturamento)),
      atend: Number(r.atendimentos),
      ticket: formatCurrency(Number(r.ticketMedio)),
      fatDia: formatCurrency(Number(r.faturamentoPorDia)),
      dias: Number(r.diasTrabalhados),
    }));
    const periodo = period === "custom" ? `${customStart} a ${customEnd}` : PERIODS.find(p => p.value === period)?.label ?? period;
    exportToPdf(
      "Dashboard — Desempenho por Colaborador",
      `Período: ${periodo} | Unidade: ${activeOrgId ? "Seleccionada" : "Todas"}`,
      [
        { header: "#", dataKey: "pos" },
        { header: "Colaborador", dataKey: "nome" },
        { header: "Faturamento", dataKey: "fat" },
        { header: "Atendimentos", dataKey: "atend" },
        { header: "Ticket Médio", dataKey: "ticket" },
        { header: "Fat./Dia", dataKey: "fatDia" },
        { header: "Dias Trab.", dataKey: "dias" },
      ],
      rows,
      `dashboard_${period === "custom" ? customStart + "_" + customEnd : period}`
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle={
          selectedColab !== "__all__"
            ? `Desempenho individual · ${selectedColabLabel}`
            : "Visão geral do desempenho da barbearia"
        }
        icon={<LayoutDashboard className="h-5 w-5" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs gap-1.5 border-primary/40 text-primary hover:bg-primary/10 whitespace-nowrap"
              onClick={handleSync}
              disabled={isSyncing}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? "Sincronizando..." : (activeOrgId ? "Sincronizar" : "Sincronizar tudo")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs gap-1.5 whitespace-nowrap"
              onClick={handleExportExcel}
              disabled={!rankingCompleto}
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
              disabled={!rankingCompleto}
              title="Exportar PDF"
            >
              <FileText className="h-3.5 w-3.5" />
              PDF
            </Button>
            <Select value={selectedColab} onValueChange={setSelectedColab}>
              <SelectTrigger className="w-40 sm:w-52 h-8 text-sm">
                <User className="h-3.5 w-3.5 mr-1.5 text-muted-foreground shrink-0" />
                <SelectValue placeholder="Todos os colaboradores" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todos os colaboradores</SelectItem>
                {colabOptions.map((c: any) => (
                  <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger className="w-36 sm:w-44 h-8 text-sm">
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

      {/* Badge de filtro activo */}
      {selectedColab !== "__all__" && (
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs border-primary/40 text-primary bg-primary/5 px-3 py-1">
            <User className="h-3 w-3 mr-1.5" />
            {selectedColabLabel}
          </Badge>
          <button
            onClick={() => setSelectedColab("__all__")}
            className="text-xs text-muted-foreground hover:text-foreground underline"
          >
            Limpar filtro
          </button>
        </div>
      )}

      {/* Linha 1: 5 KPIs principais */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="flex flex-col gap-2">
          <KpiCard
            title="Faturamento"
            value={kpis ? formatCurrency(Number(kpis.faturamento)) : "—"}
            icon={<DollarSign className="h-4 w-4" />}
            iconColor="text-green-500"
            subtitle="Total do período"
            loading={loadingKpis}
          />
          <Button
            variant="outline"
            size="sm"
            className="w-full text-xs h-7 bg-transparent"
            onClick={() => navigate(`/faturamento?inicio=${dates.inicio}&fim=${dates.fim}`)}
          >
            Detalhar <ArrowUpRight className="h-3 w-3 ml-1" />
          </Button>
        </div>

        <KpiCard
          title="Atendimentos"
          value={kpis ? Number(kpis.atendimentos).toLocaleString("pt-BR") : "—"}
          icon={<Scissors className="h-4 w-4" />}
          iconColor="text-blue-500"
          subtitle="Vendas únicas"
          loading={loadingKpis}
        />

        <KpiCard
          title="Ticket Médio"
          value={kpis ? formatCurrency(Number(kpis.ticketMedio)) : "—"}
          icon={<TrendingUp className="h-4 w-4" />}
          iconColor="text-purple-500"
          subtitle="Fat. / Atendimentos"
          loading={loadingKpis}
        />

        <KpiCard
          title="Clientes"
          value={kpis ? Number(kpis.clientesUnicos).toLocaleString("pt-BR") : "—"}
          icon={<Users className="h-4 w-4" />}
          iconColor="text-orange-500"
          subtitle="Clientes únicos"
          loading={loadingKpis}
        />

        <KpiCard
          title="Clientes Novos"
          value={kpis ? Number(kpis.clientesNovos).toLocaleString("pt-BR") : "—"}
          icon={<UserPlus className="h-4 w-4" />}
          iconColor="text-cyan-500"
          subtitle="Primeira visita"
          loading={loadingKpis}
        />
      </div>

      {/* Card de posição no Ranking de Rede */}
      {selectedColab === "__all__" && (
        <button
          onClick={() => navigate("/ranking-rede")}
          className="w-full text-left group"
          title="Ver Ranking de Rede"
        >
          <div className="bg-card border border-border rounded-xl p-4 flex items-center gap-4 hover:border-primary/50 hover:bg-primary/5 transition-all">
            {/* Ícone / posição */}
            <div className="shrink-0">
              {loadingRankingRede ? (
                <div className="w-14 h-14 rounded-full bg-muted/30 animate-pulse" />
              ) : rankingInfo?.pos === 1 ? (
                <span className="text-5xl leading-none select-none">🥇</span>
              ) : rankingInfo?.pos === 2 ? (
                <span className="text-5xl leading-none select-none">🥈</span>
              ) : rankingInfo?.pos === 3 ? (
                <span className="text-5xl leading-none select-none">🥉</span>
              ) : rankingInfo?.pos ? (
                <div className="w-14 h-14 rounded-full bg-primary/10 border-2 border-primary/30 flex items-center justify-center">
                  <span className="text-xl font-black text-primary">{rankingInfo.pos}º</span>
                </div>
              ) : (
                <div className="w-14 h-14 rounded-full bg-muted/20 border border-border flex items-center justify-center">
                  <Trophy className="h-6 w-6 text-muted-foreground" />
                </div>
              )}
            </div>

            {/* Texto */}
            <div className="flex-1 min-w-0">
              {loadingRankingRede ? (
                <div className="space-y-2">
                  <div className="h-5 w-40 bg-muted/30 rounded animate-pulse" />
                  <div className="h-3 w-24 bg-muted/20 rounded animate-pulse" />
                </div>
              ) : activeOrgId && rankingInfo?.pos ? (
                <>
                  <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">Posição no Ranking de Rede</p>
                  <p className="text-lg font-bold text-foreground leading-tight">
                    {rankingInfo.pos}º lugar
                    <span className="text-xs font-normal text-muted-foreground ml-1.5">de {rankingInfo.total} unidades</span>
                  </p>
                  {rankingInfo.faturamento !== null && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Faturamento: <span className="text-primary font-semibold">{formatCurrency(rankingInfo.faturamento)}</span>
                      <span className="ml-2 text-[10px]">no período seleccionado</span>
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">Ranking de Rede</p>
                  <p className="text-lg font-bold text-foreground leading-tight">
                    {rankingInfo?.total ?? 0} unidades activas
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">Seleccione uma unidade para ver a sua posição</p>
                </>
              )}
            </div>

            {/* Seta de navegação */}
            <div className="shrink-0 text-muted-foreground group-hover:text-primary transition-colors">
              <ArrowUpRight className="h-5 w-5" />
            </div>
          </div>
        </button>
      )}

      {/* Linha 2: 5 KPIs operacionais */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <KpiCard
          title="Extras (Qtd)"
          value={kpis ? Number(kpis.extrasQtd).toLocaleString("pt-BR") : "—"}
          icon={<Gift className="h-4 w-4" />}
          iconColor="text-pink-500"
          subtitle="Serviços adicionais"
          loading={loadingKpis}
        />

        <KpiCard
          title="Extras (R$)"
          value={kpis ? formatCurrency(Number(kpis.extrasValor)) : "—"}
          icon={<Briefcase className="h-4 w-4" />}
          iconColor="text-amber-500"
          subtitle="Valor dos extras"
          loading={loadingKpis}
        />

        <KpiCard
          title="Serviços Totais"
          value={kpis ? Number(kpis.servicosTotais).toLocaleString("pt-BR") : "—"}
          icon={<Scissors className="h-4 w-4" />}
          iconColor="text-indigo-500"
          subtitle="Cortes + barba + extras"
          loading={loadingKpis}
        />

        <KpiCard
          title="Dias Trabalhados"
          value={kpis ? Number(kpis.diasTrabalhados).toLocaleString("pt-BR") : "—"}
          icon={<Calendar className="h-4 w-4" />}
          iconColor="text-emerald-500"
          subtitle="Dias com movimento"
          loading={loadingKpis}
        />

        <KpiCard
          title="Fat./Dia Trabalhado"
          value={kpis ? formatCurrency(Number(kpis.fatPorDia)) : "—"}
          icon={<TrendingUp className="h-4 w-4" />}
          iconColor="text-primary"
          subtitle="Média por dia de trabalho"
          loading={loadingKpis}
        />
      </div>

      {/* Clientes Stats (apenas quando "Todos") */}
      {selectedColab === "__all__" && clienteStats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-card border border-border rounded-lg p-3 text-center">
            <p className="text-2xl font-bold text-foreground">{clienteStats.total}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Total Clientes</p>
          </div>
          <div className="bg-card border border-[oklch(0.6_0.18_160/0.3)] rounded-lg p-3 text-center">
            <p className="text-2xl font-bold text-[oklch(0.6_0.18_160)]">{clienteStats.ativos}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Ativos</p>
          </div>
          <div className="bg-card border border-[oklch(0.72_0.13_78/0.3)] rounded-lg p-3 text-center">
            <p className="text-2xl font-bold text-primary">{clienteStats.emRisco}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Em Risco</p>
          </div>
          <div className="bg-card border border-[oklch(0.55_0.22_25/0.3)] rounded-lg p-3 text-center">
            <p className="text-2xl font-bold text-[oklch(0.55_0.22_25)]">{clienteStats.perdidos}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Perdidos</p>
          </div>
        </div>
      )}

      {/* Comparativo Mensal — últimos 6 meses */}
      <Card className="border-border shadow-vip">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Comparativo Mensal — Últimos 6 Meses
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loadingMensal6 ? (
            <div className="h-64 flex items-center justify-center">
              <div className="relative h-6 w-6">
                <div className="absolute inset-0 rounded-full border-2 border-primary/20" />
                <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" />
              </div>
            </div>
          ) : mensal6Data.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-muted-foreground text-sm">
              Nenhum dado disponível
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={mensal6Data} margin={{ top: 5, right: 10, bottom: 0, left: 0 }} barCategoryGap="20%" barGap={2}>
                <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.22 0.01 250)" vertical={false} />
                <XAxis dataKey="mes" tick={{ fontSize: 11, fill: "oklch(0.62 0 0)" }} tickLine={false} axisLine={false} />
                <YAxis yAxisId="fat" orientation="left" tick={{ fontSize: 10, fill: "oklch(0.62 0 0)" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${(v/1000).toFixed(0)}k`} />
                <YAxis yAxisId="atend" orientation="right" tick={{ fontSize: 10, fill: "oklch(0.62 0 0)" }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ background: "oklch(0.16 0.01 250)", border: "1px solid oklch(0.25 0.01 250)", borderRadius: "8px", fontSize: 12 }}
                  labelStyle={{ color: "oklch(0.62 0 0)", marginBottom: 4 }}
                  formatter={(value: any, name: string) => [
                    name === "Faturamento" ? formatCurrency(Number(value)) :
                    name === "Ticket Médio" ? formatCurrency(Number(value)) :
                    Number(value).toLocaleString("pt-BR"),
                    name
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Bar yAxisId="fat" dataKey="Faturamento" fill="oklch(0.72 0.13 78)" radius={[3, 3, 0, 0]} maxBarSize={40} />
                <Bar yAxisId="fat" dataKey="Ticket Médio" fill="oklch(0.6 0.18 220)" radius={[3, 3, 0, 0]} maxBarSize={40} />
                <Bar yAxisId="atend" dataKey="Atendimentos" fill="oklch(0.6 0.18 160)" radius={[3, 3, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Faturamento Diário */}
      <Card className="border-border shadow-vip">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Faturamento Diário
            {selectedColab !== "__all__" && (
              <span className="ml-2 text-primary normal-case font-normal">· {selectedColabLabel}</span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loadingDiario ? (
            <div className="h-64 flex items-center justify-center">
              <div className="relative h-6 w-6">
                <div className="absolute inset-0 rounded-full border-2 border-primary/20" />
                <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" />
              </div>
            </div>
          ) : chartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-muted-foreground text-sm">
              Nenhum dado para o período selecionado
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={chartData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="goldGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="oklch(0.72 0.13 78)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="oklch(0.72 0.13 78)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.22 0.01 250)" />
                <XAxis dataKey="dia" tick={{ fontSize: 11, fill: "oklch(0.62 0 0)" }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "oklch(0.62 0 0)" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${(v/1000).toFixed(0)}k`} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="Faturamento" stroke="oklch(0.72 0.13 78)" strokeWidth={2} fill="url(#goldGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* ─── Desempenho por Barbeiro ──────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Desempenho por Barbeiro</h2>
          </div>
          {!loadingRanking && rankingFiltrado.length > 0 && (
            <span className="text-[11px] text-muted-foreground">
              {rankingFiltrado.length} colaborador{rankingFiltrado.length !== 1 ? "es" : ""}
            </span>
          )}
        </div>

        {loadingRanking ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="bg-card border border-border rounded-xl p-4 space-y-3 animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-muted/40" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3.5 bg-muted/40 rounded w-2/3" />
                    <div className="h-3 bg-muted/30 rounded w-1/2" />
                  </div>
                </div>
                <div className="space-y-2 pt-2 border-t border-border/50">
                  {[1,2,3,4,5,6,7,8,9].map(j => (
                    <div key={j} className="flex justify-between">
                      <div className="h-3 bg-muted/30 rounded w-1/3" />
                      <div className="h-3 bg-muted/30 rounded w-1/4" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : rankingFiltrado.length === 0 ? (
          <div className="bg-card border border-border rounded-xl p-8 text-center text-muted-foreground text-sm">
            Nenhum dado para o período selecionado
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {rankingFiltrado.map((barber: BarberData, index: number) => {
              // Rank real baseado no índice no array completo (ordenado por faturamento)
              const realRank = selectedColab !== "__all__"
                ? (rankingCompleto?.findIndex((r: any) => r.colaboradorNome === barber.colaboradorNome) ?? 0) + 1
                : index + 1;
              return (
                <BarberCard
                  key={barber.colaboradorId}
                  barber={barber}
                  rank={realRank}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
