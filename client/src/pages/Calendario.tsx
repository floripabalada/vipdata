import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useUnit } from "@/contexts/UnitContext";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, isSameDay, isSameMonth, addMonths, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function NovoFeriadoDialog({ open, onClose, onSuccess }: { open: boolean; onClose: () => void; onSuccess: () => void }) {
  const { register, handleSubmit, reset } = useForm<{ nome: string; data: string; tipo: string; recorrente: boolean }>();
  const criar = trpc.feriados.create.useMutation({
    onSuccess: () => { toast.success("Feriado criado!"); reset(); onSuccess(); onClose(); },
    onError: () => toast.error("Erro ao criar feriado"),
  });
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Novo Feriado</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(d => criar.mutate({ nome: d.nome, data: d.data, tipo: d.tipo as any, recorrente: d.recorrente }))} className="space-y-4">
          <div>
            <Label>Nome *</Label>
            <Input {...register("nome", { required: true })} placeholder="Ex: Natal" className="mt-1" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Data *</Label>
              <Input {...register("data", { required: true })} type="date" className="mt-1" />
            </div>
            <div>
              <Label>Tipo</Label>
              <select {...register("tipo")} className="w-full mt-1 h-9 rounded-md border border-input bg-background px-3 text-sm">
                <option value="nacional">Nacional</option>
                <option value="estadual">Estadual</option>
                <option value="municipal">Municipal</option>
                <option value="customizado">Customizado</option>
              </select>
            </div>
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

export default function Calendario() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [feriadoOpen, setFeriadoOpen] = useState(false);
  const { activeOrgId } = useUnit();
  const orgFilter = activeOrgId ? { orgId: activeOrgId } : {};

  const mesStr = format(currentDate, "yyyy-MM");
  const { data: folgas } = trpc.folgas.list.useQuery({ mes: mesStr, ...orgFilter });
  const { data: feriados, refetch: refetchFeriados } = trpc.feriados.list.useQuery(orgFilter);

  const dias = useMemo(() => {
    const inicio = startOfMonth(currentDate);
    const fim = endOfMonth(currentDate);
    return eachDayOfInterval({ start: inicio, end: fim });
  }, [currentDate]);

  const primeirosDia = getDay(startOfMonth(currentDate));

  const getFolgasNoDia = (dia: Date) => {
    return (folgas ?? []).filter((f: any) => isSameDay(new Date(String(f.data) + "T00:00:00"), dia));
  };

  const getFeriadosNoDia = (dia: Date) => {
    return (feriados ?? []).filter((f: any) => {
      const fd = new Date(String(f.data) + "T00:00:00");
      if (f.recorrente) return fd.getMonth() === dia.getMonth() && fd.getDate() === dia.getDate();
      return isSameDay(fd, dia);
    });
  };

  const deleteFeriado = trpc.feriados.delete.useMutation({
    onSuccess: () => { toast.success("Feriado removido"); refetchFeriados(); },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendário Operacional"
        subtitle="Folgas, feriados e disponibilidade da equipe"
        icon={<CalendarDays className="h-5 w-5" />}
        actions={
          <Button size="sm" onClick={() => setFeriadoOpen(true)} className="gap-1.5">
            <Plus className="h-4 w-4" />
            Novo Feriado
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Calendário */}
        <Card className="border-border shadow-vip lg:col-span-2">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold capitalize">
                {format(currentDate, "MMMM yyyy", { locale: ptBR })}
              </CardTitle>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setCurrentDate(subMonths(currentDate, 1))}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setCurrentDate(addMonths(currentDate, 1))}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {/* Cabeçalho dias da semana */}
            <div className="grid grid-cols-7 mb-2">
              {DIAS_SEMANA.map(d => (
                <div key={d} className="text-center text-xs text-muted-foreground font-medium py-1">{d}</div>
              ))}
            </div>
            {/* Grid de dias */}
            <div className="grid grid-cols-7 gap-1">
              {/* Espaços vazios antes do primeiro dia */}
              {Array.from({ length: primeirosDia }).map((_, i) => <div key={`empty-${i}`} />)}
              {dias.map(dia => {
                const folgasDia = getFolgasNoDia(dia);
                const feriadosDia = getFeriadosNoDia(dia);
                const hoje = isSameDay(dia, new Date());
                return (
                  <div
                    key={dia.toISOString()}
                    className={`min-h-12 p-1 rounded-md border text-xs transition-all ${
                      hoje ? "border-primary bg-primary/10" :
                      feriadosDia.length > 0 ? "border-[oklch(0.55_0.22_25/0.3)] bg-[oklch(0.55_0.22_25/0.05)]" :
                      folgasDia.length > 0 ? "border-[oklch(0.72_0.13_78/0.3)] bg-[oklch(0.72_0.13_78/0.05)]" :
                      "border-border hover:border-primary/30"
                    }`}
                  >
                    <span className={`font-medium ${hoje ? "text-primary" : "text-foreground"}`}>
                      {format(dia, "d")}
                    </span>
                    {feriadosDia.map((f: any) => (
                      <div key={f.id} className="text-[9px] text-[oklch(0.55_0.22_25)] truncate leading-tight mt-0.5">{f.nome}</div>
                    ))}
                    {folgasDia.map((f: any) => (
                      <div key={f.id} className="text-[9px] text-primary truncate leading-tight mt-0.5">Folga</div>
                    ))}
                  </div>
                );
              })}
            </div>
            {/* Legenda */}
            <div className="flex gap-4 mt-3 pt-3 border-t border-border">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <div className="h-2.5 w-2.5 rounded-sm bg-primary/20 border border-primary" />
                Hoje
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <div className="h-2.5 w-2.5 rounded-sm bg-[oklch(0.72_0.13_78/0.15)] border border-[oklch(0.72_0.13_78/0.5)]" />
                Folga
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <div className="h-2.5 w-2.5 rounded-sm bg-[oklch(0.55_0.22_25/0.1)] border border-[oklch(0.55_0.22_25/0.5)]" />
                Feriado
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Feriados */}
        <Card className="border-border shadow-vip">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
              Feriados Cadastrados
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {!feriados?.length ? (
              <p className="text-sm text-muted-foreground text-center py-4">Nenhum feriado cadastrado</p>
            ) : (
              feriados.map((f: any) => (
                <div key={f.id} className="flex items-center justify-between gap-2 p-2 rounded-md bg-muted/30 border border-border">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{f.nome}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(String(f.data) + "T00:00:00").toLocaleDateString("pt-BR")} · {f.tipo}
                      {f.recorrente && " · recorrente"}
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" className="h-6 text-xs text-destructive hover:text-destructive shrink-0" onClick={() => deleteFeriado.mutate({ id: f.id })}>
                    Remover
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <NovoFeriadoDialog open={feriadoOpen} onClose={() => setFeriadoOpen(false)} onSuccess={refetchFeriados} />
    </div>
  );
}
