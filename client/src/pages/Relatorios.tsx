import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useUnit } from "@/contexts/UnitContext";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/EmptyState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { FileBarChart, Plus, Download, Edit } from "lucide-react";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { format, startOfWeek, endOfWeek, subMonths, startOfMonth, endOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";

function formatCurrency(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);
}

function NovoRelatorioDialog({ open, onClose, onSuccess }: { open: boolean; onClose: () => void; onSuccess: () => void }) {
  const hoje = new Date();
  const semanaInicio = format(startOfWeek(hoje, { weekStartsOn: 1 }), "yyyy-MM-dd");
  const semanaFim = format(endOfWeek(hoje, { weekStartsOn: 1 }), "yyyy-MM-dd");
  const { register, handleSubmit, reset } = useForm<{
    semanaInicio: string; semanaFim: string; faturamentoTotal: string;
    atendimentosTotal: string; clientesNovos: string; ticketMedio: string; comentarios: string;
  }>({ defaultValues: { semanaInicio, semanaFim } });
  const criar = trpc.relatorios.criarSemanal.useMutation({
    onSuccess: () => { toast.success("Relatório criado!"); reset(); onSuccess(); onClose(); },
    onError: () => toast.error("Erro ao criar relatório"),
  });
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Novo Relatório Semanal</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(d => criar.mutate({ semanaInicio: d.semanaInicio, semanaFim: d.semanaFim, faturamentoTotal: d.faturamentoTotal || undefined, atendimentosTotal: d.atendimentosTotal ? Number(d.atendimentosTotal) : undefined, clientesNovos: d.clientesNovos ? Number(d.clientesNovos) : undefined, ticketMedio: d.ticketMedio || undefined, comentarios: d.comentarios }))} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Início da Semana *</Label>
              <Input {...register("semanaInicio", { required: true })} type="date" className="mt-1" />
            </div>
            <div>
              <Label>Fim da Semana *</Label>
              <Input {...register("semanaFim", { required: true })} type="date" className="mt-1" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Faturamento Total (R$)</Label>
              <Input {...register("faturamentoTotal")} type="number" step="0.01" placeholder="0.00" className="mt-1" />
            </div>
            <div>
              <Label>Atendimentos</Label>
              <Input {...register("atendimentosTotal")} type="number" placeholder="0" className="mt-1" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Clientes Novos</Label>
              <Input {...register("clientesNovos")} type="number" placeholder="0" className="mt-1" />
            </div>
            <div>
              <Label>Ticket Médio (R$)</Label>
              <Input {...register("ticketMedio")} type="number" step="0.01" placeholder="0.00" className="mt-1" />
            </div>
          </div>
          <div>
            <Label>Comentários / Observações</Label>
            <Textarea {...register("comentarios")} placeholder="Notas sobre a semana..." className="mt-1 min-h-20" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={criar.isPending}>{criar.isPending ? "Salvando..." : "Criar Relatório"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditarComentariosDialog({ open, onClose, onSuccess, relatorio }: { open: boolean; onClose: () => void; onSuccess: () => void; relatorio: any }) {
  const { register, handleSubmit } = useForm<{ comentarios: string }>({ defaultValues: { comentarios: relatorio?.comentarios ?? "" } });
  const atualizar = trpc.relatorios.atualizarSemanal.useMutation({
    onSuccess: () => { toast.success("Comentários atualizados!"); onSuccess(); onClose(); },
    onError: () => toast.error("Erro ao atualizar"),
  });
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Editar Comentários</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(d => atualizar.mutate({ id: relatorio.id, comentarios: d.comentarios }))} className="space-y-4">
          <div>
            <Label>Comentários / Análise</Label>
            <Textarea {...register("comentarios")} className="mt-1 min-h-32" placeholder="Análise da semana, pontos de atenção, conquistas..." />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={atualizar.isPending}>{atualizar.isPending ? "Salvando..." : "Salvar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Relatorios() {
  const [novoOpen, setNovoOpen] = useState(false);
  const [editRelatorio, setEditRelatorio] = useState<any>(null);
  const { activeOrgId } = useUnit();
  const orgFilter = activeOrgId ? { orgId: activeOrgId } : {};

  const { data: semanais, isLoading, refetch } = trpc.relatorios.semanais.useQuery({ limit: 20, ...orgFilter });

  // Agrupamento mensal
  const mensais = useMemo(() => {
    if (!semanais) return [];
    const meses: Record<string, { mes: string; relatorios: any[]; totalFat: number; totalAtend: number }> = {};
    for (const r of semanais) {
      const mes = String(r.semanaInicio).slice(0, 7);
      if (!meses[mes]) meses[mes] = { mes, relatorios: [], totalFat: 0, totalAtend: 0 };
      meses[mes].relatorios.push(r);
      meses[mes].totalFat += Number(r.faturamentoTotal ?? 0);
      meses[mes].totalAtend += Number(r.atendimentosTotal ?? 0);
    }
    return Object.values(meses).sort((a, b) => b.mes.localeCompare(a.mes));
  }, [semanais]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Relatórios"
        subtitle="Relatórios semanais e consolidados mensais"
        icon={<FileBarChart className="h-5 w-5" />}
        actions={
          <Button size="sm" onClick={() => setNovoOpen(true)} className="gap-1.5">
            <Plus className="h-4 w-4" />
            Novo Relatório
          </Button>
        }
      />

      <Tabs defaultValue="semanal">
        <TabsList className="bg-muted/50">
          <TabsTrigger value="semanal">Semanais</TabsTrigger>
          <TabsTrigger value="mensal">Consolidado Mensal</TabsTrigger>
        </TabsList>

        {/* SEMANAIS */}
        <TabsContent value="semanal" className="mt-4">
          {isLoading ? (
            <div className="h-40 flex items-center justify-center">
              <div className="relative h-6 w-6"><div className="absolute inset-0 rounded-full border-2 border-primary/20" /><div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" /></div>
            </div>
          ) : !semanais?.length ? (
            <EmptyState icon={<FileBarChart className="h-8 w-8" />} title="Nenhum relatório criado" description="Crie relatórios semanais para acompanhar o desempenho." action={<Button size="sm" onClick={() => setNovoOpen(true)}>Criar Relatório</Button>} />
          ) : (
            <div className="space-y-3">
              {semanais.map((r: any) => (
                <Card key={r.id} className="border-border shadow-vip hover:shadow-gold transition-all">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-sm">
                            Semana: {new Date(r.semanaInicio + "T00:00:00").toLocaleDateString("pt-BR")} — {new Date(r.semanaFim + "T00:00:00").toLocaleDateString("pt-BR")}
                          </p>
                          <span className="text-xs px-2 py-0.5 rounded-full badge-info font-medium">
                            {format(new Date(r.semanaInicio + "T00:00:00"), "MMMM yyyy", { locale: ptBR })}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
                          <div>
                            <p className="text-xs text-muted-foreground">Faturamento</p>
                            <p className="font-bold text-primary">{r.faturamentoTotal ? formatCurrency(Number(r.faturamentoTotal)) : "—"}</p>
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">Atendimentos</p>
                            <p className="font-bold">{r.atendimentosTotal ?? "—"}</p>
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">Clientes Novos</p>
                            <p className="font-bold">{r.clientesNovos ?? "—"}</p>
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">Ticket Médio</p>
                            <p className="font-bold">{r.ticketMedio ? formatCurrency(Number(r.ticketMedio)) : "—"}</p>
                          </div>
                        </div>
                        {r.comentarios && (
                          <div className="mt-3 pt-3 border-t border-border">
                            <p className="text-xs text-muted-foreground mb-1">Comentários:</p>
                            <p className="text-sm text-foreground/80 whitespace-pre-wrap">{r.comentarios}</p>
                          </div>
                        )}
                      </div>
                      <Button size="sm" variant="ghost" className="h-8 w-8 p-0 shrink-0" onClick={() => setEditRelatorio(r)}>
                        <Edit className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* MENSAL */}
        <TabsContent value="mensal" className="mt-4">
          {!mensais.length ? (
            <EmptyState icon={<FileBarChart className="h-8 w-8" />} title="Sem dados mensais" description="Crie relatórios semanais para gerar consolidados mensais." />
          ) : (
            <div className="space-y-4">
              {mensais.map((m) => (
                <Card key={m.mes} className="border-border shadow-vip">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold capitalize">
                      {format(new Date(m.mes + "-01"), "MMMM yyyy", { locale: ptBR })}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-4">
                      <div className="bg-primary/10 rounded-lg p-3 border border-primary/20">
                        <p className="text-xs text-muted-foreground">Faturamento Total</p>
                        <p className="font-bold text-primary text-lg">{formatCurrency(m.totalFat)}</p>
                      </div>
                      <div className="bg-muted/50 rounded-lg p-3 border border-border">
                        <p className="text-xs text-muted-foreground">Atendimentos</p>
                        <p className="font-bold text-lg">{m.totalAtend}</p>
                      </div>
                      <div className="bg-muted/50 rounded-lg p-3 border border-border">
                        <p className="text-xs text-muted-foreground">Semanas</p>
                        <p className="font-bold text-lg">{m.relatorios.length}</p>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Ticket médio mensal: <strong>{m.totalAtend > 0 ? formatCurrency(m.totalFat / m.totalAtend) : "—"}</strong>
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <NovoRelatorioDialog open={novoOpen} onClose={() => setNovoOpen(false)} onSuccess={refetch} />
      {editRelatorio && (
        <EditarComentariosDialog open={!!editRelatorio} onClose={() => setEditRelatorio(null)} onSuccess={refetch} relatorio={editRelatorio} />
      )}
    </div>
  );
}
