import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useUnit } from "@/contexts/UnitContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";
import {
  Users, UserCheck, UserX, AlertTriangle, UserPlus, RefreshCw, TrendingUp,
  Activity, Heart, Target, Zap,
} from "lucide-react";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getPrimeiroDiaDoMes() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

function getUltimoDiaDoMes() {
  const d = new Date();
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return ultimo.toISOString().slice(0, 10);
}

const MESES_PT: Record<string, string> = {
  "01": "Jan", "02": "Fev", "03": "Mar", "04": "Abr",
  "05": "Mai", "06": "Jun", "07": "Jul", "08": "Ago",
  "09": "Set", "10": "Out", "11": "Nov", "12": "Dez",
};

function formatMes(ym: string) {
  const [ano, mes] = ym.split("-");
  return `${MESES_PT[mes] ?? mes}/${ano.slice(2)}`;
}

// ─── Paletas ─────────────────────────────────────────────────────────────────

const PERFIL_COLORS: Record<string, string> = {
  "Fiel": "#22c55e",
  "Recorrente": "#3b82f6",
  "Regular": "#a78bfa",
  "Ocasional": "#f59e0b",
  "One-shot": "#ef4444",
};

const CADENCIA_COLORS: Record<string, string> = {
  "Mto frequente": "#22c55e",
  "Regular": "#3b82f6",
  "Espaçando": "#f59e0b",
  "Em risco": "#f97316",
  "Perdido": "#ef4444",
};

const STATUS_COLORS: Record<string, string> = {
  "Saudável": "#22c55e",
  "Em risco": "#f97316",
  "Perdido": "#ef4444",
};

const PIE_FALLBACK = ["#22c55e", "#3b82f6", "#a78bfa", "#f59e0b", "#ef4444", "#06b6d4"];

// ─── Sub-componentes ──────────────────────────────────────────────────────────

