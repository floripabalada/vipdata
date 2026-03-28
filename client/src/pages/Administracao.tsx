import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/EmptyState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Settings, Plus, Building2, MapPin, Users, Shield, Activity } from "lucide-react";
import { toast } from "sonner";
import { useForm } from "react-hook-form";

function NovaOrgDialog({ open, onClose, onSuccess }: { open: boolean; onClose: () => void; onSuccess: () => void }) {
  const { register, handleSubmit, reset } = useForm<{ nome: string; tenantKey: string }>();
  const criar = trpc.orgs.create.useMutation({
    onSuccess: () => { toast.success("Organização criada!"); reset(); onSuccess(); onClose(); },
    onError: () => toast.error("Erro ao criar organização"),
  });
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Nova Organização</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(d => criar.mutate(d))} className="space-y-4">
          <div>
            <Label>Nome *</Label>
            <Input {...register("nome", { required: true })} placeholder="Nome da organização" className="mt-1" />
          </div>
          <div>
            <Label>Chave (tenant key)</Label>
            <Input {...register("tenantKey")} placeholder="Ex: barbearia-vip" className="mt-1" />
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

function NovaUnidadeDialog({ open, onClose, onSuccess, orgs }: { open: boolean; onClose: () => void; onSuccess: () => void; orgs: any[] }) {
  const { register, handleSubmit, reset } = useForm<{ nome: string; orgId: string }>();
  const criar = trpc.units.create.useMutation({
    onSuccess: () => { toast.success("Unidade criada!"); reset(); onSuccess(); onClose(); },
    onError: () => toast.error("Erro ao criar unidade"),
  });
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Nova Unidade</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(d => criar.mutate({ nome: d.nome, orgId: Number(d.orgId) }))} className="space-y-4">
          <div>
            <Label>Nome *</Label>
            <Input {...register("nome", { required: true })} placeholder="Ex: Unidade Centro" className="mt-1" />
          </div>
          <div>
            <Label>Organização *</Label>
            <select {...register("orgId", { required: true })} className="w-full mt-1 h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Selecione...</option>
              {orgs.map((o: any) => <option key={o.id} value={o.id}>{o.nome}</option>)}
            </select>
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

