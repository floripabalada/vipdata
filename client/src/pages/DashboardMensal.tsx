import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useUnit } from "@/contexts/UnitContext";
import { KpiCard } from "@/components/KpiCard";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from "recharts";
import { BarChart3, DollarSign, Users, TrendingUp, Scissors } from "lucide-react";
import { format, startOfMonth, endOfMonth, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";

function getMonthOptions() {
  const opts = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = subMonths(now, i);
    opts.push({
      label: format(d, "MMMM yyyy", { locale: ptBR }),
      value: format(d, "yyyy-MM"),
    });
  }
  return opts;
}

function formatCurrency(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-card border border-border rounded-lg p-3 shadow-vip text-sm">
      <p className="text-muted-foreground mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.name} style={{ color: p.color }} className="font-medium">
          {p.name}: {p.name.includes("Faturamento") ? formatCurrency(p.value) : p.value}
        </p>
      ))}
    </div>
  );
};

export default function DashboardMensal() {
  const monthOptions = useMemo(() => getMonthOptions(), []);
  const [selectedMonth, setSelectedMonth] = useState(monthOptions[0].value);

  const [ano, mes] = selectedMonth.split("-");
  const dataInicio = `${ano}-${mes}-01`;
  const dataFim = format(endOfMonth(new Date(Number(ano), Number(mes) - 1, 1)), "yyyy-MM-dd");

  const { activeOrgId } = useUnit();
  const orgFilter = activeOrgId ? { orgId: activeOrgId } : {};
  const { data: kpis, isLoading: loadingKpis } = trpc.dashboard.kpis.useQuery({ dataInicio, dataFim, ...orgFilter });
  const { data: diario, isLoading: loadingDiario } = trpc.dashboard.diario.useQuery({ dataInicio, dataFim, ...orgFilter });
  const { data: porColaborador, isLoading: loadingColab } = trpc.dashboard.porColaborador.useQuery({ dataInicio, dataFim, ...orgFilter });

  const chartData = useMemo(() => {
    if (!diario) return [];
    return diario.map((d: any) => {
      const raw: string = d.dia ?? "";
      const isoDate = raw.includes("/")
        ? `${raw.slice(6, 10)}-${raw.slice(3, 5)}-${raw.slice(0, 2)}`
        : raw;
      return {
        dia: format(new Date(isoDate + "T00:00:00"), "dd/MM"),
        Faturamento: Number(d.faturamento),
        Atendimentos: Number(d.atendimentos),
      };
    });
  }, [diario]);

  const totalColaboradores = porColaborador?.length ?? 0;
  const topColaborador = porColaborador?.[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Mensal"
        subtitle="Análise detalhada de desempenho por mês"
        icon={<BarChart3 className="h-5 w-5" />}
        actions={
          <Select value={selectedMonth} onValueChange={setSelectedMonth}>
            <SelectTrigger className="w-48 h-8 text-sm capitalize">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {monthOptions.map(o => (
                <SelectItem key={o.value} value={o.value} className="capitalize">{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Faturamento Total" value={kpis ? formatCurrency(Number(kpis.faturamento)) : "—"} icon={<DollarSign className="h-4 w-4" />} variant="gold" loading={loadingKpis} />
        <KpiCard title="Atendimentos" value={kpis ? Number(kpis.atendimentos).toLocaleString("pt-BR") : "—"} icon={<Scissors className="h-4 w-4" />} variant="info" loading={loadingKpis} />
        <KpiCard title="Ticket Médio" value={kpis ? formatCurrency(Number(kpis.ticketMedio)) : "—"} icon={<TrendingUp className="h-4 w-4" />} variant="success" loading={loadingKpis} />
        <KpiCard title="Colaboradores Ativos" value={loadingColab ? "—" : totalColaboradores} icon={<Users className="h-4 w-4" />} loading={loadingColab} />
      </div>

      {/* Gráfico linha faturamento */}
      <Card className="border-border shadow-vip">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Evolução Diária do Faturamento
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loadingDiario ? (
            <div className="h-56 flex items-center justify-center">
              <div className="relative h-6 w-6"><div className="absolute inset-0 rounded-full border-2 border-primary/20" /><div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" /></div>
            </div>
          ) : chartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-muted-foreground text-sm">Sem dados para o mês selecionado</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={chartData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.22 0.01 250)" />
                <XAxis dataKey="dia" tick={{ fontSize: 11, fill: "oklch(0.62 0 0)" }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "oklch(0.62 0 0)" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${(v/1000).toFixed(0)}k`} />
                <Tooltip content={<CustomTooltip />} />
                <Line type="monotone" dataKey="Faturamento" stroke="oklch(0.72 0.13 78)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Tabela colaboradores */}
      <Card className="border-border shadow-vip">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Ranking de Colaboradores
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loadingColab ? (
            <div className="h-40 flex items-center justify-center">
              <div className="relative h-6 w-6"><div className="absolute inset-0 rounded-full border-2 border-primary/20" /><div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" /></div>
            </div>
          ) : !porColaborador?.length ? (
            <div className="py-10 text-center text-muted-foreground text-sm">Sem dados para o mês selecionado</div>
          ) : (
            <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border">
                  <TableHead className="text-xs text-muted-foreground w-8">#</TableHead>
                  <TableHead className="text-xs text-muted-foreground min-w-[150px]">Colaborador</TableHead>
                  <TableHead className="text-xs text-muted-foreground text-right min-w-[110px]">Faturamento</TableHead>
                  <TableHead className="text-xs text-muted-foreground text-right min-w-[100px]">Atendimentos</TableHead>
                  <TableHead className="text-xs text-muted-foreground text-right min-w-[110px]">Ticket Médio</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {porColaborador.map((c: any, i: number) => (
                  <TableRow key={c.colaboradorId ?? i} className="border-border hover:bg-muted/30">
                    <TableCell className="text-muted-foreground font-mono text-xs">{i + 1}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 rounded-full bg-primary/15 flex items-center justify-center text-primary text-xs font-bold">
                          {String(c.colaboradorNome ?? c.nome ?? "?")[0]?.toUpperCase()}
                        </div>
                        <span className="font-medium text-sm">{String(c.colaboradorNome ?? c.nome ?? `ID ${c.colaboradorId}`).replace(/_/g, " ")}</span>
                        {i === 0 && <Badge className="badge-warning text-xs px-1.5 py-0">Top</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-semibold text-primary text-sm">
                      {formatCurrency(Number(c.faturamento))}
                    </TableCell>
                    <TableCell className="text-right text-sm">{Number(c.atendimentos)}</TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground">
                      {formatCurrency(Number(c.ticketMedio))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
