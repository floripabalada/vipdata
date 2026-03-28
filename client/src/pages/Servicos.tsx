import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useUnit } from "@/contexts/UnitContext";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Package, TrendingUp, DollarSign, Scissors } from "lucide-react";
import { KpiCard } from "@/components/KpiCard";
import { format, startOfMonth, endOfMonth, subMonths } from "date-fns";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ptBR } from "date-fns/locale";

function formatCurrency(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);
}

function getMonthOptions() {
  const opts = [];
  const now = new Date();
  for (let i = 0; i < 6; i++) {
    const d = subMonths(now, i);
    opts.push({ label: format(d, "MMMM yyyy", { locale: ptBR }), value: format(d, "yyyy-MM") });
  }
  return opts;
}

export default function Servicos() {
  const monthOptions = useMemo(() => getMonthOptions(), []);
  const [selectedMonth, setSelectedMonth] = useState(monthOptions[0].value);

  const [ano, mes] = selectedMonth.split("-");
  const dataInicio = `${ano}-${mes}-01`;
  const dataFim = format(endOfMonth(new Date(Number(ano), Number(mes) - 1, 1)), "yyyy-MM-dd");

  const { activeOrgId } = useUnit();
  const orgFilter = activeOrgId ? { orgId: activeOrgId } : {};
  // Dados reais: dimensão de produtos (acumulado total)
  const { data: dimensao, isLoading: loadingDim } = trpc.servicos.list.useQuery(orgFilter);
  // Dados por período (mês seleccionado)
  const { data: comStats, isLoading: loadingStats } = trpc.servicos.comStats.useQuery({ dataInicio, dataFim, ...orgFilter });

  const totalServicos = dimensao?.length ?? 0;
  const totalFaturamento = (comStats ?? []).reduce((s: number, r: any) => s + Number(r.faturamento), 0);
  const totalAtendimentos = (comStats ?? []).reduce((s: number, r: any) => s + Number(r.qtdVendas), 0);
  const ticketMedio = totalAtendimentos > 0 ? totalFaturamento / totalAtendimentos : 0;

  const chartData = useMemo(() => {
    if (!comStats) return [];
    return comStats.slice(0, 10).map((s: any) => ({
      nome: String(s.produto ?? "").length > 15 ? String(s.produto ?? "").slice(0, 15) + "…" : (s.produto ?? ""),
      Faturamento: Number(s.faturamento),
      Atendimentos: Number(s.qtdVendas),
    }));
  }, [comStats]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Serviços"
        subtitle="Análise de serviços e produtos por período"
        icon={<Package className="h-5 w-5" />}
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
        <KpiCard title="Total Serviços" value={totalServicos} icon={<Package className="h-4 w-4" />} loading={loadingDim} />
        <KpiCard title="Faturamento" value={formatCurrency(totalFaturamento)} icon={<DollarSign className="h-4 w-4" />} variant="gold" loading={loadingStats} />
        <KpiCard title="Atendimentos" value={totalAtendimentos.toLocaleString("pt-BR")} icon={<Scissors className="h-4 w-4" />} variant="info" loading={loadingStats} />
        <KpiCard title="Ticket Médio" value={formatCurrency(ticketMedio)} icon={<TrendingUp className="h-4 w-4" />} variant="success" loading={loadingStats} />
      </div>

      <Tabs defaultValue="periodo">
        <TabsList className="bg-muted/50">
          <TabsTrigger value="periodo">Por Período</TabsTrigger>
          <TabsTrigger value="catalogo">Catálogo Completo</TabsTrigger>
        </TabsList>

        {/* POR PERÍODO */}
        <TabsContent value="periodo" className="mt-4 space-y-4">
          {/* Gráfico */}
          <Card className="border-border shadow-vip">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Top 10 Serviços por Faturamento
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loadingStats ? (
                <div className="h-56 flex items-center justify-center">
                  <div className="relative h-6 w-6"><div className="absolute inset-0 rounded-full border-2 border-primary/20" /><div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" /></div>
                </div>
              ) : chartData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-muted-foreground text-sm">Sem dados para o período</div>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={chartData} margin={{ top: 5, right: 5, bottom: 40, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.22 0.01 250)" />
                    <XAxis dataKey="nome" tick={{ fontSize: 10, fill: "oklch(0.62 0 0)" }} tickLine={false} axisLine={false} angle={-30} textAnchor="end" />
                    <YAxis tick={{ fontSize: 11, fill: "oklch(0.62 0 0)" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${(v/1000).toFixed(0)}k`} />
                    <Tooltip formatter={(v: any, name: string) => [name === "Faturamento" ? formatCurrency(Number(v)) : v, name]} contentStyle={{ background: "oklch(0.15 0.01 250)", border: "1px solid oklch(0.25 0.01 250)", borderRadius: "8px" }} labelStyle={{ color: "oklch(0.62 0 0)" }} />
                    <Bar dataKey="Faturamento" fill="oklch(0.72 0.13 78)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          {/* Tabela por período */}
          <Card className="border-border shadow-vip">
            <CardContent className="p-0">
              {loadingStats ? (
                <div className="h-40 flex items-center justify-center">
                  <div className="relative h-6 w-6"><div className="absolute inset-0 rounded-full border-2 border-primary/20" /><div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" /></div>
                </div>
              ) : !comStats?.length ? (
                <div className="py-10 text-center text-muted-foreground text-sm">Sem dados para o período seleccionado</div>
              ) : (
                <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border">
                      <TableHead className="text-xs text-muted-foreground w-8">#</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[150px]">Serviço / Produto</TableHead>
                      <TableHead className="text-xs text-muted-foreground text-right min-w-[100px]">Atendimentos</TableHead>
                      <TableHead className="text-xs text-muted-foreground text-right min-w-[110px]">Faturamento</TableHead>
                      <TableHead className="text-xs text-muted-foreground text-right min-w-[110px]">Ticket Médio</TableHead>
                      <TableHead className="text-xs text-muted-foreground text-right min-w-[110px]">Clientes Únicos</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {comStats.map((s: any, i: number) => (
                      <TableRow key={s.produto ?? i} className="border-border hover:bg-muted/30">
                        <TableCell className="text-muted-foreground font-mono text-xs">{i + 1}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
                              <Scissors className="h-3.5 w-3.5" />
                            </div>
                            <span className="font-medium text-sm">{s.produto ?? "—"}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-sm">{Number(s.qtdVendas).toLocaleString("pt-BR")}</TableCell>
                        <TableCell className="text-right font-semibold text-primary text-sm">{formatCurrency(Number(s.faturamento))}</TableCell>
                        <TableCell className="text-right text-sm text-muted-foreground">{formatCurrency(Number(s.ticketMedio))}</TableCell>
                        <TableCell className="text-right text-sm text-muted-foreground">{Number(s.clientesUnicos).toLocaleString("pt-BR")}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* CATÁLOGO COMPLETO */}
        <TabsContent value="catalogo" className="mt-4">
          <Card className="border-border shadow-vip">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Todos os Serviços Sincronizados
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {loadingDim ? (
                <div className="h-40 flex items-center justify-center">
                  <div className="relative h-6 w-6"><div className="absolute inset-0 rounded-full border-2 border-primary/20" /><div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" /></div>
                </div>
              ) : !dimensao?.length ? (
                <div className="py-10 text-center text-muted-foreground text-sm">Nenhum serviço sincronizado. Execute a sincronização de dados primeiro.</div>
              ) : (
                <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border">
                      <TableHead className="text-xs text-muted-foreground min-w-[150px]">Serviço / Produto</TableHead>
                      <TableHead className="text-xs text-muted-foreground text-right min-w-[100px]">Total Vendas</TableHead>
                      <TableHead className="text-xs text-muted-foreground text-right min-w-[120px]">Faturamento Total</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[80px]">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dimensao.map((s: any) => (
                      <TableRow key={s.id} className="border-border hover:bg-muted/30">
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
                              <Scissors className="h-3.5 w-3.5" />
                            </div>
                            <span className="font-medium text-sm">{s.produto ?? s.nome ?? "—"}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-sm">{Number(s.totalVendas ?? 0).toLocaleString("pt-BR")}</TableCell>
                        <TableCell className="text-right font-semibold text-primary text-sm">{formatCurrency(Number(s.totalFaturamento ?? 0))}</TableCell>
                        <TableCell>
                          <Badge className={s.ativo ? "badge-success" : "badge-danger"}>
                            {s.ativo ? "Ativo" : "Inativo"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
