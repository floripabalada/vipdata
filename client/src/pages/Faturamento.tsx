import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useUnit } from "@/contexts/UnitContext";
import { KpiCard } from "@/components/KpiCard";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from "recharts";
import { DollarSign, Plus, TrendingUp, Scissors } from "lucide-react";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { format, subDays, startOfMonth, endOfMonth, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { DateRangePicker } from "@/components/DateRangePicker";

const PERIODS = [
  { label: "Últimos 7 dias", value: "7d" },
  { label: "Últimos 30 dias", value: "30d" },
  { label: "Este mês", value: "month" },
  { label: "Mês passado", value: "last_month" },
  { label: "Personalizado", value: "custom" },
];

function getPeriodDates(period: string, customStart?: string, customEnd?: string) {
  const today = new Date();
  const fmt = (d: Date) => format(d, "yyyy-MM-dd");
  switch (period) {
    case "7d": return { inicio: fmt(subDays(today, 6)), fim: fmt(today) };
    case "30d": return { inicio: fmt(subDays(today, 29)), fim: fmt(today) };
    case "month": return { inicio: fmt(startOfMonth(today)), fim: fmt(endOfMonth(today)) };
    case "last_month": {
      const lm = subMonths(today, 1);
      return { inicio: fmt(startOfMonth(lm)), fim: fmt(endOfMonth(lm)) };
    }
    case "custom": return { inicio: customStart ?? fmt(startOfMonth(today)), fim: customEnd ?? fmt(today) };
    default: return { inicio: fmt(subDays(today, 29)), fim: fmt(today) };
  }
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
          {p.name}: {p.name === "Faturamento" ? formatCurrency(p.value) : p.value}
        </p>
      ))}
    </div>
  );
};