function SinalCard({
  icon: Icon,
  label,
  value,
  sub,
  color,
}: {
  icon: React.ElementType;
  label: string;
  value: number;
  sub?: string;
  color: string;
}) {
  return (
    <Card className="relative overflow-hidden">
      <CardContent className="p-4">
        <div className={`absolute top-0 right-0 w-1 h-full ${color}`} />
        <div className="flex items-start gap-3">
          <div className={`p-2 rounded-lg ${color.replace("bg-", "bg-").replace("-500", "-500/15")}`}>
            <Icon className={`h-5 w-5 ${color.replace("bg-", "text-")}`} />
          </div>
          <div className="min-w-0">
            <p className="text-2xl font-bold text-foreground">{value.toLocaleString("pt-BR")}</p>
            <p className="text-sm font-medium text-foreground">{label}</p>
            {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function DistPieChart({
  title,
  data,
  colorMap,
}: {
  title: string;
  data: { label: string; total: number; pct: number }[];
  colorMap: Record<string, string>;
}) {
  if (!data.length) return null;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-0">
        <div className="flex flex-col md:flex-row items-center gap-4">
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie
                data={data}
                dataKey="total"
                nameKey="label"
                cx="50%"
                cy="50%"
                outerRadius={70}
                innerRadius={35}
                paddingAngle={2}
              >
                {data.map((entry, i) => (
                  <Cell
                    key={entry.label}
                    fill={colorMap[entry.label] ?? PIE_FALLBACK[i % PIE_FALLBACK.length]}
                  />
                ))}
              </Pie>
              <Tooltip
                formatter={(v: number, name: string) => [`${v} (${data.find(d => d.label === name)?.pct ?? 0}%)`, name]}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="flex flex-col gap-1.5 min-w-[140px]">
            {data.map((d, i) => (
              <div key={d.label} className="flex items-center gap-2 text-xs">
                <span
                  className="inline-block w-3 h-3 rounded-full flex-shrink-0"
                  style={{ background: colorMap[d.label] ?? PIE_FALLBACK[i % PIE_FALLBACK.length] }}
                />
                <span className="text-foreground font-medium">{d.label}</span>
                <span className="text-muted-foreground ml-auto">{d.total} ({d.pct}%)</span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function OneShotCard({ data }: { data: { total: number; aguardando: number; emRisco: number; perdido: number } }) {
  const total = data.total || 1;
  const items = [
    { label: "Aguardando retorno", value: data.aguardando, color: "#22c55e", bg: "bg-green-500/10", text: "text-green-500" },
    { label: "Em risco (46–90d)", value: data.emRisco, color: "#f97316", bg: "bg-orange-500/10", text: "text-orange-500" },
    { label: "Perdido (>90d)", value: data.perdido, color: "#ef4444", bg: "bg-red-500/10", text: "text-red-500" },
  ];
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          One-Shot — Distribuição
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-0 space-y-3">
        <div className="text-center">
          <p className="text-3xl font-bold text-foreground">{data.total.toLocaleString("pt-BR")}</p>
          <p className="text-xs text-muted-foreground">clientes com apenas 1 visita (12m)</p>
        </div>
        {items.map(item => (
          <div key={item.label} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-foreground">{item.label}</span>
              <span className={`font-semibold ${item.text}`}>{item.value}</span>
            </div>
            <div className="h-2 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${Math.round((item.value / total) * 100)}%`, background: item.color }}
              />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function RaioXClientes() {
  const { activeOrg: selectedOrg, activeOrgId } = useUnit();
  const [dataInicio, setDataInicio] = useState(getPrimeiroDiaDoMes);
  const [dataFim, setDataFim] = useState(getUltimoDiaDoMes);

  const orgId = activeOrgId ?? undefined;

  const { data, isLoading, refetch } = trpc.clientes.raioX.useQuery(
    { orgId, dataInicio, dataFim },
    { enabled: true }
  );

  const novosMensalData = useMemo(
    () => (data?.novosMensal ?? []).map(d => ({ ...d, mesLabel: formatMes(d.mes) })),
    [data]
  );

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* ── Cabeçalho ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Activity className="h-6 w-6 text-amber-400" />
            Raio X — Clientes
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Análise profunda da base de clientes
            {selectedOrg ? ` · ${selectedOrg.nome}` : " · Toda a rede"}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-muted-foreground">De</Label>
            <Input
              type="date"
              value={dataInicio}
              onChange={e => setDataInicio(e.target.value)}
              className="h-8 text-sm w-36"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-muted-foreground">Até</Label>
            <Input
              type="date"
              value={dataFim}
              onChange={e => setDataFim(e.target.value)}
              className="h-8 text-sm w-36"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isLoading}
            className="h-8"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isLoading ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-20">
          <RefreshCw className="h-8 w-8 animate-spin text-amber-400" />
          <span className="ml-3 text-muted-foreground">Calculando indicadores…</span>
        </div>
      )}

      {!isLoading && data && (
        <>
          {/* ── Secção 1: Sinais da Base ── */}
          <section>
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-400" />
              Sinais da Base
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <SinalCard
                icon={UserCheck}
                label="Activos (60d)"
                value={data.sinais.ativos60d}
                sub="visitaram nos últimos 60 dias"
                color="bg-green-500"
              />
              <SinalCard
                icon={UserX}
                label="Perdidos"
                value={data.sinais.perdidos}
                sub="sem visita há >90d (2+ visitas)"
                color="bg-red-500"
              />
              <SinalCard
                icon={AlertTriangle}
                label="Em Risco"
                value={data.sinais.emRisco}
                sub="sem visita há 46–90 dias"
                color="bg-orange-500"
              />
              <SinalCard
                icon={UserPlus}
                label="Novos"
                value={data.sinais.novos}
                sub="1ª visita no período"
                color="bg-blue-500"
              />
              <SinalCard
                icon={Target}
                label="One-Shot Urgente"
                value={data.sinais.oneShotUrgente}
                sub="1 visita, activos, sem retorno"
                color="bg-yellow-500"
              />
              <SinalCard
                icon={TrendingUp}
                label="Resgatados"
                value={data.sinais.resgatados}
                sub="estavam perdidos e voltaram"
                color="bg-purple-500"
              />
            </div>
          </section>

          {/* ── Secção 2: Saúde da Base ── */}
          <section>
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-2">
              <Heart className="h-4 w-4 text-rose-400" />
              Saúde da Base (12 meses)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Card className="border-orange-500/30">
                <CardContent className="p-4 text-center">
                  <p className="text-3xl font-bold text-orange-400">{data.saude.emRisco12m.toLocaleString("pt-BR")}</p>
                  <p className="text-xs text-muted-foreground mt-1">Em risco (46–90d)</p>
                </CardContent>
              </Card>
              <Card className="border-red-500/30">
                <CardContent className="p-4 text-center">
                  <p className="text-3xl font-bold text-red-400">{data.saude.perdidos12m.toLocaleString("pt-BR")}</p>
                  <p className="text-xs text-muted-foreground mt-1">Perdidos (&gt;90d)</p>
                </CardContent>
              </Card>
              <Card className="border-yellow-500/30">
                <CardContent className="p-4 text-center">
                  <p className="text-3xl font-bold text-yellow-400">{data.saude.oneShotRisco.toLocaleString("pt-BR")}</p>
                  <p className="text-xs text-muted-foreground mt-1">One-shot em risco</p>
                </CardContent>
              </Card>
              <Card className="border-red-700/30">
                <CardContent className="p-4 text-center">
                  <p className="text-3xl font-bold text-red-600">{data.saude.oneShotPerdido.toLocaleString("pt-BR")}</p>
                  <p className="text-xs text-muted-foreground mt-1">One-shot perdido</p>
                </CardContent>
              </Card>
            </div>
          </section>

          {/* ── Secção 3: Distribuições ── */}
          <section>
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-2">
              <Users className="h-4 w-4 text-blue-400" />
              Distribuições da Base
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <DistPieChart
                title="Por Perfil"
                data={data.distribuicoes.porPerfil}
                colorMap={PERFIL_COLORS}
              />
              <DistPieChart
                title="Por Cadência"
                data={data.distribuicoes.porCadencia}
                colorMap={CADENCIA_COLORS}
              />
              <DistPieChart
                title="Status 12 Meses"
                data={data.distribuicoes.status12m}
                colorMap={STATUS_COLORS}
              />
              <OneShotCard data={data.distribuicoes.oneShot} />
            </div>
          </section>

          {/* ── Secção 4: Novos Clientes no Período ── */}
          <section>
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-green-400" />
              Novos Clientes no Período
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Cards de resumo */}
              <div className="space-y-3">
                <Card>
                  <CardContent className="p-4 flex items-center gap-4">
                    <div className="p-3 rounded-full bg-green-500/15">
                      <UserPlus className="h-6 w-6 text-green-500" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-foreground">{data.novosNoPeriodo.total.toLocaleString("pt-BR")}</p>
                      <p className="text-xs text-muted-foreground">Total de novos clientes</p>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4 flex items-center gap-4">
                    <div className="p-3 rounded-full bg-blue-500/15">
                      <TrendingUp className="h-6 w-6 text-blue-500" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-foreground">{data.novosNoPeriodo.recorrentes.toLocaleString("pt-BR")}</p>
                      <p className="text-xs text-muted-foreground">Já voltaram (recorrentes)</p>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4 flex items-center gap-4">
                    <div className="p-3 rounded-full bg-yellow-500/15">
                      <Target className="h-6 w-6 text-yellow-500" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-foreground">{data.novosNoPeriodo.oneShotNovos.toLocaleString("pt-BR")}</p>
                      <p className="text-xs text-muted-foreground">One-shot (não voltaram)</p>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Gráfico de novos por mês */}
              <Card className="lg:col-span-2">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                    Novos Clientes — Últimos 6 Meses
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  {novosMensalData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={novosMensalData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis
                          dataKey="mesLabel"
                          tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          width={35}
                        />
                        <Tooltip
                          contentStyle={{
                            background: "hsl(var(--card))",
                            border: "1px solid hsl(var(--border))",
                            borderRadius: "8px",
                            fontSize: "12px",
                          }}
                          formatter={(v: number) => [v.toLocaleString("pt-BR"), "Novos"]}
                        />
                        <Bar dataKey="novos" fill="#22c55e" radius={[4, 4, 0, 0]} name="Novos" />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-[200px] flex items-center justify-center text-muted-foreground text-sm">
                      Sem dados de novos clientes para o período
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </section>

          {/* ── Secção 5: Atalhos de Exploração ── */}
          <section>
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-2">
              <Activity className="h-4 w-4 text-amber-400" />
              Resumo Executivo
            </h2>
            <Card>
              <CardContent className="p-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-center">
                  {[
                    {
                      label: "Base Total (12m)",
                      value: data.sinais.totalBase,
                      color: "text-foreground",
                    },
                    {
                      label: "Taxa de Actividade",
                      value: data.sinais.totalBase > 0
                        ? `${Math.round((data.sinais.ativos60d / data.sinais.totalBase) * 100)}%`
                        : "—",
                      color: "text-green-400",
                    },
                    {
                      label: "Taxa de Risco",
                      value: data.sinais.totalBase > 0
                        ? `${Math.round((data.sinais.emRisco / data.sinais.totalBase) * 100)}%`
                        : "—",
                      color: "text-orange-400",
                    },
                    {
                      label: "Taxa de Perda",
                      value: data.sinais.totalBase > 0
                        ? `${Math.round((data.sinais.perdidos / data.sinais.totalBase) * 100)}%`
                        : "—",
                      color: "text-red-400",
                    },
                    {
                      label: "Taxa de Aquisição",
                      value: data.novosNoPeriodo.saudeAquisicao > 0
                        ? `${data.novosNoPeriodo.saudeAquisicao}%`
                        : "—",
                      color: "text-blue-400",
                    },
                    {
                      label: "Taxa de Resgate",
                      value: data.sinais.perdidos > 0
                        ? `${Math.round((data.sinais.resgatados / data.sinais.perdidos) * 100)}%`
                        : "—",
                      color: "text-purple-400",
                    },
                  ].map(item => (
                    <div key={item.label} className="space-y-1">
                      <p className={`text-xl font-bold ${item.color}`}>
                        {typeof item.value === "number" ? item.value.toLocaleString("pt-BR") : item.value}
                      </p>
                      <p className="text-xs text-muted-foreground leading-tight">{item.label}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </section>
        </>
      )}

      {!isLoading && !data && (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-muted-foreground">
          <Users className="h-12 w-12 opacity-30" />
          <p className="text-sm">Sem dados disponíveis para o período seleccionado.</p>
        </div>
      )}
    </div>
  );
}
