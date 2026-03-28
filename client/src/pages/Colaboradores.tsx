import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useUnit } from "@/contexts/UnitContext";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/EmptyState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { UserCheck, Plus, Calendar, Edit, Scissors, Users } from "lucide-react";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";

const TIPO_LABELS: Record<string, string> = {
  barbeiro: "Barbeiro",
  recepcao: "Recepção",
  gerente: "Gerente",
};

function NovoColaboradorDialog({ open, onClose, onSuccess }: { open: boolean; onClose: () => void; onSuccess: () => void }) {
  const { register, handleSubmit, reset, formState: { errors } } = useForm<{ nome: string; tipo: string; email: string; telefone: string }>();
  const criar = trpc.colaboradores.create.useMutation({
    onSuccess: () => { toast.success("Colaborador criado!"); reset(); onSuccess(); onClose(); },
    onError: () => toast.error("Erro ao criar colaborador"),
  });
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Novo Colaborador</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(d => criar.mutate({ ...d, tipo: d.tipo as any }))} className="space-y-4">
          <div>
            <Label>Nome *</Label>
            <Input {...register("nome", { required: true })} placeholder="Nome completo" className="mt-1" />
            {errors.nome && <p className="text-xs text-destructive mt-1">Obrigatório</p>}
          </div>
          <div>
            <Label>Tipo</Label>
            <select {...register("tipo")} className="w-full mt-1 h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="barbeiro">Barbeiro</option>
              <option value="recepcao">Recepção</option>
              <option value="gerente">Gerente</option>
            </select>
          </div>
          <div>
            <Label>E-mail</Label>
            <Input {...register("email")} type="email" placeholder="email@exemplo.com" className="mt-1" />
          </div>
          <div>
            <Label>Telefone</Label>
            <Input {...register("telefone")} placeholder="(47) 99999-9999" className="mt-1" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={criar.isPending}>{criar.isPending ? "Salvando..." : "Criar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function NovaFolgaDialog({ open, onClose, onSuccess, colaboradores }: { open: boolean; onClose: () => void; onSuccess: () => void; colaboradores: any[] }) {
  const { register, handleSubmit, reset } = useForm<{ colaboradorId: string; data: string; tipo: string; observacao: string }>();
  const criar = trpc.folgas.create.useMutation({
    onSuccess: () => { toast.success("Folga registrada!"); reset(); onSuccess(); onClose(); },
    onError: () => toast.error("Erro ao registrar folga"),
  });
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Registrar Folga / Ausência</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(d => criar.mutate({ colaboradorId: Number(d.colaboradorId), data: d.data, tipo: d.tipo as any, observacao: d.observacao }))} className="space-y-4">
          <div>
            <Label>Colaborador *</Label>
            <select {...register("colaboradorId", { required: true })} className="w-full mt-1 h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Selecione...</option>
                          {colaboradores.map((c: any) => <option key={c.id} value={c.id}>{String(c.colaboradorNome ?? c.nome ?? "").replace(/_/g, " ")}</option>)}
            </select>
          </div>
          <div>
            <Label>Data *</Label>
            <Input {...register("data", { required: true })} type="date" className="mt-1" />
          </div>
          <div>
            <Label>Tipo</Label>
            <select {...register("tipo")} className="w-full mt-1 h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="folga_avulsa">Folga Avulsa</option>
              <option value="folga_fixa">Folga Fixa</option>
              <option value="ferias">Férias</option>
              <option value="falta">Falta</option>
            </select>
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

