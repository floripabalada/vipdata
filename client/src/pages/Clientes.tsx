import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useUnit } from "@/contexts/UnitContext";
import { KpiCard } from "@/components/KpiCard";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/EmptyState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from "recharts";
import { Users, Search, Plus, TrendingDown, TrendingUp, AlertTriangle, UserX } from "lucide-react";
import { toast } from "sonner";
import { useForm } from "react-hook-form";

const STATUS_LABELS: Record<string, { label: string; className: string }> = {
  ativo: { label: "Ativo", className: "badge-success" },
  em_risco: { label: "Em Risco", className: "badge-warning" },
  perdido: { label: "Perdido", className: "badge-danger" },
  novo: { label: "Novo", className: "badge-info" },
};

const PIE_COLORS = [
  "oklch(0.6 0.18 160)",
  "oklch(0.72 0.13 78)",
  "oklch(0.55 0.22 25)",
  "oklch(0.6 0.18 220)",
];

function NovoClienteDialog({ open, onClose, onSuccess }: { open: boolean; onClose: () => void; onSuccess: () => void }) {
  const { register, handleSubmit, reset, formState: { errors } } = useForm<{ nome: string; telefone: string; email: string }>();
  const criar = trpc.clientes.create.useMutation({
    onSuccess: () => { toast.success("Cliente criado!"); reset(); onSuccess(); onClose(); },
    onError: () => toast.error("Erro ao criar cliente"),
  });
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Novo Cliente</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(d => criar.mutate(d))} className="space-y-4">
          <div>
            <Label>Nome *</Label>
            <Input {...register("nome", { required: true })} placeholder="Nome completo" className="mt-1" />
            {errors.nome && <p className="text-xs text-destructive mt-1">Obrigatório</p>}
          </div>
          <div>
            <Label>Telefone</Label>
            <Input {...register("telefone")} placeholder="(47) 99999-9999" className="mt-1" />
          </div>
          <div>
            <Label>E-mail</Label>
            <Input {...register("email")} type="email" placeholder="email@exemplo.com" className="mt-1" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={criar.isPending}>
              {criar.isPending ? "Salvando..." : "Criar Cliente"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Clientes() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [novoOpen, setNovoOpen] = useState(false);

  const { activeOrgId } = useUnit();
  const orgFilter = activeOrgId ? { orgId: activeOrgId } : {};
  const { data: stats, refetch: refetchStats } = trpc.clientes.stats.useQuery(orgFilter);
  const { data: lista, isLoading, refetch } = trpc.clientes.list.useQuery({
    search: search || undefined,
    status: statusFilter !== "all" ? statusFilter : undefined,
    ...orgFilter,
  });

  const pieData = stats ? [
    { name: "Ativos", value: stats.ativos },
    { name: "Em Risco", value: stats.emRisco },
    { name: "Perdidos", value: stats.perdidos },
    { name: "Novos", value: stats.novos },
  ].filter(d => d.value > 0) : [];

  const handleSuccess = () => { refetch(); refetchStats(); };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clientes"
        subtitle="Gestão e análise da base de clientes"
        icon={<Users className="h-5 w-5" />}
        actions={
          <Button size="sm" onClick={() => setNovoOpen(true)} className="gap-1.5">
            <Plus className="h-4 w-4" />
            Novo Cliente
          </Button>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Clientes" value={stats?.total ?? 0} icon={<Users className="h-4 w-4" />} loading={!stats} />
        <KpiCard title="Ativos" value={stats?.ativos ?? 0} icon={<TrendingUp className="h-4 w-4" />} variant="success" loading={!stats} />
        <KpiCard title="Em Risco" value={stats?.emRisco ?? 0} icon={<AlertTriangle className="h-4 w-4" />} variant="gold" loading={!stats} />
        <KpiCard title="Perdidos" value={stats?.perdidos ?? 0} icon={<UserX className="h-4 w-4" />} variant="danger" loading={!stats} />
      </div>

      <Tabs defaultValue="lista">
        <TabsList className="bg-muted/50">
          <TabsTrigger value="lista">Lista de Clientes</TabsTrigger>
          <TabsTrigger value="analise">Análise de Retenção</TabsTrigger>
        </TabsList>

        <TabsContent value="lista" className="mt-4 space-y-4">
          {/* Filtros */}
          <div className="flex gap-3 flex-wrap">
            <div className="relative flex-1 min-w-48">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome ou telefone..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-9 h-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-36 h-9">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="ativo">Ativos</SelectItem>
                <SelectItem value="em_risco">Em Risco</SelectItem>
                <SelectItem value="perdido">Perdidos</SelectItem>
                <SelectItem value="novo">Novos</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Tabela */}
          <Card className="border-border shadow-vip">
            <CardContent className="p-0">
              {isLoading ? (
                <div className="h-40 flex items-center justify-center">
                  <div className="relative h-6 w-6"><div className="absolute inset-0 rounded-full border-2 border-primary/20" /><div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" /></div>
                </div>
              ) : !lista?.length ? (
                <EmptyState icon={<Users className="h-8 w-8" />} title="Nenhum cliente encontrado" description="Adicione clientes ou ajuste os filtros." action={<Button size="sm" onClick={() => setNovoOpen(true)}>Adicionar Cliente</Button>} />
              ) : (
                <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border">
                      <TableHead className="text-xs text-muted-foreground min-w-[140px]">Nome</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[110px]">Telefone</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[90px]">Status</TableHead>
                      <TableHead className="text-xs text-muted-foreground text-right min-w-[70px]">Visitas</TableHead>
                      <TableHead className="text-xs text-muted-foreground text-right min-w-[110px]">Total Gasto</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[110px]">Última Visita</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lista.map((c: any) => {
                      const s = STATUS_LABELS[c.status] ?? STATUS_LABELS.novo;
                      return (
                        <TableRow key={c.clienteId ?? String(c.id)} className="border-border hover:bg-muted/30">
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="h-7 w-7 rounded-full bg-primary/15 flex items-center justify-center text-primary text-xs font-bold shrink-0">
                                {c.nome[0]?.toUpperCase()}
                              </div>
                              <span className="font-medium text-sm">{c.nome}</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">{c.telefone ?? "—"}</TableCell>
                          <TableCell>
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${s.className}`}>{s.label}</span>
                          </TableCell>
                          <TableCell className="text-right text-sm">{c.totalVisitas ?? 0}</TableCell>
                          <TableCell className="text-right text-sm font-medium text-primary">
                            {c.totalGasto ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(c.totalGasto)) : "—"}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {c.ultimaVisita ? new Date(c.ultimaVisita).toLocaleDateString("pt-BR") : "—"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analise" className="mt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Distribuição por status */}
            <Card className="border-border shadow-vip">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  Distribuição por Status
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!stats || pieData.length === 0 ? (
                  <div className="h-48 flex items-center justify-center text-muted-foreground text-sm">Sem dados</div>
                ) : (
                  <div className="flex items-center gap-4">
                    <ResponsiveContainer width="50%" height={160}>
                      <PieChart>
                        <Pie data={pieData} cx="50%" cy="50%" innerRadius={40} outerRadius={70} dataKey="value" paddingAngle={2}>
                          {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                        </Pie>
                        <Tooltip formatter={(v: any) => [v, ""]} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="space-y-2 flex-1">
                      {pieData.map((d, i) => (
                        <div key={d.name} className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2">
                            <div className="h-2.5 w-2.5 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                            <span className="text-muted-foreground">{d.name}</span>
                          </div>
                          <span className="font-semibold">{d.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Taxa de Retenção */}
            <Card className="border-border shadow-vip">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  Análise de Retenção
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {stats ? (
                  <>
                    <div className="space-y-3">
                      <div>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="text-muted-foreground">Taxa de Retenção</span>
                          <span className="font-semibold text-[oklch(0.6_0.18_160)]">
                            {stats.total > 0 ? ((stats.ativos / stats.total) * 100).toFixed(1) : 0}%
                          </span>
                        </div>
                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                          <div className="h-full bg-[oklch(0.6_0.18_160)] rounded-full" style={{ width: `${stats.total > 0 ? (stats.ativos / stats.total) * 100 : 0}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="text-muted-foreground">Taxa de Churn</span>
                          <span className="font-semibold text-[oklch(0.55_0.22_25)]">
                            {stats.total > 0 ? ((stats.perdidos / stats.total) * 100).toFixed(1) : 0}%
                          </span>
                        </div>
                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                          <div className="h-full bg-[oklch(0.55_0.22_25)] rounded-full" style={{ width: `${stats.total > 0 ? (stats.perdidos / stats.total) * 100 : 0}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="text-muted-foreground">Em Risco</span>
                          <span className="font-semibold text-primary">
                            {stats.total > 0 ? ((stats.emRisco / stats.total) * 100).toFixed(1) : 0}%
                          </span>
                        </div>
                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                          <div className="h-full bg-primary rounded-full" style={{ width: `${stats.total > 0 ? (stats.emRisco / stats.total) * 100 : 0}%` }} />
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground pt-2 border-t border-border">
                      Base total: <strong>{stats.total}</strong> clientes cadastrados
                    </p>
                  </>
                ) : (
                  <div className="h-40 flex items-center justify-center text-muted-foreground text-sm">Sem dados</div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <NovoClienteDialog open={novoOpen} onClose={() => setNovoOpen(false)} onSuccess={handleSuccess} />
    </div>
  );
}