function NovaVendaDialog({ open, onClose, onSuccess, colaboradores, servicos }: { open: boolean; onClose: () => void; onSuccess: () => void; colaboradores: any[]; servicos: any[] }) {
  const { register, handleSubmit, reset } = useForm<{ colaboradorId: string; servicoId: string; valor: string; dataVenda: string; observacao: string }>();
  const criar = trpc.vendas.create.useMutation({
    onSuccess: () => { toast.success("Venda registrada!"); reset(); onSuccess(); onClose(); },
    onError: () => toast.error("Erro ao registrar venda"),
  });
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Registrar Venda</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(d => criar.mutate({ servicoId: d.servicoId ? Number(d.servicoId) : undefined, valor: d.valor, dataVenda: d.dataVenda, observacao: d.observacao }))} className="space-y-4">
          <div>
            <Label>Colaborador</Label>
            <select {...register("colaboradorId")} className="w-full mt-1 h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Selecione...</option>
              {colaboradores.map((c: any) => <option key={c.id} value={c.id}>{String(c.colaboradorNome ?? c.nome ?? "").replace(/_/g, " ")}</option>)}
            </select>
          </div>
          <div>
            <Label>Serviço</Label>
            <select {...register("servicoId")} className="w-full mt-1 h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Selecione...</option>
              {servicos.map((s: any) => <option key={s.id} value={s.id}>{s.produto ?? s.nome ?? "Serviço"}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Valor (R$) *</Label>
              <Input {...register("valor", { required: true })} type="number" step="0.01" placeholder="0.00" className="mt-1" />
            </div>
            <div>
              <Label>Data *</Label>
              <Input {...register("dataVenda", { required: true })} type="date" className="mt-1" defaultValue={format(new Date(), "yyyy-MM-dd")} />
            </div>
          </div>
          <div>
            <Label>Observação</Label>
            <Input {...register("observacao")} placeholder="Opcional..." className="mt-1" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={criar.isPending}>{criar.isPending ? "Salvando..." : "Registrar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Faturamento() {
  const today = new Date();
  const [period, setPeriod] = useState("30d");
  const [customStart, setCustomStart] = useState(format(startOfMonth(today), "yyyy-MM-dd"));
  const [customEnd, setCustomEnd] = useState(format(today, "yyyy-MM-dd"));
  const [novaVendaOpen, setNovaVendaOpen] = useState(false);
  const dates = useMemo(() => getPeriodDates(period, customStart, customEnd), [period, customStart, customEnd]);

  const { activeOrgId } = useUnit();
  const orgFilter = activeOrgId ? { orgId: activeOrgId } : {};
  const { data: kpis, isLoading: loadingKpis, refetch: refetchKpis } = trpc.dashboard.kpis.useQuery({ dataInicio: dates.inicio, dataFim: dates.fim, ...orgFilter });
  const { data: diario, isLoading: loadingDiario, refetch: refetchDiario } = trpc.dashboard.diario.useQuery({ dataInicio: dates.inicio, dataFim: dates.fim, ...orgFilter });
  const { data: porColaborador, refetch: refetchColab } = trpc.dashboard.porColaborador.useQuery({ dataInicio: dates.inicio, dataFim: dates.fim, ...orgFilter });
  const { data: vendas, isLoading: loadingVendas, refetch: refetchVendas } = trpc.vendas.list.useQuery({ dataInicio: dates.inicio, dataFim: dates.fim, ...orgFilter });
  const { data: colaboradores } = trpc.colaboradores.list.useQuery({ ativo: true, ...orgFilter });
  const { data: servicos } = trpc.servicos.list.useQuery({ ativo: true, ...orgFilter });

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

  const handleSuccess = () => { refetchKpis(); refetchDiario(); refetchColab(); refetchVendas(); };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Faturamento"
        subtitle="Análise detalhada de receitas e atendimentos"
        icon={<DollarSign className="h-5 w-5" />}
        actions={
          <div className="flex gap-2">
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger className="w-40 h-8 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIODS.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
              </SelectContent>
            </Select>
            {period === "custom" && (
              <DateRangePicker
                startDate={customStart}
                endDate={customEnd}
                onChange={(s, e) => { setCustomStart(s); setCustomEnd(e); }}
              />
            )}
            <Button size="sm" onClick={() => setNovaVendaOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Nova Venda
            </Button>
          </div>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <KpiCard title="Faturamento" value={kpis ? formatCurrency(Number(kpis.faturamento)) : "—"} icon={<DollarSign className="h-4 w-4" />} variant="gold" loading={loadingKpis} />
        <KpiCard title="Atendimentos" value={kpis ? Number(kpis.atendimentos).toLocaleString("pt-BR") : "—"} icon={<Scissors className="h-4 w-4" />} variant="info" loading={loadingKpis} />
        <KpiCard title="Ticket Médio" value={kpis ? formatCurrency(Number(kpis.ticketMedio)) : "—"} icon={<TrendingUp className="h-4 w-4" />} variant="success" loading={loadingKpis} />
      </div>

      {/* Gráfico */}
      <Card className="border-border shadow-vip">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Faturamento Diário</CardTitle>
        </CardHeader>
        <CardContent>
          {loadingDiario ? (
            <div className="h-56 flex items-center justify-center"><div className="relative h-6 w-6"><div className="absolute inset-0 rounded-full border-2 border-primary/20" /><div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" /></div></div>
          ) : chartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-muted-foreground text-sm">Sem dados para o período</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={chartData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="goldGrad2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="oklch(0.72 0.13 78)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="oklch(0.72 0.13 78)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.22 0.01 250)" />
                <XAxis dataKey="dia" tick={{ fontSize: 11, fill: "oklch(0.62 0 0)" }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "oklch(0.62 0 0)" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${(v/1000).toFixed(0)}k`} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="Faturamento" stroke="oklch(0.72 0.13 78)" strokeWidth={2} fill="url(#goldGrad2)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Por colaborador */}
      {porColaborador && porColaborador.length > 0 && (
        <Card className="border-border shadow-vip">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Por Colaborador</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border">
                  <TableHead className="text-xs text-muted-foreground min-w-[150px]">Colaborador</TableHead>
                  <TableHead className="text-xs text-muted-foreground text-right min-w-[110px]">Faturamento</TableHead>
                  <TableHead className="text-xs text-muted-foreground text-right min-w-[100px]">Atendimentos</TableHead>
                  <TableHead className="text-xs text-muted-foreground text-right min-w-[110px]">Ticket Médio</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {porColaborador.map((c: any, i: number) => (
                  <TableRow key={c.colaboradorId ?? i} className="border-border hover:bg-muted/30">
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 rounded-full bg-primary/15 flex items-center justify-center text-primary text-xs font-bold">
                          {String(c.colaboradorNome ?? c.nome ?? "?")[0]?.toUpperCase()}
                        </div>
                        <span className="font-medium text-sm">{String(c.colaboradorNome ?? c.nome ?? `ID ${c.colaboradorId}`).replace(/_/g, " ")}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-semibold text-primary text-sm">{formatCurrency(Number(c.faturamento))}</TableCell>
                    <TableCell className="text-right text-sm">{Number(c.atendimentos)}</TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground">{formatCurrency(Number(c.ticketMedio))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Últimas vendas */}
      <Card className="border-border shadow-vip">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Últimas Vendas</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loadingVendas ? (
            <div className="h-32 flex items-center justify-center"><div className="relative h-6 w-6"><div className="absolute inset-0 rounded-full border-2 border-primary/20" /><div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" /></div></div>
          ) : !vendas?.length ? (
            <div className="py-8 text-center text-muted-foreground text-sm">Nenhuma venda no período</div>
          ) : (
            <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border">
                  <TableHead className="text-xs text-muted-foreground min-w-[90px]">Data</TableHead>
                  <TableHead className="text-xs text-muted-foreground min-w-[130px]">Colaborador</TableHead>
                  <TableHead className="text-xs text-muted-foreground text-right min-w-[90px]">Valor</TableHead>
                  <TableHead className="text-xs text-muted-foreground min-w-[120px]">Observação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vendas.slice(0, 20).map((v: any) => (
                  <TableRow key={v.id} className="border-border hover:bg-muted/30">
                    <TableCell className="text-sm text-muted-foreground">{v.vendaDataText ?? (v.dataVenda ? new Date(v.dataVenda).toLocaleDateString("pt-BR") : "—")}</TableCell>
                    <TableCell className="text-sm">{String(v.colaboradorNome ?? v.colaboradorId ?? "—").replace(/_/g, " ")}</TableCell>
                    <TableCell className="text-right text-sm font-semibold text-primary">{formatCurrency(Number(v.valorLiquido ?? v.valorBruto ?? v.valor ?? 0))}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{v.produto ?? v.observacao ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <NovaVendaDialog open={novaVendaOpen} onClose={() => setNovaVendaOpen(false)} onSuccess={handleSuccess} colaboradores={colaboradores ?? []} servicos={servicos ?? []} />
    </div>
  );
}
