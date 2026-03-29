import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useUnit } from "@/contexts/UnitContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { DateRangePicker } from "@/components/DateRangePicker";
import {
  RefreshCw, Database, Users, Scissors, ShoppingBag,
  CheckCircle, XCircle, Clock, Play, Zap,
  Building2, AlertCircle, Timer, Activity
} from "lucide-react";

// ─── Helpers ──────────────────────────────────────────────────────────────────
function today(): string {
  return new Date().toISOString().split("T")[0];
}
function firstDayOfMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}
function formatMs(ms: number | null): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}
function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit"
  });
}
function timeUntil(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const diff = new Date(d).getTime() - Date.now();
  if (diff <= 0) return "agora";
  const mins = Math.floor(diff / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  if (mins > 0) return `${mins}min ${secs}s`;
  return `${secs}s`;
}

type UnitStatus = "idle" | "running" | "success" | "error";

function StatusBadge({ status }: { status: UnitStatus }) {
  if (status === "running") return (
    <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30 gap-1">
      <RefreshCw className="h-3 w-3 animate-spin" /> A sincronizar
    </Badge>
  );
  if (status === "success") return (
    <Badge className="bg-green-500/20 text-green-400 border-green-500/30 gap-1">
      <CheckCircle className="h-3 w-3" /> Concluído
    </Badge>
  );
  if (status === "error") return (
    <Badge className="bg-red-500/20 text-red-400 border-red-500/30 gap-1">
      <XCircle className="h-3 w-3" /> Erro
    </Badge>
  );
  return (
    <Badge className="bg-muted/50 text-muted-foreground border-border gap-1">
      <Clock className="h-3 w-3" /> Aguardando
    </Badge>
  );
}

// ─── Componente Principal ─────────────────────────────────────────────────────
export default function Sincronizacao() {
  const { activeOrgId, activeOrg } = useUnit();
  const [inicio, setInicio] = useState(firstDayOfMonth());
  const [fim, setFim] = useState(today());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [syncResult, setSyncResult] = useState<any>(null);

  // ── Queries ──
  const statsQuery = trpc.sync.stats.useQuery(undefined, { refetchInterval: 30_000 });
  const historyQuery = trpc.sync.history.useQuery({ limit: 10 });
  const autoSyncQuery = trpc.sync.autoSyncStatus.useQuery(undefined, {
    refetchInterval: 5_000,
  });

  // ── Mutations ──
  const syncMutation = trpc.sync.execute.useMutation({
    onSuccess: (data) => {
      setSyncResult(data);
      if (data.ok) {
        toast.success(`Sincronização concluída! ${data.inserted_count} registros inseridos`);
        statsQuery.refetch();
        historyQuery.refetch();
        autoSyncQuery.refetch();
      } else {
        toast.error(`Erro: ${data.error}`);
      }
    },
    onError: (err) => toast.error(`Erro: ${err.message}`),
  });

  const triggerOrgMutation = trpc.sync.triggerOrgSync.useMutation({
    onSuccess: () => {
      toast.success(`Sincronização de ${activeOrg?.nome ?? "unidade"} iniciada! (últimos 13 meses)`);
      setTimeout(() => autoSyncQuery.refetch(), 1000);
    },
    onError: (err) => toast.error(`Erro: ${err.message}`),
  });

  const triggerAllMutation = trpc.sync.triggerAllSync.useMutation({
    onSuccess: () => {
      toast.success("Sincronização de todas as unidades iniciada! (últimos 13 meses)");
      setTimeout(() => autoSyncQuery.refetch(), 1000);
    },
    onError: (err) => toast.error(`Erro: ${err.message}`),
  });

  const triggerFullHistoryMutation = trpc.sync.triggerFullHistorySync.useMutation({
    onSuccess: () => {
      toast.success("Sincronização histórica completa de todas as unidades iniciada! Pode demorar vários minutos.", { duration: 8000 });
      setTimeout(() => autoSyncQuery.refetch(), 1000);
    },
    onError: (err) => toast.error(`Erro: ${err.message}`),
  });

  const triggerFullHistoryOrgMutation = trpc.sync.triggerFullHistoryOrgSync.useMutation({
    onSuccess: () => {
      toast.success(`Sincronização histórica completa de ${activeOrg?.nome ?? "unidade"} iniciada! Pode demorar vários minutos.`, { duration: 8000 });
      setTimeout(() => autoSyncQuery.refetch(), 1000);
    },
    onError: (err) => toast.error(`Erro: ${err.message}`),
  });

  const dimMutation = trpc.sync.updateDimensoes.useMutation({
    onSuccess: (data) => {
      if (data.ok) {
        toast.success("Dimensões actualizadas!");
        statsQuery.refetch();
      } else {
        toast.error(`Erro: ${data.error}`);
      }
    },
    onError: (err) => toast.error(`Erro: ${err.message}`),
  });

  const stats = statsQuery.data;
  const autoSync = autoSyncQuery.data;
  const units = autoSync?.units ?? [];

  const runningCount = units.filter(u => u.status === "running").length;
  const successCount = units.filter(u => u.status === "success").length;
  const errorCount = units.filter(u => u.status === "error").length;
  const idleCount = units.filter(u => u.status === "idle").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Sincronização de Dados</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Sincronização automática a cada 30 minutos — {units.length} unidades activas
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => { statsQuery.refetch(); autoSyncQuery.refetch(); historyQuery.refetch(); }}
            disabled={statsQuery.isFetching}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${statsQuery.isFetching ? "animate-spin" : ""}`} />
            Actualizar
          </Button>
          <Button
            size="sm"
            onClick={() => {
              if (activeOrgId) {
                triggerOrgMutation.mutate({ orgId: activeOrgId });
              } else {
                triggerAllMutation.mutate();
              }
            }}
            disabled={triggerOrgMutation.isPending || triggerAllMutation.isPending || triggerFullHistoryMutation.isPending || triggerFullHistoryOrgMutation.isPending || autoSync?.isRunning}
            className="bg-primary text-primary-foreground hover:opacity-90"
          >
            <Zap className="h-4 w-4 mr-2" />
            {autoSync?.isRunning ? "A sincronizar..." : activeOrgId ? `Sincronizar ${activeOrg?.nome ?? "Unidade"} (13 meses)` : "Sincronizar Tudo (13 meses)"}
          </Button>
        </div>
      </div>

      {/* Bloco de Importação Histórica — separado para evitar confusão */}
      <Card className="border-amber-500/40 bg-amber-500/5">
        <CardContent className="py-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <Database className="h-5 w-5 text-amber-400 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {activeOrgId ? `Importar Histórico Completo — ${activeOrg?.nome ?? "Unidade"}` : "Importar Histórico Completo (Todas as Unidades)"}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {activeOrgId
                    ? `Busca todos os dados de ${activeOrg?.nome ?? "esta unidade"} desde 2014. Pode demorar vários minutos.`
                    : "Busca todos os dados de todas as 31 unidades desde 2014. Pode demorar 4–5 horas. Não feche o sistema."}
                </p>
              </div>
            </div>
            <Button
              size="sm"
              onClick={() => {
                if (activeOrgId) {
                  triggerFullHistoryOrgMutation.mutate({ orgId: activeOrgId });
                } else {
                  triggerFullHistoryMutation.mutate();
                }
              }}
              disabled={triggerOrgMutation.isPending || triggerAllMutation.isPending || triggerFullHistoryMutation.isPending || triggerFullHistoryOrgMutation.isPending || autoSync?.isRunning}
              className="bg-amber-500 hover:bg-amber-600 text-black font-semibold shrink-0"
            >
              <Database className="h-4 w-4 mr-2" />
              {(triggerFullHistoryMutation.isPending || triggerFullHistoryOrgMutation.isPending)
                ? "A importar histórico..."
                : activeOrgId
                  ? `Iniciar Histórico — ${activeOrg?.nome ?? "Unidade"}`
                  : "Iniciar Histórico Completo (Todas)"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Painel de Estado Global do Auto-Sync */}
      <Card className="bg-card border-border">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-primary" />
              <CardTitle className="text-base">Estado da Sincronização Automática</CardTitle>
            </div>
            {autoSync?.isRunning ? (
              <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30 gap-1">
                <RefreshCw className="h-3 w-3 animate-spin" /> Em execução
              </Badge>
            ) : (
              <Badge className="bg-green-500/20 text-green-400 border-green-500/30 gap-1">
                <CheckCircle className="h-3 w-3" /> Scheduler activo
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
            <div className="bg-muted/30 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-amber-400">{runningCount}</div>
              <div className="text-xs text-muted-foreground mt-1">A sincronizar</div>
            </div>
            <div className="bg-muted/30 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-green-400">{successCount}</div>
              <div className="text-xs text-muted-foreground mt-1">Concluídas</div>
            </div>
            <div className="bg-muted/30 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-red-400">{errorCount}</div>
              <div className="text-xs text-muted-foreground mt-1">Com erro</div>
            </div>
            <div className="bg-muted/30 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-muted-foreground">{idleCount}</div>
              <div className="text-xs text-muted-foreground mt-1">Aguardando</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-muted-foreground">
            <div className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              Última execução: {formatDate(autoSync?.lastJobStartedAt)}
            </div>
            <div className="flex items-center gap-1">
              <Timer className="h-3 w-3" />
              Próxima em: {timeUntil(autoSync?.nextJobAt)}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Grid de Unidades */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Building2 className="h-4 w-4 text-primary" />
            Estado por Unidade ({units.length})
          </h2>
          <span className="text-xs text-muted-foreground">
            Actualiza automaticamente a cada 5s
          </span>
        </div>

        {autoSyncQuery.isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-24 bg-muted/30 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {units.map((unit) => (
              <Card
                key={unit.orgId}
                className={`bg-card border-border transition-all duration-300 ${
                  unit.status === "running" ? "border-amber-500/50 shadow-amber-500/10 shadow-md" :
                  unit.status === "error" ? "border-red-500/30" :
                  unit.status === "success" ? "border-green-500/20" : ""
                }`}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1 min-w-0 mr-2">
                      <p className="text-sm font-medium text-foreground truncate">{unit.orgNome}</p>
                      <p className="text-xs text-muted-foreground">ID: {unit.apiUnidadeId}</p>
                    </div>
                    <StatusBadge status={unit.status as UnitStatus} />
                  </div>

                  {unit.status === "running" && (
                    <div className="mt-2">
                      <div className="h-1 bg-muted rounded-full overflow-hidden">
                        <div className="h-full bg-amber-400 rounded-full animate-pulse w-3/4" />
                      </div>
                    </div>
                  )}

                  {unit.status === "error" && unit.lastError && (
                    <div className="mt-2 flex items-start gap-1">
                      <AlertCircle className="h-3 w-3 text-red-400 mt-0.5 shrink-0" />
                      <p className="text-xs text-red-400 line-clamp-2">{unit.lastError}</p>
                    </div>
                  )}

                  {unit.status !== "error" && (
                    <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                      {unit.insertedCount > 0 && (
                        <span className="text-green-400">+{unit.insertedCount} registros</span>
                      )}
                      {unit.fetchedCount > 0 && (
                        <span>{unit.fetchedCount} buscados</span>
                      )}
                      {unit.durationMs != null && (
                        <span>{formatMs(unit.durationMs)}</span>
                      )}
                    </div>
                  )}

                  <div className="mt-1 text-xs text-muted-foreground">
                    Última sync: {formatDate(unit.lastRunAt)}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Separator />

      {/* Sincronização Manual da Unidade Seleccionada */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Play className="h-4 w-4 text-primary" />
            Sincronização Manual — {activeOrg?.nome ?? "Unidade Seleccionada"}
          </CardTitle>
          <CardDescription>
            Sincronize um período específico para a unidade actualmente seleccionada na sidebar
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <DateRangePicker
            startDate={inicio}
            endDate={fim}
            onChange={(s, e) => { setInicio(s); setFim(e); }}
          />

          <div className="flex gap-3 flex-wrap">
            <Button
              onClick={() => syncMutation.mutate({
                inicio, fim,
                orgId: activeOrgId ?? undefined,
                unidadeId: activeOrg?.apiUnidadeId ?? undefined,
                hashOverride: activeOrg?.apiHash ?? undefined,
              })}
              disabled={syncMutation.isPending}
              className="bg-primary text-primary-foreground"
            >
              {syncMutation.isPending ? (
                <><RefreshCw className="h-4 w-4 mr-2 animate-spin" /> A sincronizar...</>
              ) : (
                <><Play className="h-4 w-4 mr-2" /> Sincronizar Período</>
              )}
            </Button>
            <Button
              variant="outline"
              onClick={() => dimMutation.mutate({ inicio, fim, orgId: activeOrgId ?? undefined })}
              disabled={dimMutation.isPending}
            >
              {dimMutation.isPending ? (
                <><RefreshCw className="h-4 w-4 mr-2 animate-spin" /> A actualizar...</>
              ) : (
                <><Database className="h-4 w-4 mr-2" /> Actualizar Dimensões</>
              )}
            </Button>
          </div>

          {syncResult && (
            <div className={`rounded-lg p-4 text-sm ${syncResult.ok ? "bg-green-500/10 border border-green-500/20 text-green-400" : "bg-red-500/10 border border-red-500/20 text-red-400"}`}>
              {syncResult.ok ? (
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4" />
                  <span>
                    {syncResult.inserted_count} inseridos · {syncResult.fetched_count} buscados ·{" "}
                    {formatMs(syncResult.total_ms)}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <XCircle className="h-4 w-4" />
                  <span>{syncResult.error}</span>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Estatísticas do Banco */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Vendas Raw", value: stats?.vendas_raw ?? 0, icon: Database, color: "text-amber-400" },
          { label: "Clientes", value: stats?.clientes ?? 0, icon: Users, color: "text-blue-400" },
          { label: "Colaboradores", value: stats?.colaboradores ?? 0, icon: Scissors, color: "text-green-400" },
          { label: "Produtos", value: stats?.produtos ?? 0, icon: ShoppingBag, color: "text-purple-400" },
        ].map((item) => (
          <Card key={item.label} className="bg-card border-border">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-muted-foreground">{item.label}</span>
                <item.icon className={`h-4 w-4 ${item.color}`} />
              </div>
              <div className="text-2xl font-bold text-foreground">
                {statsQuery.isLoading ? "..." : item.value.toLocaleString("pt-BR")}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Histórico de Sincronizações */}
      {historyQuery.data && historyQuery.data.length > 0 && (
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="text-base">Histórico Recente</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {historyQuery.data.map((log) => (
                <div key={log.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                  <div className="flex items-center gap-3">
                    {log.status === "success" ? (
                      <CheckCircle className="h-4 w-4 text-green-400 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-400 shrink-0" />
                    )}
                    <div>
                      <p className="text-sm text-foreground">
                        {String(log.periodoInicio)} → {String(log.periodoFim)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {log.insertedCount} inseridos · {log.fetchedCount} buscados
                        {log.orgId ? ` · Org #${log.orgId}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">{formatDate(log.createdAt)}</p>
                    {log.durationMs && (
                      <p className="text-xs text-muted-foreground">{formatMs(log.durationMs)}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
