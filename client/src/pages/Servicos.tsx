import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Package, Plus, Edit, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useForm } from "react-hook-form";

function formatCurrency(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
}

function ServicoDialog({ open, onClose, onSuccess, editData }: { open: boolean; onClose: () => void; onSuccess: () => void; editData?: any }) {
  const isEdit = !!editData;
  const { register, handleSubmit, reset } = useForm<{ nome: string; categoria: string; preco: string; duracaoMinutos: string; descricao: string }>({
    defaultValues: editData ? { nome: editData.nome, categoria: editData.categoria ?? "", preco: editData.preco, duracaoMinutos: editData.duracaoMinutos?.toString() ?? "", descricao: editData.descricao ?? "" } : {},
  });
  const criar = trpc.servicos.create.useMutation({
    onSuccess: () => { toast.success("Serviço criado!"); reset(); onSuccess(); onClose(); },
    onError: () => toast.error("Erro ao criar serviço"),
  });
  const atualizar = trpc.servicos.update.useMutation({
    onSuccess: () => { toast.success("Serviço atualizado!"); onSuccess(); onClose(); },
    onError: () => toast.error("Erro ao atualizar serviço"),
  });
  const onSubmit = (d: any) => {
    if (isEdit) atualizar.mutate({ id: editData.id, nome: d.nome, categoria: d.categoria, preco: d.preco, duracaoMinutos: d.duracaoMinutos ? Number(d.duracaoMinutos) : undefined, descricao: d.descricao });
    else criar.mutate({ nome: d.nome, categoria: d.categoria, preco: d.preco, duracaoMinutos: d.duracaoMinutos ? Number(d.duracaoMinutos) : undefined, descricao: d.descricao });
  };
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{isEdit ? "Editar Serviço" : "Novo Serviço"}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <Label>Nome *</Label>
            <Input {...register("nome", { required: true })} placeholder="Ex: Corte Masculino" className="mt-1" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Categoria</Label>
              <Input {...register("categoria")} placeholder="Ex: Corte" className="mt-1" />
            </div>
            <div>
              <Label>Preço (R$) *</Label>
              <Input {...register("preco", { required: true })} type="number" step="0.01" placeholder="0.00" className="mt-1" />
            </div>
          </div>
          <div>
            <Label>Duração (minutos)</Label>
            <Input {...register("duracaoMinutos")} type="number" placeholder="30" className="mt-1" />
          </div>
          <div>
            <Label>Descrição</Label>
            <Input {...register("descricao")} placeholder="Descrição opcional" className="mt-1" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={criar.isPending || atualizar.isPending}>{isEdit ? "Salvar" : "Criar Serviço"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Servicos() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editData, setEditData] = useState<any>(null);

  const { data: lista, isLoading, refetch } = trpc.servicos.list.useQuery({});

  const toggleAtivo = trpc.servicos.update.useMutation({
    onSuccess: () => { toast.success("Status atualizado"); refetch(); },
  });

  const deletar = trpc.servicos.delete.useMutation({
    onSuccess: () => { toast.success("Serviço removido"); refetch(); },
    onError: () => toast.error("Erro ao remover serviço"),
  });

  const openEdit = (s: any) => { setEditData(s); setDialogOpen(true); };
  const openNew = () => { setEditData(null); setDialogOpen(true); };

  const categorias = Array.from(new Set((lista ?? []).map((s: any) => s.categoria).filter(Boolean)));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Serviços"
        subtitle="Cadastro e gestão de serviços oferecidos"
        icon={<Package className="h-5 w-5" />}
        actions={
          <Button size="sm" onClick={openNew} className="gap-1.5">
            <Plus className="h-4 w-4" />
            Novo Serviço
          </Button>
        }
      />

      {/* Resumo por categoria */}
      {categorias.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {categorias.map((cat: any) => {
            const count = lista?.filter((s: any) => s.categoria === cat).length ?? 0;
            return (
              <span key={cat} className="text-xs px-3 py-1 rounded-full bg-primary/10 text-primary font-medium border border-primary/20">
                {cat} ({count})
              </span>
            );
          })}
        </div>
      )}

      <Card className="border-border shadow-vip">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="h-40 flex items-center justify-center">
              <div className="relative h-6 w-6"><div className="absolute inset-0 rounded-full border-2 border-primary/20" /><div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" /></div>
            </div>
          ) : !lista?.length ? (
            <EmptyState icon={<Package className="h-8 w-8" />} title="Nenhum serviço cadastrado" description="Adicione os serviços oferecidos pela barbearia." action={<Button size="sm" onClick={openNew}>Adicionar Serviço</Button>} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-border">
                  <TableHead className="text-xs text-muted-foreground">Nome</TableHead>
                  <TableHead className="text-xs text-muted-foreground">Categoria</TableHead>
                  <TableHead className="text-xs text-muted-foreground text-right">Preço</TableHead>
                  <TableHead className="text-xs text-muted-foreground text-right">Duração</TableHead>
                  <TableHead className="text-xs text-muted-foreground">Status</TableHead>
                  <TableHead className="text-xs text-muted-foreground"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lista.map((s: any) => (
                  <TableRow key={s.id} className="border-border hover:bg-muted/30">
                    <TableCell>
                      <div>
                        <p className="font-medium text-sm">{s.nome}</p>
                        {s.descricao && <p className="text-xs text-muted-foreground">{s.descricao}</p>}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{s.categoria ?? "—"}</TableCell>
                    <TableCell className="text-right text-sm font-semibold text-primary">{formatCurrency(Number(s.preco))}</TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground">{s.duracaoMinutos ? `${s.duracaoMinutos} min` : "—"}</TableCell>
                    <TableCell>
                      <Switch checked={s.ativo} onCheckedChange={(v) => toggleAtivo.mutate({ id: s.id, ativo: v })} className="scale-75" />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => openEdit(s)}>
                          <Edit className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-destructive hover:text-destructive" onClick={() => deletar.mutate({ id: s.id })}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ServicoDialog open={dialogOpen} onClose={() => setDialogOpen(false)} onSuccess={refetch} editData={editData} />
    </div>
  );
}
