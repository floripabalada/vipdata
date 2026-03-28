import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useUnit } from "@/contexts/UnitContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import {
  RefreshCw, Database, Users, Scissors, ShoppingBag,
  CheckCircle, XCircle, AlertTriangle, Clock, Play, Eye,
  TrendingUp, TrendingDown, Minus, ArrowRight, Info
} from "lucide-react";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function today(): string {
  return new Date().toISOString().split("T")[0];
}

function firstDayOfMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

function formatMs(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

// ─── Componente Principal ─────────────────────────────────────────────────────

export default function Sincronizacao() {
  const { user } = useAuth();
  const { activeOrgId, activeOrg } = useUnit();
  const [inicio, setInicio] = useState(firstDayOfMonth());
  const [fim, setFim] = useState(today());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [auditResult, setAuditResult] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [syncResult, setSyncResult] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [dimResult, setDimResult] = useState<any>(null);

  // Queries
  const statsQuery = trpc.sync.stats.useQuery(undefined, { refetchInterval: 30_000 });
  const historyQuery = trpc.sync.history.useQuery({ limit: 15 });

  // Mutations
  const auditMutation = trpc.sync.audit.useMutation({
    onSuccess: (data) => {
      setAuditResult(data);
      if (data.ok) {
        toast.success(`Auditoria concluída: ${data.incoming?.api_rows_received ?? 0} registros encontrados na API`);
      } else {
        toast.error(`Erro na auditoria: ${data.error}`);
      }
    },
    onError: (err) => toast.error(`Erro: ${err.message}`),
  });

  const syncMutation = trpc.sync.execute.useMutation({
    onSuccess: (data) => {
      setSyncResult(data);
      if (data.ok) {
        toast.success(`Sincronização concluída! ${data.inserted_count} registros inseridos`);
        statsQuery.refetch();
        historyQuery.refetch();
      } else {
        toast.error(`Erro na sincronização: ${data.error}`);
      }
    },
    onError: (err) => toast.error(`Erro: ${err.message}`),
  });

  const dimMutation = trpc.sync.updateDimensoes.useMutation({
    onSuccess: (data) => {
      setDimResult(data);
      if (data.ok) {
        toast.success("Dimensões actualizadas com sucesso!");
        statsQuery.refetch();
      } else {
        toast.error(`Erro: ${data.error}`);
      }
    },
    onError: (err) => toast.error(`Erro: ${err.message}`),
  });

  const isLoading = auditMutation.isPending || syncMutation.isPending || dimMutation.isPending;
  const stats = statsQuery.data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Sincronização de Dados</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Integração com a API externa de vendas — importação e actualização de dimensões
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => { statsQuery.refetch(); historyQuery.refetch(); }}
          disabled={statsQuery.isFetching}
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${statsQuery.isFetching ? "animate-spin" : ""}`} />
          Actualizar
        </Button>
      </div>

      {/* Cards de Estatísticas */}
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

      {/* Painel de Controlo */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-base">Painel de Controlo</CardTitle>
          <CardDescription>Seleccione o período e execute as operações de sincronização</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Seleção de período */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground font-medium">Data Início</label>
              <input
                type="date"
                value={inicio}
                onChange={(e) => setInicio(e.target.value)}
                className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground font-medium">Data Fim</label>
              <input
                type="date"
                value={fim}
                onChange={(e) => setFim(e.target.value)}
                className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>
          </div>

          <Separator />

          {/* Botões de acção */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Auditoria */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-blue-400" />
                <span className="text-sm font-medium text-foreground">Auditoria (Dry-Run)</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Consulta a API externa e mostra o impacto esperado sem gravar nada no banco.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="w-full border-blue-500/30 text-blue-400 hover:bg-blue-500/10"
                onClick={() => auditMutation.mutate({ inicio, fim, unidadeId: activeOrg?.apiUnidadeId ?? undefined, hashOverride: activeOrg?.apiHash ?? undefined })}
                disabled={isLoading}
              >
                {auditMutation.isPending ? (
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Eye className="h-4 w-4 mr-2" />
                )}
                Executar Auditoria
              </Button>
            </div>

            {/* Sincronização */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Play className="h-4 w-4 text-amber-400" />
                <span className="text-sm font-medium text-foreground">Sincronizar Vendas</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Busca dados da API externa e grava no banco, substituindo o período seleccionado.
              </p>
              <Button
                size="sm"
                className="w-full bg-amber-500 hover:bg-amber-600 text-black font-semibold"
                onClick={() => syncMutation.mutate({ inicio, fim, orgId: activeOrgId ?? undefined, unidadeId: activeOrg?.apiUnidadeId ?? undefined, hashOverride: activeOrg?.apiHash ?? undefined })}
                disabled={isLoading}
              >
                {syncMutation.isPending ? (
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Play className="h-4 w-4 mr-2" />
                )}
                Sincronizar
              </Button>
            </div>

            {/* Actualizar Dimensões */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-green-400" />
                <span className="text-sm font-medium text-foreground">Actualizar Dimensões</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Extrai clientes, colaboradores e produtos únicos das vendas raw do período.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="w-full border-green-500/30 text-green-400 hover:bg-green-500/10"
                onClick={() => dimMutation.mutate({ inicio, fim, orgId: activeOrgId ?? undefined })}
                disabled={isLoading}
              >
                {dimMutation.isPending ? (
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Database className="h-4 w-4 mr-2" />
                )}
                Actualizar Dimensões
              </Button>
            </div>
          </div>

          {/* Nota informativa */}
          <div className="flex items-start gap-2 p-3 bg-amber-500/5 border border-amber-500/20 rounded-md">
            <Info className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" />
            <p className="text-xs text-muted-foreground">
              <strong className="text-amber-400">Fluxo recomendado:</strong> Execute primeiro a{" "}
              <strong>Auditoria</strong> para verificar o impacto, depois{" "}
              <strong>Sincronizar Vendas</strong> para importar os dados, e por último{" "}
              <strong>Actualizar Dimensões</strong> para actualizar clientes, colaboradores e produtos.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Resultado da Auditoria */}
      {auditResult && (
        <Card className={`border ${auditResult.ok ? "border-blue-500/30 bg-blue-500/5" : "border-red-500/30 bg-red-500/5"}`}>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              {auditResult.ok ? (
                <CheckCircle className="h-5 w-5 text-blue-400" />
              ) : (
                <XCircle className="h-5 w-5 text-red-400" />
              )}
              <CardTitle className="text-base">
                {auditResult.ok ? "Resultado da Auditoria" : "Erro na Auditoria"}
              </CardTitle>
              {auditResult.total_ms && (
                <Badge variant="outline" className="ml-auto text-xs">
                  <Clock className="h-3 w-3 mr-1" />
                  {formatMs(auditResult.total_ms as number)}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {auditResult.ok ? (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  <div className="p-3 bg-background rounded-md border border-border">
                    <div className="text-xs text-muted-foreground mb-1">Registros no Banco (período)</div>
                    <div className="text-xl font-bold text-foreground">
                      {(auditResult.before as Record<string, unknown>)?.raw_rows_in_period as number ?? 0}
                    </div>
                  </div>
                  <div className="p-3 bg-background rounded-md border border-border">
                    <div className="text-xs text-muted-foreground mb-1">Registros da API</div>
                    <div className="text-xl font-bold text-amber-400">
                      {(auditResult.incoming as Record<string, unknown>)?.api_rows_received as number ?? 0}
                    </div>
                  </div>
                  <div className="p-3 bg-background rounded-md border border-border">
                    <div className="text-xs text-muted-foreground mb-1">Variação Esperada</div>
                    <div className="flex items-center gap-1">
                      {(() => {
                        const net = (auditResult.expected as Record<string, unknown>)?.expected_net_change as number ?? 0;
                        if (net > 0) return <><TrendingUp className="h-4 w-4 text-green-400" /><span className="text-xl font-bold text-green-400">+{net}</span></>;
                        if (net < 0) return <><TrendingDown className="h-4 w-4 text-red-400" /><span className="text-xl font-bold text-red-400">{net}</span></>;
                        return <><Minus className="h-4 w-4 text-muted-foreground" /><span className="text-xl font-bold text-muted-foreground">0</span></>;
                      })()}
                    </div>
                  </div>
                </div>
                {(auditResult.warnings as string[])?.length > 0 && (
                  <div className="space-y-1">
                    {(auditResult.warnings as string[]).map((w, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs text-amber-400">
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        {w}
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <ArrowRight className="h-3 w-3 text-amber-400" />
                  Período: {auditResult.periodo_inicio as string} → {auditResult.periodo_fim as string}
                </div>
              </>
            ) : (
              <p className="text-sm text-red-400">{auditResult.error as string}</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Resultado da Sincronização */}
      {syncResult && (
        <Card className={`border ${syncResult.ok ? "border-green-500/30 bg-green-500/5" : "border-red-500/30 bg-red-500/5"}`}>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              {syncResult.ok ? (
                <CheckCircle className="h-5 w-5 text-green-400" />
              ) : (
                <XCircle className="h-5 w-5 text-red-400" />
              )}
              <CardTitle className="text-base">
                {syncResult.ok ? "Sincronização Concluída" : "Erro na Sincronização"}
              </CardTitle>
              {syncResult.total_ms && (
                <Badge variant="outline" className="ml-auto text-xs">
                  <Clock className="h-3 w-3 mr-1" />
                  {formatMs(syncResult.total_ms as number)}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {syncResult.ok ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { label: "Recebidos da API", value: syncResult.fetched_count as number ?? 0, color: "text-foreground" },
                  { label: "Inseridos", value: syncResult.inserted_count as number ?? 0, color: "text-green-400" },
                  { label: "Removidos", value: syncResult.deleted_count as number ?? 0, color: "text-red-400" },
                  { label: "Variação Líquida", value: syncResult.net_change as number ?? 0, color: (syncResult.net_change as number) >= 0 ? "text-green-400" : "text-red-400" },
                ].map((item) => (
                  <div key={item.label} className="p-3 bg-background rounded-md border border-border">
                    <div className="text-xs text-muted-foreground mb-1">{item.label}</div>
                    <div className={`text-xl font-bold ${item.color}`}>
                      {item.value > 0 && item.label === "Variação Líquida" ? `+${item.value}` : item.value}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-red-400">{syncResult.error as string}</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Resultado das Dimensões */}
      {dimResult && (
        <Card className={`border ${dimResult.ok ? "border-green-500/30 bg-green-500/5" : "border-red-500/30 bg-red-500/5"}`}>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              {dimResult.ok ? (
                <CheckCircle className="h-5 w-5 text-green-400" />
              ) : (
                <XCircle className="h-5 w-5 text-red-400" />
              )}
              <CardTitle className="text-base">
                {dimResult.ok ? "Dimensões Actualizadas" : "Erro nas Dimensões"}
              </CardTitle>
              {dimResult.total_ms && (
                <Badge variant="outline" className="ml-auto text-xs">
                  <Clock className="h-3 w-3 mr-1" />
                  {formatMs(dimResult.total_ms as number)}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {dimResult.ok && dimResult.stats ? (
              <div className="grid grid-cols-3 gap-3">
                {Object.entries(dimResult.stats as Record<string, { before: number; after: number; added: number }>).map(([key, val]) => (
                  <div key={key} className="p-3 bg-background rounded-md border border-border">
                    <div className="text-xs text-muted-foreground mb-2 capitalize">{key}</div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground">{val.before}</span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <span className="text-lg font-bold text-foreground">{val.after}</span>
                      {val.added > 0 && (
                        <Badge className="text-xs bg-green-500/20 text-green-400 border-green-500/30">
                          +{val.added}
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-red-400">{dimResult.error as string}</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Histórico de Sincronizações */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-base">Histórico de Sincronizações</CardTitle>
          <CardDescription>Últimas {historyQuery.data?.length ?? 0} operações registadas</CardDescription>
        </CardHeader>
        <CardContent>
          {historyQuery.isLoading ? (
            <div className="text-center py-8 text-muted-foreground text-sm">A carregar...</div>
          ) : !historyQuery.data?.length ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              Nenhuma sincronização registada ainda.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    {["Data", "Modo", "Status", "Período", "Recebidos", "Inseridos", "Removidos", "Variação", "Duração"].map((h) => (
                      <th key={h} className="text-left text-xs text-muted-foreground font-medium pb-2 pr-4">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {historyQuery.data.map((log) => (
                    <tr key={log.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                      <td className="py-2 pr-4 text-xs text-muted-foreground whitespace-nowrap">
                        {formatDate(log.createdAt)}
                      </td>
                      <td className="py-2 pr-4">
                        <Badge variant="outline" className={`text-xs ${log.mode === "execute" ? "border-amber-500/30 text-amber-400" : "border-blue-500/30 text-blue-400"}`}>
                          {log.mode === "execute" ? "Execução" : "Auditoria"}
                        </Badge>
                      </td>
                      <td className="py-2 pr-4">
                        <Badge className={`text-xs ${
                          log.status === "success" ? "bg-green-500/20 text-green-400 border-green-500/30" :
                          log.status === "error" ? "bg-red-500/20 text-red-400 border-red-500/30" :
                          "bg-amber-500/20 text-amber-400 border-amber-500/30"
                        }`}>
                          {log.status === "success" ? "Sucesso" : log.status === "error" ? "Erro" : "Parcial"}
                        </Badge>
                      </td>
                      <td className="py-2 pr-4 text-xs text-muted-foreground whitespace-nowrap">
                        {String(log.periodoInicio).split("T")[0]} → {String(log.periodoFim).split("T")[0]}
                      </td>
                      <td className="py-2 pr-4 text-xs text-foreground text-right">{log.fetchedCount ?? 0}</td>
                      <td className="py-2 pr-4 text-xs text-green-400 text-right">{log.insertedCount ?? 0}</td>
                      <td className="py-2 pr-4 text-xs text-red-400 text-right">{log.deletedCount ?? 0}</td>
                      <td className="py-2 pr-4 text-xs text-right">
                        <span className={(log.netChange ?? 0) >= 0 ? "text-green-400" : "text-red-400"}>
                          {(log.netChange ?? 0) > 0 ? `+${log.netChange}` : log.netChange ?? 0}
                        </span>
                      </td>
                      <td className="py-2 text-xs text-muted-foreground text-right">
                        {log.durationMs ? formatMs(log.durationMs) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