export default function Colaboradores() {
  const [novoOpen, setNovoOpen] = useState(false);
  const [folgaOpen, setFolgaOpen] = useState(false);
  const [mesFolgas, setMesFolgas] = useState(format(new Date(), "yyyy-MM"));

  const { activeOrgId } = useUnit();
  const orgFilter = activeOrgId ? { orgId: activeOrgId } : {};
  const { data: lista, isLoading, refetch } = trpc.colaboradores.list.useQuery({ ativo: true, ...orgFilter });
  const { data: folgas, refetch: refetchFolgas } = trpc.folgas.list.useQuery({ mes: mesFolgas, ...orgFilter });
  const deleteFolga = trpc.folgas.delete.useMutation({
    onSuccess: () => { toast.success("Folga removida"); refetchFolgas(); },
    onError: () => toast.error("Erro ao remover folga"),
  });
  const toggleAtivo = trpc.colaboradores.update.useMutation({
    onSuccess: () => { toast.success("Status atualizado"); refetch(); },
  });
  const hoje = new Date();
  const dataInicio = format(startOfMonth(hoje), "yyyy-MM-dd");
  const dataFim = format(endOfMonth(hoje), "yyyy-MM-dd");
  const { data: desempenho } = trpc.dashboard.porColaborador.useQuery({ dataInicio, dataFim, ...orgFilter });

  const formatCurrency = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Colaboradores"
        subtitle="Equipe, folgas e análise de desempenho"
        icon={<UserCheck className="h-5 w-5" />}
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setFolgaOpen(true)} className="gap-1.5">
              <Calendar className="h-4 w-4" />
              Registrar Folga
            </Button>
            <Button size="sm" onClick={() => setNovoOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Novo Colaborador
            </Button>
          </div>
        }
      />

      <Tabs defaultValue="equipe">
        <TabsList className="bg-muted/50">
          <TabsTrigger value="equipe">Equipe</TabsTrigger>
          <TabsTrigger value="desempenho">Desempenho</TabsTrigger>
          <TabsTrigger value="folgas">Folgas & Ausências</TabsTrigger>
        </TabsList>

        {/* EQUIPE */}
        <TabsContent value="equipe" className="mt-4">
          {isLoading ? (
            <div className="h-40 flex items-center justify-center">
              <div className="relative h-6 w-6"><div className="absolute inset-0 rounded-full border-2 border-primary/20" /><div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" /></div>
            </div>
          ) : !lista?.length ? (
            <EmptyState icon={<Users className="h-8 w-8" />} title="Nenhum colaborador cadastrado" action={<Button size="sm" onClick={() => setNovoOpen(true)}>Adicionar Colaborador</Button>} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {lista.map((c: any) => (
                <Card key={c.id} className="border-border shadow-vip hover:shadow-gold transition-all">
                  <CardContent className="p-4">
                    <div className="flex items-start gap-3">
                      <div className="h-10 w-10 rounded-full bg-primary/15 flex items-center justify-center text-primary font-bold text-sm shrink-0">
                        {String(c.colaboradorNome ?? c.nome ?? "?")[0]?.toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm truncate">{String(c.colaboradorNome ?? c.nome ?? "").replace(/_/g, " ")}</p>
                        <p className="text-xs text-muted-foreground">{TIPO_LABELS[c.tipoColaborador ?? c.tipo] ?? (c.tipoColaborador ?? c.tipo ?? "Colaborador")}</p>
                        {c.email && <p className="text-xs text-muted-foreground truncate mt-0.5">{c.email}</p>}
                        {c.telefone && <p className="text-xs text-muted-foreground">{c.telefone}</p>}
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${c.ativo ? "badge-success" : "badge-danger"}`}>
                          {c.ativo ? "Ativo" : "Inativo"}
                        </span>
                        <Switch
                          checked={c.ativo}
                          onCheckedChange={(v) => toggleAtivo.mutate({ id: c.id, ativo: v })}
                          className="scale-75"
                        />
                      </div>
                    </div>
                    {c.dataAdmissao && (
                      <p className="text-xs text-muted-foreground mt-3 pt-3 border-t border-border">
                        Admissão: {new Date(c.dataAdmissao).toLocaleDateString("pt-BR")}
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* DESEMPENHO */}
        <TabsContent value="desempenho" className="mt-4">
          <Card className="border-border shadow-vip">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Desempenho — {format(hoje, "MMMM yyyy", { locale: ptBR })}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {!desempenho?.length ? (
                <div className="py-10 text-center text-muted-foreground text-sm">Sem dados de desempenho para este mês</div>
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
                    {desempenho.map((c: any, i: number) => (
                      <TableRow key={c.colaboradorId ?? i} className="border-border hover:bg-muted/30">
                        <TableCell className="text-muted-foreground font-mono text-xs">{i + 1}</TableCell>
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
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* FOLGAS */}
        <TabsContent value="folgas" className="mt-4 space-y-4">
          <div className="flex items-center gap-3">
            <Select value={mesFolgas} onValueChange={setMesFolgas}>
              <SelectTrigger className="w-40 h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 6 }, (_, i) => {
                  const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
                  return { value: format(d, "yyyy-MM"), label: format(d, "MMMM yyyy", { locale: ptBR }) };
                }).map(o => <SelectItem key={o.value} value={o.value} className="capitalize">{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Card className="border-border shadow-vip">
            <CardContent className="p-0">
              {!folgas?.length ? (
                <div className="py-10 text-center text-muted-foreground text-sm">Nenhuma folga registrada para este período</div>
              ) : (
                <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border">
                      <TableHead className="text-xs text-muted-foreground min-w-[130px]">Colaborador</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[90px]">Data</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[90px]">Tipo</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[120px]">Observação</TableHead>
                      <TableHead className="text-xs text-muted-foreground w-20"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {folgas.map((f: any) => (
                      <TableRow key={f.id} className="border-border hover:bg-muted/30">
                        <TableCell className="text-sm font-medium">ID {f.colaboradorId}</TableCell>
                        <TableCell className="text-sm">{new Date(f.data).toLocaleDateString("pt-BR")}</TableCell>
                        <TableCell>
                          <span className="text-xs px-2 py-0.5 rounded-full badge-info font-medium capitalize">
                            {f.tipo.replace("_", " ")}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{f.observacao ?? "—"}</TableCell>
                        <TableCell>
                          <Button size="sm" variant="ghost" className="h-7 text-destructive hover:text-destructive" onClick={() => deleteFolga.mutate({ id: f.id })}>
                            Remover
                          </Button>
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

      <NovoColaboradorDialog open={novoOpen} onClose={() => setNovoOpen(false)} onSuccess={refetch} />
      <NovaFolgaDialog open={folgaOpen} onClose={() => setFolgaOpen(false)} onSuccess={refetchFolgas} colaboradores={lista ?? []} />
    </div>
  );
}
