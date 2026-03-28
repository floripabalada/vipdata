import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useUnit } from "@/contexts/UnitContext";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from "recharts";
import {
  LayoutDashboard, DollarSign, Users, TrendingUp, Scissors, Calendar,
  UserPlus, Gift, Briefcase, ArrowUpRight, User
} from "lucide-react";
import { format, subDays, startOfMonth, endOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useLocation } from "wouter";

const PERIODS = [
  { label: "Hoje", value: "today" },
  { label: "Últimos 7 dias", value: "7d" },
  { label: "Últimos 30 dias", value: "30d" },
  { label: "Este mês", value: "month" },
];

function getPeriodDates(period: string) {
  const today = new Date();
  const fmt = (d: Date) => format(d, "yyyy-MM-dd");
  switch (period) {
    case "today": return { inicio: fmt(today), fim: fmt(today) };
    case "7d": return { inicio: fmt(subDays(today, 6)), fim: fmt(today) };
    case "30d": return { inicio: fmt(subDays(today, 29)), fim: fmt(today) };
    case "month": return { inicio: fmt(startOfMonth(today)), fim: fmt(endOfMonth(today)) };
    default: return { inicio: fmt(subDays(today, 29)), fim: fmt(today) };
  }
}

function formatCurrency(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
}

function formatCurrencyShort(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);
}

/** Formata nome do colaborador: substitui _ por espaço e capitaliza */
function formatColabName(name: string) {
  return name.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
}

/** Abreviação para o selector: primeiro nome */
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

// ─── KPI Card Component ────────────────────────────────────────────────────
interface KpiCardProps {
  title: string;
  value: string;
  icon: React.ReactNode;
  iconColor: string;
  subtitle?: string;
  loading?: boolean;
  onClick?: () => void;
}

function KpiCard({ title, value, icon, iconColor, subtitle, loading, onClick }: KpiCardProps) {
  return (
    <div
      className={`bg-card border border-border rounded-xl p-4 flex flex-col gap-2 ${onClick ? "cursor-pointer hover:border-primary/50 transition-colors" : ""}`}
      onClick={onClick}
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">{title}</span>
        <span className={iconColor}>{icon}</span>
      </div>
      {loading ? (
        <div className="h-8 w-24 bg-muted/30 rounded animate-pulse" />
      ) : (
        <span className="text-2xl font-bold text-foreground leading-tight">{value}</span>
      )}
      {subtitle && <span className="text-[10px] text-muted-foreground">{subtitle}</span>}
    </div>
  );
}

export default function Dashboard() {
  const [period, setPeriod] = useState("30d");
  const [selectedColab, setSelectedColab] = useState<string>("__all__");
  const dates = useMemo(() => getPeriodDates(period), [period]);
  const { activeOrgId } = useUnit();
  const orgFilter = activeOrgId ? { orgId: activeOrgId } : {};
  const [, navigate] = useLocation();

  // Lista de colaboradores para o selector
  const { data: colaboradores } = trpc.colaboradores.list.useQuery(orgFilter);

  // Colaboradores com vendas reais (filtra "Colaborador Caixa" e similares)
  const colabOptions = useMemo(() => {
    if (!colaboradores) return [];
    return colaboradores
      .filter((c: any) => {
        const nome = c.colaboradorNome ?? "";
        return nome !== "" && nome !== "Colaborador Caixa";
      })
      .map((c: any) => ({
        value: c.colaboradorNome as string,
        label: formatColabName(c.colaboradorNome ?? ""),
        short: shortColabName(c.colaboradorNome ?? ""),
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

  const { data: porColaborador, isLoading: loadingColab } = trpc.dashboard.porColaborador.useQuery({
    dataInicio: dates.inicio,
    dataFim: dates.fim,
    ...orgFilter,
  });

  const { data: clienteStats } = trpc.clientes.stats.useQuery(orgFilter);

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

  const colaboradorData = useMemo(() => {
    if (!porColaborador) return [];
    return porColaborador.slice(0, 8).map((c: any) => ({
      nome: shortColabName(String(c.colaboradorNome ?? `Colab ${c.colaboradorId}`)),
      Faturamento: Number(c.faturamento),
      Atendimentos: Number(c.atendimentos),
    }));
  }, [porColaborador]);

  const selectedColabLabel = selectedColab === "__all__"
    ? "Todos os colaboradores"
    : colabOptions.find((c: any) => c.value === selectedColab)?.label ?? selectedColab;

  const handleDrillFaturamento = () => {
    navigate(`/faturamento?inicio=${dates.inicio}&fim=${dates.fim}`);
  };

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
          <div className="flex items-center gap-2">
            {/* Selector de Colaborador */}
            <Select value={selectedColab} onValueChange={setSelectedColab}>
              <SelectTrigger className="w-52 h-8 text-sm">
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

            {/* Selector de Período */}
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
            onClick={handleDrillFaturamento}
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

      {/* Ranking Colaboradores (sempre visível, sem filtro de colaborador) */}
      <Card className="border-border shadow-vip">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Desempenho por Colaborador
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loadingColab ? (
            <div className="h-48 flex items-center justify-center">
              <div className="relative h-6 w-6">
                <div className="absolute inset-0 rounded-full border-2 border-primary/20" />
                <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" />
              </div>
            </div>
          ) : colaboradorData.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-muted-foreground text-sm">
              Nenhum dado para o período selecionado
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={Math.max(180, colaboradorData.length * 32)}>
              <BarChart data={colaboradorData} layout="vertical" margin={{ top: 0, right: 10, bottom: 0, left: 70 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.22 0.01 250)" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: "oklch(0.62 0 0)" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${(v/1000).toFixed(0)}k`} />
                <YAxis
                  type="category"
                  dataKey="nome"
                  tick={(props) => {
                    const { x, y, payload } = props;
                    const isSelected = selectedColab !== "__all__" &&
                      payload.value.toLowerCase().includes(selectedColab.replace(/_/g, " ").split(" ")[0].toLowerCase());
                    return (
                      <text x={x} y={y} dy={4} textAnchor="end" fontSize={11}
                        fill={isSelected ? "oklch(0.72 0.13 78)" : "oklch(0.62 0 0)"}
                        fontWeight={isSelected ? "600" : "400"}>
                        {payload.value}
                      </text>
                    );
                  }}
                  tickLine={false} axisLine={false} width={70}
                />
                <Tooltip content={<CustomTooltip />} />
                <Bar
                  dataKey="Faturamento"
                  radius={[0, 4, 4, 0]}
                  fill="oklch(0.72 0.13 78)"
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
