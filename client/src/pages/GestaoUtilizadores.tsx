import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useUnit } from "@/contexts/UnitContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { UserPlus, Shield, Building2, Key, ToggleLeft, ToggleRight, Pencil } from "lucide-react";

export default function GestaoUtilizadores() {
  const { orgs } = useUnit();
  
  const utils = trpc.useUtils();

  const { data: gestores, isLoading } = trpc.gestores.listar.useQuery();

  const criarMutation = trpc.gestores.criar.useMutation({
    onSuccess: () => {
      toast.success("Gestor criado com sucesso.");
      utils.gestores.listar.invalidate();
      setOpenCriar(false);
      setForm({ name: "", email: "", password: "", orgIds: [] });
    },
    onError: (e) => toast.error(e.message),
  });

  const toggleMutation = trpc.gestores.toggleActivo.useMutation({
    onSuccess: () => utils.gestores.listar.invalidate(),
    onError: (e) => toast.error(e.message),
  });

  const actualizarUnidadesMutation = trpc.gestores.actualizarUnidades.useMutation({
    onSuccess: () => {
      toast.success("Permissões guardadas com sucesso.");
      utils.gestores.listar.invalidate();
      setOpenEditar(false);
    },
    onError: (e) => toast.error(e.message),
  });

  const redefinirSenhaMutation = trpc.gestores.redefinirSenha.useMutation({
    onSuccess: () => {
      toast.success("Nova senha guardada com sucesso.");
      setOpenSenha(false);
      setNovaSenha("");
    },
    onError: (e) => toast.error(e.message),
  });

  const [openCriar, setOpenCriar] = useState(false);
  const [openEditar, setOpenEditar] = useState(false);
  const [openSenha, setOpenSenha] = useState(false);
  const [gestorSelecionado, setGestorSelecionado] = useState<{ id: number; name: string | null; orgIds: number[] } | null>(null);
  const [novaSenha, setNovaSenha] = useState("");
  const [editOrgIds, setEditOrgIds] = useState<number[]>([]);

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    orgIds: [] as number[],
  });

  const toggleOrgId = (orgId: number, list: number[], setList: (ids: number[]) => void) => {
    setList(list.includes(orgId) ? list.filter(id => id !== orgId) : [...list, orgId]);
  };

  return (
    <div className="p-6 space-y-6">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
            Gestão de Utilizadores
          </h1>
          <p className="text-sm text-muted-foreground mt-1" style={{ fontFamily: "'Manrope', sans-serif" }}>
            Crie contas de acesso para gestores de unidade e defina as suas permissões.
          </p>
        </div>
        <Dialog open={openCriar} onOpenChange={setOpenCriar}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <UserPlus className="h-4 w-4" />
              Novo Gestor
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                Criar Gestor de Unidade
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="space-y-1">
                <Label htmlFor="name">Nome completo</Label>
                <Input
                  id="name"
                  placeholder="Ex: João Silva"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="gestor@barbeariavip.com"
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="password">Senha (mínimo 6 caracteres)</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Unidades com acesso</Label>
                <div className="border border-border rounded-sm max-h-48 overflow-y-auto p-2 space-y-1">
                  {orgs.map(org => (
                    <div key={org.id} className="flex items-center gap-2 py-1 px-1 hover:bg-accent/30 rounded">
                      <Checkbox
                        id={`org-${org.id}`}
                        checked={form.orgIds.includes(org.id)}
                        onCheckedChange={() => toggleOrgId(org.id, form.orgIds, ids => setForm(f => ({ ...f, orgIds: ids })))}
                      />
                      <label htmlFor={`org-${org.id}`} className="text-sm cursor-pointer flex-1 truncate">
                        {org.nome}
                      </label>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  {form.orgIds.length === 0 ? "Nenhuma unidade seleccionada" : `${form.orgIds.length} unidade(s) seleccionada(s)`}
                </p>
              </div>
              <div className="flex gap-2 pt-2">
                <Button
                  className="flex-1"
                  onClick={() => criarMutation.mutate(form)}
                  disabled={!form.name || !form.email || !form.password || criarMutation.isPending}
                >
                  {criarMutation.isPending ? "A criar..." : "Criar Gestor"}
                </Button>
                <Button variant="outline" onClick={() => setOpenCriar(false)}>
                  Cancelar
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Nota de acesso master */}
      <div className="flex items-start gap-3 p-4 rounded-sm border border-primary/20 bg-primary/5">
        <Shield className="h-5 w-5 text-primary shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-primary" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
            Conta Master
          </p>
          <p className="text-xs text-muted-foreground mt-0.5" style={{ fontFamily: "'Manrope', sans-serif" }}>
            A sua conta de administrador tem acesso total a todas as unidades. Os gestores criados aqui só vêem as unidades que lhes forem atribuídas.
          </p>
        </div>
      </div>

      {/* Tabela de gestores */}
      <div className="border border-border rounded-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-card/50">
              <TableHead style={{ fontFamily: "'Manrope', sans-serif" }}>Nome</TableHead>
              <TableHead style={{ fontFamily: "'Manrope', sans-serif" }}>Email</TableHead>
              <TableHead style={{ fontFamily: "'Manrope', sans-serif" }}>Unidades</TableHead>
              <TableHead style={{ fontFamily: "'Manrope', sans-serif" }}>Estado</TableHead>
              <TableHead style={{ fontFamily: "'Manrope', sans-serif" }}>Último acesso</TableHead>
              <TableHead style={{ fontFamily: "'Manrope', sans-serif" }}>Acções</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                  A carregar...
                </TableCell>
              </TableRow>
            ) : !gestores || gestores.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12">
                  <div className="flex flex-col items-center gap-2">
                    <UserPlus className="h-8 w-8 text-muted-foreground/40" />
                    <p className="text-sm text-muted-foreground">Nenhum gestor criado ainda.</p>
                    <p className="text-xs text-muted-foreground">Clique em "Novo Gestor" para criar o primeiro acesso.</p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              gestores.map(g => (
                <TableRow key={g.id}>
                  <TableCell className="font-medium" style={{ fontFamily: "'Manrope', sans-serif" }}>
                    {g.name ?? "—"}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground" style={{ fontFamily: "'Manrope', sans-serif" }}>
                    {g.email}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1 max-w-xs">
                      {g.orgs.length === 0 ? (
                        <span className="text-xs text-muted-foreground">Nenhuma</span>
                      ) : g.orgs.length <= 2 ? (
                        g.orgs.map(o => (
                          <Badge key={o.id} variant="outline" className="text-xs border-primary/30 text-primary">
                            {o.nome}
                          </Badge>
                        ))
                      ) : (
                        <>
                          <Badge variant="outline" className="text-xs border-primary/30 text-primary">
                            {g.orgs[0].nome}
                          </Badge>
                          <Badge variant="outline" className="text-xs border-muted-foreground/30 text-muted-foreground">
                            +{g.orgs.length - 1} mais
                          </Badge>
                        </>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={g.isActive ? "default" : "secondary"}
                      className={g.isActive ? "bg-primary/20 text-primary border-primary/30" : ""}
                    >
                      {g.isActive ? "Activo" : "Inactivo"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground" style={{ fontFamily: "'Manrope', sans-serif" }}>
                    {g.lastSignedIn ? new Date(g.lastSignedIn).toLocaleDateString("pt-BR") : "—"}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      {/* Editar unidades */}
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Editar unidades"
                        onClick={() => {
                          setGestorSelecionado({ id: g.id, name: g.name, orgIds: g.orgs.map(o => o.id) });
                          setEditOrgIds(g.orgs.map(o => o.id));
                          setOpenEditar(true);
                        }}
                      >
                        <Building2 className="h-4 w-4" />
                      </Button>
                      {/* Redefinir senha */}
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Redefinir senha"
                        onClick={() => {
                          setGestorSelecionado({ id: g.id, name: g.name, orgIds: g.orgs.map(o => o.id) });
                          setOpenSenha(true);
                        }}
                      >
                        <Key className="h-4 w-4" />
                      </Button>
                      {/* Activar/desactivar */}
                      <Button
                        variant="ghost"
                        size="icon"
                        title={g.isActive ? "Desactivar conta" : "Activar conta"}
                        onClick={() => toggleMutation.mutate({ userId: g.id, isActive: !g.isActive })}
                      >
                        {g.isActive
                          ? <ToggleRight className="h-4 w-4 text-primary" />
                          : <ToggleLeft className="h-4 w-4 text-muted-foreground" />
                        }
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Dialog: Editar unidades */}
      <Dialog open={openEditar} onOpenChange={setOpenEditar}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
              Unidades de {gestorSelecionado?.name ?? "Gestor"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <p className="text-sm text-muted-foreground" style={{ fontFamily: "'Manrope', sans-serif" }}>
              Seleccione as unidades a que este gestor terá acesso.
            </p>
            <div className="border border-border rounded-sm max-h-64 overflow-y-auto p-2 space-y-1">
              {orgs.map(org => (
                <div key={org.id} className="flex items-center gap-2 py-1 px-1 hover:bg-accent/30 rounded">
                  <Checkbox
                    id={`edit-org-${org.id}`}
                    checked={editOrgIds.includes(org.id)}
                    onCheckedChange={() => toggleOrgId(org.id, editOrgIds, setEditOrgIds)}
                  />
                  <label htmlFor={`edit-org-${org.id}`} className="text-sm cursor-pointer flex-1 truncate">
                    {org.nome}
                  </label>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {editOrgIds.length === 0 ? "Nenhuma unidade seleccionada" : `${editOrgIds.length} unidade(s) seleccionada(s)`}
            </p>
            <div className="flex gap-2 pt-2">
              <Button
                className="flex-1"
                onClick={() => gestorSelecionado && actualizarUnidadesMutation.mutate({ userId: gestorSelecionado.id, orgIds: editOrgIds })}
                disabled={actualizarUnidadesMutation.isPending}
              >
                {actualizarUnidadesMutation.isPending ? "A guardar..." : "Guardar Permissões"}
              </Button>
              <Button variant="outline" onClick={() => setOpenEditar(false)}>Cancelar</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: Redefinir senha */}
      <Dialog open={openSenha} onOpenChange={setOpenSenha}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
              Redefinir Senha — {gestorSelecionado?.name ?? "Gestor"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div className="space-y-1">
              <Label htmlFor="nova-senha">Nova senha (mínimo 6 caracteres)</Label>
              <Input
                id="nova-senha"
                type="password"
                placeholder="••••••••"
                value={novaSenha}
                onChange={e => setNovaSenha(e.target.value)}
              />
            </div>
            <div className="flex gap-2 pt-2">
              <Button
                className="flex-1"
                onClick={() => gestorSelecionado && redefinirSenhaMutation.mutate({ userId: gestorSelecionado.id, newPassword: novaSenha })}
                disabled={novaSenha.length < 6 || redefinirSenhaMutation.isPending}
              >
                {redefinirSenhaMutation.isPending ? "A guardar..." : "Redefinir Senha"}
              </Button>
              <Button variant="outline" onClick={() => setOpenSenha(false)}>Cancelar</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
