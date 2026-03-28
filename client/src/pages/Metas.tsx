import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useUnit } from "@/contexts/UnitContext";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Target, Plus, Trash2, Bell, TrendingUp, AlertTriangle, CheckCircle2, Edit } from "lucide-react";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";

function formatCurrency(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 }).format(v);
}

function getPeriodoLabel(periodo: string) {
  const [year, month] = periodo.split("-");
  const d = new Date(Number(year), Number(month) - 1, 1);
  return format(d, "MMMM yyyy", { locale: ptBR });
}

function getProgressColor(percent: number) {
  if (percent >= 100) return "bg-green-500";
  if (percent >= 80) return "bg-yellow-400";
  return "bg-red-500";
}

function getStatusBadge(percent: number) {
  if (percent >= 100) return <Badge className="bg-green-500/20 text-green-400 border-green-500/30 gap-1"><CheckCircle2 className="h-3 w-3" />Meta atingida</Badge>;
  if (percent >= 80) return <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30 gap-1"><TrendingUp className="h-3 w-3" />Em progresso</Badge>;
  return <Badge className="bg-red-500/20 text-red-400 border-red-500/30 gap-1"><AlertTriangle className="h-3 w-3" />Abaixo da meta</Badge>;
}

// Gera lista de períodos (mês actual + 11 meses anteriores + 3 meses futuros)
function getPeriodos() {
  const hoje = new Date();
  const periodos = [];
  for (let i = -11; i <= 3; i++) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() + i, 1);
    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    periodos.push({ value: val, label: format(d, "MMMM yyyy", { locale: ptBR }) });
  }
  return periodos.reverse();
}