export default function Administracao() {
  const { user } = useAuth();
  const [orgOpen, setOrgOpen] = useState(false);
  const [unitOpen, setUnitOpen] = useState(false);

  const { data: orgs, refetch: refetchOrgs } = trpc.orgs.list.useQuery();
  const { data: units, refetch: refetchUnits } = trpc.units.list.useQuery();
  const { data: users } = trpc.users.list.useQuery(undefined, { enabled: user?.role === "admin" });
  const { data: profiles } = trpc.users.profiles.useQuery(undefined, { enabled: user?.role === "admin" });
  const { data: auditLogs } = trpc.audit.log.useQuery({ limit: 50 }, { enabled: user?.role === "admin" });

  if (user?.role !== "admin") {
    return (
      <div className="space-y-6">
        <PageHeader title="Administração" icon={<Settings className="h-5 w-5" />} />
        <Card className="border-border">
          <CardContent className="py-12 text-center">
            <Shield className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
            <p className="font-semibold">Acesso Restrito</p>
            <p className="text-sm text-muted-foreground mt-1">Esta área é exclusiva para administradores do sistema.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Administração"
        subtitle="Gestão de organizações, unidades, usuários e auditoria"
        icon={<Settings className="h-5 w-5" />}
      />

      <Tabs defaultValue="orgs">
        <TabsList className="bg-muted/50 flex-wrap h-auto gap-1">
          <TabsTrigger value="orgs">Organizações</TabsTrigger>
          <TabsTrigger value="units">Unidades</TabsTrigger>
          <TabsTrigger value="users">Usuários</TabsTrigger>
          <TabsTrigger value="audit">Auditoria</TabsTrigger>
        </TabsList>

        {/* ORGANIZAÇÕES */}
        <TabsContent value="orgs" className="mt-4 space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setOrgOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Nova Organização
            </Button>
          </div>
          <Card className="border-border shadow-vip">
            <CardContent className="p-0">
              {!orgs?.length ? (
                <EmptyState icon={<Building2 className="h-8 w-8" />} title="Nenhuma organização" action={<Button size="sm" onClick={() => setOrgOpen(true)}>Criar Organização</Button>} />
              ) : (
                <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border">
                      <TableHead className="text-xs text-muted-foreground min-w-[60px]">ID</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[140px]">Nome</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[130px]">Tenant Key</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[80px]">Status</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[100px]">Criado em</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orgs.map((o: any) => (
                      <TableRow key={o.id} className="border-border hover:bg-muted/30">
                        <TableCell className="text-xs text-muted-foreground font-mono">{o.id}</TableCell>
                        <TableCell className="font-medium text-sm">{o.nome}</TableCell>
                        <TableCell className="text-sm text-muted-foreground font-mono">{o.tenantKey ?? "—"}</TableCell>
                        <TableCell>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${o.status === "active" ? "badge-success" : "badge-danger"}`}>
                            {o.status === "active" ? "Ativo" : "Inativo"}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{new Date(o.createdAt).toLocaleDateString("pt-BR")}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* UNIDADES */}
        <TabsContent value="units" className="mt-4 space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setUnitOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Nova Unidade
            </Button>
          </div>
          <Card className="border-border shadow-vip">
            <CardContent className="p-0">
              {!units?.length ? (
                <EmptyState icon={<MapPin className="h-8 w-8" />} title="Nenhuma unidade" action={<Button size="sm" onClick={() => setUnitOpen(true)}>Criar Unidade</Button>} />
              ) : (
                <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border">
                      <TableHead className="text-xs text-muted-foreground min-w-[60px]">ID</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[140px]">Nome</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[110px]">Organização</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[80px]">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {units.map((u: any) => (
                      <TableRow key={u.id} className="border-border hover:bg-muted/30">
                        <TableCell className="text-xs text-muted-foreground font-mono">{u.id}</TableCell>
                        <TableCell className="font-medium text-sm">{u.nome}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">ID {u.orgId}</TableCell>
                        <TableCell>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${u.status === "active" ? "badge-success" : "badge-danger"}`}>
                            {u.status === "active" ? "Ativo" : "Inativo"}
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

        {/* USUÁRIOS */}
        <TabsContent value="users" className="mt-4">
          <Card className="border-border shadow-vip">
            <CardContent className="p-0">
              {!users?.length ? (
                <EmptyState icon={<Users className="h-8 w-8" />} title="Nenhum usuário" description="Os usuários aparecerão aqui após o primeiro login." />
              ) : (
                <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border">
                      <TableHead className="text-xs text-muted-foreground min-w-[140px]">Usuário</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[160px]">E-mail</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[80px]">Papel</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[100px]">Último Login</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[100px]">Criado em</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((u: any) => (
                      <TableRow key={u.id} className="border-border hover:bg-muted/30">
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="h-7 w-7 rounded-full bg-primary/15 flex items-center justify-center text-primary text-xs font-bold">
                              {(u.name ?? "U")[0]?.toUpperCase()}
                            </div>
                            <span className="font-medium text-sm">{u.name ?? "—"}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{u.email ?? "—"}</TableCell>
                        <TableCell>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${u.role === "admin" ? "badge-warning" : "badge-info"}`}>
                            {u.role === "admin" ? "Admin" : "Usuário"}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {u.lastSignedIn ? new Date(u.lastSignedIn).toLocaleDateString("pt-BR") : "—"}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {new Date(u.createdAt).toLocaleDateString("pt-BR")}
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

        {/* AUDITORIA */}
        <TabsContent value="audit" className="mt-4">
          <Card className="border-border shadow-vip">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                <Activity className="h-4 w-4" />
                Log de Auditoria
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {!auditLogs?.length ? (
                <div className="py-10 text-center text-muted-foreground text-sm">Nenhum evento registrado</div>
              ) : (
                <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border">
                      <TableHead className="text-xs text-muted-foreground min-w-[130px]">Data/Hora</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[80px]">Ação</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[100px]">Tabela</TableHead>
                      <TableHead className="text-xs text-muted-foreground min-w-[120px]">Usuário</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {auditLogs.map((log: any) => (
                      <TableRow key={log.id} className="border-border hover:bg-muted/30">
                        <TableCell className="text-xs text-muted-foreground font-mono">
                          {new Date(log.createdAt).toLocaleString("pt-BR")}
                        </TableCell>
                        <TableCell>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                            log.acao === "create" ? "badge-success" :
                            log.acao === "delete" ? "badge-danger" : "badge-info"
                          }`}>
                            {log.acao}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm font-mono">{log.tabela ?? "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">ID {log.userId ?? "—"}</TableCell>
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

      <NovaOrgDialog open={orgOpen} onClose={() => setOrgOpen(false)} onSuccess={refetchOrgs} />
      <NovaUnidadeDialog open={unitOpen} onClose={() => setUnitOpen(false)} onSuccess={refetchUnits} orgs={orgs ?? []} />
    </div>
  );
}
