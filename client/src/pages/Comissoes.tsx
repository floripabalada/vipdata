import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useUnit } from "@/contexts/UnitContext";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/EmptyState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { DollarSign, Plus, Settings } from "lucide-react";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { format, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";

function formatCurrency(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
}

function NovaRegraDialog({ open, onClose, onSuccess, colaboradores }: { open: boolean; onClose: () => void; onSuccess: () => void; colaboradores: any[] }) {
  const { register, handleSubmit, reset } = useForm<{ colaboradorId: string; tipoCalculo: string; percentual: string; valorFixo: string; descricao: string }>();
  const criar = trpc.comissoes.criarRegra.useMutation({
    onSuccess: () => { toast.success("Regra criada!"); reset(); onSuccess(); onClose(); },
    onError: () => toast.error("Erro ao criar regra"),
  });
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Nova Regra de Comissão</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(d => criar.mutate({ colaboradorId: Number(d.colaboradorId), tipoCalculo: d.tipoCalculo as any, percentual: d.percentual || undefined, valorFixo: d.valorFixo || undefined, descricao: d.descricao }))} className="space-y-4">
          <div>
            <Label>Colaborador *</Label>
            <select {...register("colaboradorId", { required: true })} className="w-full mt-1 h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Selecione...</option>
              {colaboradores.map((c: any) => <option key={c.id} value={c.id}>{String(c.colaboradorNome ?? c.nome ?? "").replace(/_/g, " ")}</option>)}
            </select>
          </div>
          <div>
            <Label>Tipo de Cálculo</Label>
            <select {...register("tipoCalculo")} className="w-full mt-1 h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="percentual">Percentual</option>
              <option value="fixo">Valor Fixo</option>
              <option value="escalonado">Escalonado</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Percentual (%)</Label>
              <Input {...register("percentual")} type="number" step="0.01" placeholder="Ex: 30" className="mt-1" />
            </div>
            <div>
              <Label>Valor Fixo (R$)</Label>
              <Input {...register("valorFixo")} type="number" step="0.01" placeholder="Ex: 500" className="mt-1" />
            </div>
          </div>
          <div>
            <Label>Descrição</Label>
            <Input {...register("descricao")} placeholder="Descrição opcional" className="mt-1" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={criar.isPending}>{criar.isPending ? "Salvando..." : "Criar Regra"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function LancarComissaoDialog({ open, onClose, onSuccess, colaboradores }: { open: boolean; onClose: () => void; onSuccess: () => void; colaboradores: any[] }) {
  const { register, handleSubmit, reset } = useForm<{ colaboradorId: string; periodo: string; faturamentoBruto: string; valorComissao: string; bonus: string }>();
  const calcular = trpc.comissoes.salvar.useMutation({
    onSuccess: () => { toast.success("Comissão lançada!"); reset(); onSuccess(); onClose(); },
    onError: () => toast.error("Erro ao lançar comissão"),
  });
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Lançar Comissão</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(d => calcular.mutate({ colaboradorId: Number(d.colaboradorId), periodo: d.periodo, faturamentoBruto: d.faturamentoBruto, valorComissao: d.valorComissao, bonus: d.bonus || undefined }))} className="space-y-4">
          <div>
            <Label>Colaborador *</Label>
            <select {...register("colaboradorId", { required: true })} className="w-full mt-1 h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Selecione...</option>
              {colaboradores.map((c: any) => <option key={c.id} value={c.id}>{String(c.colaboradorNome ?? c.nome ?? "").replace(/_/g, " ")}</option>)}
            </select>
          </div>
          <div>
            <Label>Período (YYYY-MM)</Label>
            <Input {...register("periodo", { required: true })} placeholder="2025-01" className="mt-1" defaultValue={format(new Date(), "yyyy-MM")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Faturamento Bruto</Label>
              <Input {...register("faturamentoBruto", { required: true })} type="number" step="0.01" placeholder="0.00" className="mt-1" />
            </div>
            <div>
              <Label>Valor Comissão</Label>
              <Input {...register("valorComissao", { required: true })} type="number" step="0.01" placeholder="0.00" className="mt-1" />
            </div>
          </div>
          <div>
            <Label>Bônus (opcional)</Label>
            <Input {...register("bonus")} type="number" step="0.01" placeholder="0.00" className="mt-1" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={calcular.isPending}>{calcular.isPending ? "Salvando..." : "Lançar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Comissoes() {
  const [novaRegraOpen, setNovaRegraOpen] = useState(false);
  const [lancarOpen, setLancarOpen] = useState(false);
  const [periodoFiltro, setPeriodoFiltro] = useState(format(new Date(), "yyyy-MM"));

  const { activeOrgId } = useUnit();
  const orgFilter = activeOrgId ? { orgId: activeOrgId } : {};
  const { data: colaboradores } = trpc.colaboradores.list.useQuery({ ativo: true, ...orgFilter });
  const { data: regras, refetch: refetchRegras } = trpc.comissoes.regras.useQuery(orgFilter);
  const { data: comissoes, refetch: refetchComissoes } = trpc.comissoes.list.useQuery({ periodo: periodoFiltro, ...orgFilter });

  const periodoOptions = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const d = subMonths(new Date(), i);
      return { value: format(d, "yyyy-MM"), label: format(d, "MMMM yyyy", { locale: ptBR }) };
    });
  }, []);

  const totalComissoes = comissoes?.reduce((acc: number, c: any) => acc + Number(c.comissao?.valorComissao ?? 0), 0) ?? 0;
  const totalBonus = comissoes?.reduce((acc: number, c: any) => acc + Number(c.comissao?.bonus ?? 0), 0) ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Comissões"
        subtitle="Regras e lançamentos de comissões por colaborador"
        icon={<DollarSign className="h-5 w-5" />}
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setNovaRegraOpen(true)} className="gap-1.5">
              <Settings className="h-4 w-4" />
              Nova Regra
            </Button>
            <Button size="sm" onClick={() => setLancarOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Lançar Comissão
            </Button>
          </div>
        }
      />

      <Tabs defaultValue="lancamentos">
        <TabsList className="bg-muted/50">
          <TabsTrigger value="lancamentos">Lançamentos</TabsTrigger>
          <TabsTrigger value="regras">Regras</TabsTrigger>
        </TabsList>

        {/* LANÇAMENTOS */}
        <TabsContent value="lancamentos" className="mt-4 space-y-4">
          <div className="flex items-center gap-3">
            <Select value={periodoFiltro} onValueChange={setPeriodoFiltro}>
              <SelectTrigger className="w-44 h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {periodoOptions.map(o => <SelectItem key={o.value} value={o.value} className="capitalize">{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* Resumo */}
          {comissoes && comissoes.length > 0 && (
            <div className="grid grid-cols-2 gap-3">
              <Card className="border-primary/30 shadow-gold">
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Total Comissões</p>
                  <p className="text-2xl font-bold text-primary mt-1">{formatCurrency(totalComissoes)}</p>
                </CardContent>
              </Card>
              <Card className="border-border">
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Total Bônus</p>
                  <p className="text-2xl font-bold text-foreground mt-1">{formatCurrency(totalBonus)}</p>
                </CardContent>
              </Card>
            </div>
          )}

          <Card className="border-border shadow-vip">
            <CardContent className="p-0">
              {!comissoes?.length ? (
                <EmptyState icon={<DollarSign className="h-8 w-8" />} title="Nenhuma comissão lançada" description="Lance comissões para o período selecionado." action={<Button size="sm" onClick={() => setLancarOpen(true)}>Lançar Comissão</Button>} />
              ) : (
                <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border">
                      <TableHead className="text-xs text-muted-foreground min-w-[140px]">Colaborador</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[90px]">Período</TableHead>
                      <TableHead className="text-xs text-muted-foreground text-right min-w-[110px]">Faturamento</TableHead>
                      <TableHead className="text-xs text-muted-foreground text-right min-w-[100px]">Comissão</TableHead>
                      <TableHead className="text-xs text-muted-foreground text-right min-w-[80px]">Bônus</TableHead>
                      <TableHead className="text-xs text-muted-foreground text-right min-w-[90px]">Total</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[80px]">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {comissoes.map((item: any) => {
                      const c = item.comissao;
                      const col = item.colaborador;
                      const total = Number(c.valorComissao) + Number(c.bonus ?? 0);
                      return (
                        <TableRow key={c.id} className="border-border hover:bg-muted/30">
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="h-7 w-7 rounded-full bg-primary/15 flex items-center justify-center text-primary text-xs font-bold">
                                {String(col?.colaboradorNome ?? col?.nome ?? "?")[0]?.toUpperCase()}
                              </div>
                              <span className="font-medium text-sm">{String(col?.colaboradorNome ?? col?.nome ?? `ID ${c.colaboradorId}`).replace(/_/g, " ")}</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">{c.periodo}</TableCell>
                          <TableCell className="text-right text-sm">{formatCurrency(Number(c.faturamentoBruto))}</TableCell>
                          <TableCell className="text-right text-sm font-medium text-primary">{formatCurrency(Number(c.valorComissao))}</TableCell>
                          <TableCell className="text-right text-sm">{c.bonus ? formatCurrency(Number(c.bonus)) : "—"}</TableCell>
                          <TableCell className="text-right text-sm font-bold">{formatCurrency(total)}</TableCell>
                          <TableCell>
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${c.status === "pago" ? "badge-success" : c.status === "aprovado" ? "badge-info" : "badge-warning"}`}>
                              {c.status === "pago" ? "Pago" : c.status === "aprovado" ? "Aprovado" : "Pendente"}
                            </span>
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

        {/* REGRAS */}
        <TabsContent value="regras" className="mt-4">
          <Card className="border-border shadow-vip">
            <CardContent className="p-0">
              {!regras?.length ? (
                <EmptyState icon={<Settings className="h-8 w-8" />} title="Nenhuma regra configurada" description="Configure regras de comissão por colaborador." action={<Button size="sm" onClick={() => setNovaRegraOpen(true)}>Nova Regra</Button>} />
              ) : (
                <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border">
                      <TableHead className="text-xs text-muted-foreground min-w-[120px]">Colaborador</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[90px]">Tipo</TableHead>
                      <TableHead className="text-xs text-muted-foreground text-right min-w-[90px]">Percentual</TableHead>
                      <TableHead className="text-xs text-muted-foreground text-right min-w-[100px]">Valor Fixo</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[120px]">Descrição</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[80px]">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {regras.map((r: any) => (
                      <TableRow key={r.id} className="border-border hover:bg-muted/30">
                        <TableCell className="text-sm font-medium">ID {r.colaboradorId}</TableCell>
                        <TableCell className="text-sm capitalize">{r.tipoCalculo}</TableCell>
                        <TableCell className="text-right text-sm">{r.percentual ? `${r.percentual}%` : "—"}</TableCell>
                        <TableCell className="text-right text-sm">{r.valorFixo ? formatCurrency(Number(r.valorFixo)) : "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{r.descricao ?? "—"}</TableCell>
                        <TableCell>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${r.ativo ? "badge-success" : "badge-danger"}`}>
                            {r.ativo ? "Ativo" : "Inativo"}
                          </span>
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

      <NovaRegraDialog open={novaRegraOpen} onClose={() => setNovaRegraOpen(false)} onSuccess={refetchRegras} colaboradores={colaboradores ?? []} />
      <LancarComissaoDialog open={lancarOpen} onClose={() => setLancarOpen(false)} onSuccess={refetchComissoes} colaboradores={colaboradores ?? []} />
    </div>
  );
}