export default function Metas() {

  const utils = trpc.useUtils();
  const { user } = useAuth();
  const { activeOrgId, activeOrg, isMaster } = useUnit();

  // Admin do sistema (role === 'admin') vê e gere todas as unidades.
  // Gestores (isMaster === false ou activeOrgId definido) vêem apenas a sua unidade.
  const isAdmin = user?.role === "admin";

  // Estado do modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMeta, setEditingMeta] = useState<any>(null);
  const [formOrgId, setFormOrgId] = useState<string>("");
  const [formPeriodo, setFormPeriodo] = useState(() => {
    const hoje = new Date();
    return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
  });
  const [formMeta, setFormMeta] = useState("");
  const [formAlerta, setFormAlerta] = useState("80");

  // Filtros de visualização
  const hoje = new Date();
  const periodoAtual = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
  const [filtroPeriodo, setFiltroPeriodo] = useState(periodoAtual);

  // Dados — se não é admin e há unidade activa, filtra pelo orgId da unidade
  const filtroOrgId = isAdmin ? undefined : (activeOrgId ?? undefined);

  const { data: orgsData } = trpc.orgs.list.useQuery();
  const { data: metasData, isLoading } = trpc.metas.list.useQuery(
    { periodo: filtroPeriodo || undefined, orgId: filtroOrgId },
    { refetchInterval: 60000 }
  );

  // Faturamento actual do mês para cada unidade
  const inicioMes = `${filtroPeriodo}-01`;
  const ultimoDia = new Date(
    Number(filtroPeriodo.split("-")[0]),
    Number(filtroPeriodo.split("-")[1]),
    0
  ).getDate();
  const fimMes = `${filtroPeriodo}-${String(ultimoDia).padStart(2, "0")}`;

  const { data: rankingRede } = trpc.dashboard.rankingRede.useQuery({
    dataInicio: inicioMes,
    dataFim: fimMes,
  });

  const faturamentoMap = useMemo(() => {
    if (!rankingRede) return new Map<number, number>();
    return new Map((rankingRede as any[]).map((r: any) => [r.orgId, Number(r.faturamento ?? 0)]));
  }, [rankingRede]);

  // Orgs disponíveis para criar metas:
  // Admin vê todas; gestor vê apenas a sua unidade activa
  const orgs = useMemo(() => {
    if (!orgsData) return [];
    const activas = (orgsData as any[]).filter((o: any) => o.status === "active");
    if (isAdmin) return activas;
    // Não-admin: mostra apenas a unidade activa (se houver)
    if (activeOrgId != null) return activas.filter((o: any) => o.id === activeOrgId);
    return activas;
  }, [orgsData, isAdmin, activeOrgId]);

  const orgMap = useMemo(() => new Map(orgs.map((o: any) => [o.id, o.nome])), [orgs]);

  const periodos = useMemo(() => getPeriodos(), []);

  // Mutations
  const upsertMeta = trpc.metas.upsert.useMutation({
    onSuccess: () => {
      utils.metas.list.invalidate();
      toast.success("Meta guardada com sucesso!");
      setModalOpen(false);
      resetForm();
    },
    onError: (e) => toast.error(`Erro ao guardar meta: ${e.message}`),
  });

  const deleteMeta = trpc.metas.delete.useMutation({
    onSuccess: () => {
      utils.metas.list.invalidate();
      toast.success("Meta removida.");
    },
    onError: (e) => toast.error(`Erro ao remover meta: ${e.message}`),
  });

  const verificarNotificacoes = trpc.metas.verificarENotificar.useMutation({
    onSuccess: (data) => {
      toast.success(`Verificação concluída: ${data.notificacoes} notificação(ões) enviada(s).`);
    },
    onError: (e) => toast.error(`Erro: ${e.message}`),
  });

  function resetForm() {
    setEditingMeta(null);
    setFormOrgId("");
    setFormPeriodo(periodoAtual);
    setFormMeta("");
    setFormAlerta("80");
  }

  function openCreate() {
    resetForm();
    // Pré-seleccionar a unidade activa para não-admins
    if (!isAdmin && activeOrgId != null) {
      setFormOrgId(String(activeOrgId));
    }
    setModalOpen(true);
  }

  function openEdit(meta: any) {
    setEditingMeta(meta);
    setFormOrgId(String(meta.orgId));
    setFormPeriodo(meta.periodo);
    setFormMeta(String(Number(meta.metaFaturamento)));
    setFormAlerta(String(meta.alertaAbaixoPercent ?? 80));
    setModalOpen(true);
  }

  function handleSubmit() {
    if (!formOrgId || !formPeriodo || !formMeta) {
      toast.error("Preencha todos os campos obrigatórios.");
      return;
    }
    const metaVal = parseFloat(formMeta.replace(",", "."));
    if (isNaN(metaVal) || metaVal <= 0) {
      toast.error("Valor de meta inválido.");
      return;
    }
    upsertMeta.mutate({
      orgId: Number(formOrgId),
      periodo: formPeriodo,
      metaFaturamento: metaVal,
      alertaAbaixoPercent: Number(formAlerta),
    });
  }

  const metasList = (metasData as any[]) ?? [];

  // Ordenar: unidades com meta primeiro, depois por percentual atingido (desc)
  const metasComProgresso = useMemo(() => {
    return metasList.map((m: any) => {
      const fatAtual = faturamentoMap.get(m.orgId) ?? 0;
      const metaVal = Number(m.metaFaturamento);
      const percent = metaVal > 0 ? Math.min((fatAtual / metaVal) * 100, 150) : 0;
      return { ...m, fatAtual, metaVal, percent };
    }).sort((a: any, b: any) => b.percent - a.percent);
  }, [metasList, faturamentoMap]);

  // Unidades sem meta no período seleccionado
  const orgIdsComMeta = new Set(metasList.map((m: any) => m.orgId));
  const orgsSemMeta = orgs.filter((o: any) => !orgIdsComMeta.has(o.id));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Metas de Faturamento"
        subtitle={isAdmin
          ? "Defina e acompanhe metas mensais por unidade"
          : activeOrg
            ? `Metas da unidade: ${activeOrg.nome.replace(/^Barbearia VIP\s*[-–]\s*/i, "")}`
            : "Seleccione uma unidade no menu lateral para gerir as suas metas"
        }
        icon={<Target className="h-5 w-5" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs gap-1.5 whitespace-nowrap"
              onClick={() => verificarNotificacoes.mutate()}
              disabled={verificarNotificacoes.isPending}
            >
              <Bell className="h-3.5 w-3.5" />
              {verificarNotificacoes.isPending ? "Verificando..." : "Verificar Alertas"}
            </Button>
            <Select value={filtroPeriodo} onValueChange={setFiltroPeriodo}>
              <SelectTrigger className="w-44 h-8 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {periodos.map(p => (
                  <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" className="h-8 text-xs gap-1.5 whitespace-nowrap" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" />
              Nova Meta
            </Button>
          </div>
        }
      />

      {/* Resumo */}
      {metasComProgresso.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-card border border-border rounded-xl p-4 flex flex-col gap-1">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Unidades com Meta</span>
            <span className="text-2xl font-bold text-primary">{metasComProgresso.length}</span>
            <span className="text-[10px] text-muted-foreground">
              {isAdmin ? `de ${orgs.length} unidades activas` : activeOrg?.nome.replace(/^Barbearia VIP\s*[-–]\s*/i, "") ?? ""}
            </span>
          </div>
          <div className="bg-card border border-border rounded-xl p-4 flex flex-col gap-1">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Metas Atingidas</span>
            <span className="text-2xl font-bold text-green-400">
              {metasComProgresso.filter((m: any) => m.percent >= 100).length}
            </span>
            <span className="text-[10px] text-muted-foreground">≥ 100% da meta</span>
          </div>
          <div className="bg-card border border-border rounded-xl p-4 flex flex-col gap-1">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Abaixo do Alerta</span>
            <span className="text-2xl font-bold text-red-400">
              {metasComProgresso.filter((m: any) => m.percent < (m.alertaAbaixoPercent ?? 80)).length}
            </span>
            <span className="text-[10px] text-muted-foreground">abaixo do limite configurado</span>
          </div>
        </div>
      )}

      {/* Lista de metas */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-40 bg-muted/20 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : metasComProgresso.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center">
            <Target className="h-10 w-10 text-muted-foreground mx-auto mb-3 opacity-40" />
            <p className="text-muted-foreground text-sm">Nenhuma meta definida para {getPeriodoLabel(filtroPeriodo)}.</p>
            <Button size="sm" className="mt-4 gap-1.5" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" />
              Criar primeira meta
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {metasComProgresso.map((m: any) => (
            <Card key={m.id} className="border-border overflow-hidden">
              <CardHeader className="pb-2 pt-4 px-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <CardTitle className="text-sm font-semibold leading-tight line-clamp-2">
                      {orgMap.get(m.orgId) ?? `Unidade ${m.orgId}`}
                    </CardTitle>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{getPeriodoLabel(m.periodo)}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => openEdit(m)}>
                      <Edit className="h-3 w-3" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6 text-destructive hover:text-destructive"
                      onClick={() => deleteMeta.mutate({ id: m.id })}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="px-4 pb-4 space-y-3">
                {/* Barra de progresso */}
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="text-xs text-muted-foreground">Progresso</span>
                    <span className={`text-sm font-bold ${m.percent >= 100 ? "text-green-400" : m.percent >= 80 ? "text-yellow-400" : "text-red-400"}`}>
                      {m.percent.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 bg-muted/30 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${getProgressColor(m.percent)}`}
                      style={{ width: `${Math.min(m.percent, 100)}%` }}
                    />
                  </div>
                </div>

                {/* Valores */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-muted/10 rounded-lg p-2">
                    <p className="text-[9px] text-muted-foreground uppercase tracking-wider mb-0.5">Faturamento</p>
                    <p className="text-xs font-bold text-foreground">{formatCurrency(m.fatAtual)}</p>
                  </div>
                  <div className="bg-muted/10 rounded-lg p-2">
                    <p className="text-[9px] text-muted-foreground uppercase tracking-wider mb-0.5">Meta</p>
                    <p className="text-xs font-bold text-foreground">{formatCurrency(m.metaVal)}</p>
                  </div>
                </div>

                {/* Faltando */}
                {m.percent < 100 && (
                  <div className="text-[10px] text-muted-foreground">
                    Faltam <span className="font-semibold text-foreground">{formatCurrency(Math.max(0, m.metaVal - m.fatAtual))}</span> para atingir a meta
                  </div>
                )}

                {/* Status */}
                <div className="flex items-center justify-between">
                  {getStatusBadge(m.percent)}
                  <span className="text-[9px] text-muted-foreground">Alerta: &lt;{m.alertaAbaixoPercent ?? 80}%</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Unidades sem meta — apenas admin vê todas as unidades sem meta */}
      {isAdmin && orgsSemMeta.length > 0 && (
        <Card className="border-dashed border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Unidades sem meta em {getPeriodoLabel(filtroPeriodo)}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {orgsSemMeta.map((o: any) => (
                <Button
                  key={o.id}
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1.5"
                  onClick={() => {
                    setFormOrgId(String(o.id));
                    setFormPeriodo(filtroPeriodo);
                    setFormMeta("");
                    setFormAlerta("80");
                    setEditingMeta(null);
                    setModalOpen(true);
                  }}
                >
                  <Plus className="h-3 w-3" />
                  {o.nome.replace(/^Barbearia VIP\s*[-–]\s*/i, "")}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Modal de criação/edição */}
      <Dialog open={modalOpen} onOpenChange={(open) => { setModalOpen(open); if (!open) resetForm(); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingMeta ? "Editar Meta" : "Nova Meta de Faturamento"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Unidade *</Label>
              {/* Admin pode escolher qualquer unidade; gestor vê apenas a sua */}
              {isAdmin ? (
                <Select value={formOrgId} onValueChange={setFormOrgId} disabled={!!editingMeta}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar unidade..." />
                  </SelectTrigger>
                  <SelectContent>
                    {orgs.map((o: any) => (
                      <SelectItem key={o.id} value={String(o.id)}>
                        {o.nome.replace(/^Barbearia VIP\s*[-–]\s*/i, "")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="px-3 py-2 rounded-md border border-border bg-muted/20 text-sm text-foreground">
                  {activeOrg?.nome.replace(/^Barbearia VIP\s*[-–]\s*/i, "") ?? "Unidade não seleccionada"}
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Período *</Label>
              <Select value={formPeriodo} onValueChange={setFormPeriodo} disabled={!!editingMeta}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {periodos.map(p => (
                    <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Meta de Faturamento (R$) *</Label>
              <Input
                type="number"
                min="0"
                step="100"
                placeholder="Ex: 50000"
                value={formMeta}
                onChange={e => setFormMeta(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Alertar quando abaixo de (%) *</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min="1"
                  max="100"
                  value={formAlerta}
                  onChange={e => setFormAlerta(e.target.value)}
                  className="w-24"
                />
                <span className="text-sm text-muted-foreground">% da meta</span>
              </div>
              <p className="text-[10px] text-muted-foreground">
                Receberá uma notificação quando o faturamento estiver abaixo de {formAlerta}% da meta.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setModalOpen(false); resetForm(); }}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={upsertMeta.isPending}>
              {upsertMeta.isPending ? "A guardar..." : "Guardar Meta"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
