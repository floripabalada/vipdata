/**
 * server/autoSync.ts
 *
 * Sincronização automática de todas as unidades activas diariamente às 07:00 BRT.
 * Executa em paralelo (Promise.allSettled) para não bloquear o servidor.
 * Regista o estado de cada execução em memória para consulta pelo frontend.
 */
import { getDb } from "./db";
import { orgs } from "../drizzle/schema";
import { eq } from "drizzle-orm";
import { syncVendas, syncVendasChunked, updateDimensoes } from "./sync";

// ─── ESTADO EM MEMÓRIA ────────────────────────────────────────────────────────

export interface UnitSyncStatus {
  orgId: number;
  orgNome: string;
  apiUnidadeId: string;
  status: "idle" | "running" | "success" | "error";
  lastRunAt: Date | null;
  lastError: string | null;
  insertedCount: number;
  fetchedCount: number;
  durationMs: number | null;
  currentBlock: string | null;   // bloco mensal actual (ex: "2024-03")
  totalBlocks: number | null;    // total de blocos mensais a processar
  completedBlocks: number;       // blocos já processados
}

// Mapa orgId → estado actual
const syncStatusMap = new Map<number, UnitSyncStatus>();

// Indica se o job global está a correr agora
let isJobRunning = false;
let lastJobStartedAt: Date | null = null;
let nextJobAt: Date | null = null;
let jobTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Inicializa o mapa de estado ao arrancar o servidor.
 * Carrega todas as orgs activas e define status "idle".
 * Garante que estados "running" de sessões anteriores não persistam após reinício.
 */
export async function initSyncStatusMap(): Promise<void> {
  try {
    const db = await getDb();
    if (!db) return;
    const activeOrgs = await db
      .select({ id: orgs.id, nome: orgs.nome, apiUnidadeId: orgs.apiUnidadeId })
      .from(orgs)
      .where(eq(orgs.status, "active"));
    for (const org of activeOrgs) {
      syncStatusMap.set(org.id, {
        orgId: org.id,
        orgNome: org.nome,
        apiUnidadeId: org.apiUnidadeId ?? "",
        status: "idle",
        lastRunAt: null,
        lastError: null,
        insertedCount: 0,
        fetchedCount: 0,
        durationMs: null,
        currentBlock: null,
        totalBlocks: null,
        completedBlocks: 0,
      });
    }
    console.log(`[autoSync] Estado inicializado para ${activeOrgs.length} unidades activas.`);
  } catch (err) {
    console.error("[autoSync] Erro ao inicializar mapa de estado:", err);
  }
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

/**
 * Alcance para sincronização diária automática:
 * Busca os últimos 2 dias (ontem + hoje)
 * Usado na sincronização automática diária às 08:00 BRT e na sincronização manual por unidade
 * Para importar histórico completo, usar syncVendasChunked com getFullHistoryRange()
 */
function getDateRange(): { inicio: string; fim: string } {
  const now = new Date();
  const fim = now.toISOString().slice(0, 10);
  const start = new Date(now);
  // Apenas os últimos 2 dias (ontem + hoje) para o scheduler automático não sobrecarregar a API
  start.setDate(start.getDate() - 2);
  const inicio = start.toISOString().slice(0, 10);
  return { inicio, fim };
}

/**
 * Alcance para sincronização manual de 13 meses (usada pelo botão "Sincronizar Tudo").
 * Busca os últimos 13 meses para garantir dados completos do período relevante.
 */
function getDateRange13Months(): { inicio: string; fim: string } {
  const now = new Date();
  const fim = now.toISOString().slice(0, 10);
  const start = new Date(now);
  start.setMonth(start.getMonth() - 13);
  const inicio = start.toISOString().slice(0, 10);
  return { inicio, fim };
}

/**
 * Alcance para sincronização histórica completa (usada na primeira carga ou reprocessamento).
 * Busca desde 2014-01-01 até hoje para garantir que todos os dados históricos são importados.
 * O sistema existe desde 2014, por isso usamos essa data como ponto de partida.
 */
function getFullHistoryRange(): { inicio: string; fim: string } {
  const now = new Date();
  const fim = now.toISOString().slice(0, 10);
  return { inicio: "2014-01-01", fim };
}

// ─── SINCRONIZAÇÃO DE UMA UNIDADE ─────────────────────────────────────────────

// Sincroniza uma unidade pelo seu orgId (para uso externo via router) — alcance diário (13 meses)
export async function syncOneUnitById(orgId: number): Promise<void> {
  if (isJobRunning) {
    console.log("[autoSync] Job já em execução, a ignorar.");
    return;
  }
  const db = await getDb();
  if (!db) throw new Error("Base de dados não disponível");
  const [org] = await db
    .select({ id: orgs.id, nome: orgs.nome, apiUnidadeId: orgs.apiUnidadeId, apiHash: orgs.apiHash })
    .from(orgs)
    .where(eq(orgs.id, orgId))
    .limit(1);
  if (!org) throw new Error(`Unidade ${orgId} não encontrada`);
  // Garantir que está no mapa de estado
  if (!syncStatusMap.has(org.id)) {
    syncStatusMap.set(org.id, {
      orgId: org.id, orgNome: org.nome, apiUnidadeId: org.apiUnidadeId ?? "",
      status: "idle", lastRunAt: null, lastError: null,
      insertedCount: 0, fetchedCount: 0, durationMs: null,
      currentBlock: null, totalBlocks: null, completedBlocks: 0,
    });
  }
  isJobRunning = true;
  lastJobStartedAt = new Date();
  try {
    // Sincronização manual por unidade: usar 13 meses
    await syncOneUnit(org, getDateRange13Months());
  } finally {
    isJobRunning = false;
  }
}

async function syncOneUnit(org: {
  id: number;
  nome: string;
  apiUnidadeId: string | null;
  apiHash: string | null;
}, range?: { inicio: string; fim: string }): Promise<void> {
  const status = syncStatusMap.get(org.id);
  if (status) {
    status.status = "running";
    status.lastError = null;
  }

  const t0 = Date.now();
  const { inicio, fim } = range ?? getDateRange();

  try {
    const result = await syncVendas(
      inicio,
      fim,
      undefined, // userId — sistema automático
      org.id,
      undefined, // unitId
      org.apiUnidadeId ?? undefined,
      org.apiHash ?? undefined
    );

    if (!result.ok) {
      throw new Error(result.error ?? "Erro desconhecido na sincronização");
    }

    // Actualizar dimensões após sync
    await updateDimensoes(inicio, fim, org.id, undefined);

    const durationMs = Date.now() - t0;
    const entry = syncStatusMap.get(org.id);
    if (entry) {
      entry.status = "success";
      entry.lastRunAt = new Date();
      entry.insertedCount = result.inserted_count ?? 0;
      entry.fetchedCount = result.fetched_count ?? 0;
      entry.durationMs = durationMs;
      entry.lastError = null;
    }
  } catch (err: unknown) {
    const durationMs = Date.now() - t0;
    const entry = syncStatusMap.get(org.id);
    if (entry) {
      entry.status = "error";
      entry.lastRunAt = new Date();
      entry.durationMs = durationMs;
      entry.lastError = err instanceof Error ? err.message : String(err);
    }
    console.error(`[autoSync] Erro na unidade ${org.nome} (id=${org.id}):`, err);
  }
}

// Sincroniza uma unidade com alcance histórico completo (desde 2014-01-01)
export async function syncOneUnitByIdFull(orgId: number): Promise<void> {
  if (isJobRunning) {
    console.log("[autoSync] Job já em execução, a ignorar.");
    return;
  }
  const db = await getDb();
  if (!db) throw new Error("Base de dados não disponível");
  const [org] = await db
    .select({ id: orgs.id, nome: orgs.nome, apiUnidadeId: orgs.apiUnidadeId, apiHash: orgs.apiHash })
    .from(orgs)
    .where(eq(orgs.id, orgId))
    .limit(1);
  if (!org) throw new Error(`Unidade ${orgId} não encontrada`);
  if (!syncStatusMap.has(org.id)) {
    syncStatusMap.set(org.id, {
      orgId: org.id, orgNome: org.nome, apiUnidadeId: org.apiUnidadeId ?? "",
      status: "idle", lastRunAt: null, lastError: null,
      insertedCount: 0, fetchedCount: 0, durationMs: null,
      currentBlock: null, totalBlocks: null, completedBlocks: 0,
    });
  }
  isJobRunning = true;
  lastJobStartedAt = new Date();
  const { inicio, fim } = getFullHistoryRange();
  const status = syncStatusMap.get(org.id)!;
  status.status = "running";
  status.lastError = null;
  const t0 = Date.now();
  try {
    console.log(`[autoSync] Histórico: ${org.nome} — importando em blocos mensais de ${inicio} a ${fim}`);
    const result = await syncVendasChunked(
      inicio, fim,
      undefined, org.id, undefined,
      org.apiUnidadeId ?? undefined,
      org.apiHash ?? undefined,
      (msg) => console.log(`[autoSync] ${org.nome}: ${msg}`)
    );
    await updateDimensoes(inicio, fim, org.id, undefined);
    status.status = result.ok ? "success" : "error";
    status.lastRunAt = new Date();
    status.insertedCount = result.total_inserted;
    status.fetchedCount = result.total_fetched;
    status.durationMs = Date.now() - t0;
    status.lastError = result.errors.length > 0 ? result.errors.slice(0, 3).join(" | ") : null;
    if (!result.ok) throw new Error(result.errors[0] ?? "Erro desconhecido");
  } catch (err: unknown) {
    status.status = "error";
    status.lastRunAt = new Date();
    status.durationMs = Date.now() - t0;
    status.lastError = err instanceof Error ? err.message : String(err);
    console.error(`[autoSync] Erro histórico na unidade ${org.nome} (id=${org.id}):`, err);
    throw err;
  } finally {
    isJobRunning = false;
  }
}
// Sincroniza TODAS as unidades com alcance histórico completo (desde 2014-01-01))
export async function runFullHistorySync(): Promise<void> {
  if (isJobRunning) {
    console.log("[autoSync] Job já em execução, a ignorar.");
    return;
  }
  isJobRunning = true;
  lastJobStartedAt = new Date();
  console.log(`[autoSync] Iniciando sincronização HISTÓRICA COMPLETA de todas as unidades em ${lastJobStartedAt.toISOString()}`);
  try {
    const db = await getDb();
    if (!db) throw new Error("[autoSync] Base de dados não disponível");
    const activeOrgs = await db
      .select({ id: orgs.id, nome: orgs.nome, apiUnidadeId: orgs.apiUnidadeId, apiHash: orgs.apiHash })
      .from(orgs)
      .where(eq(orgs.status, "active"));

    // Garantir que todas as orgs estão no mapa
    for (const org of activeOrgs) {
      if (!syncStatusMap.has(org.id)) {
        syncStatusMap.set(org.id, {
          orgId: org.id, orgNome: org.nome, apiUnidadeId: org.apiUnidadeId ?? "",
          status: "idle", lastRunAt: null, lastError: null,
          insertedCount: 0, fetchedCount: 0, durationMs: null,
          currentBlock: null, totalBlocks: null, completedBlocks: 0,
        });
      } else {
        const entry = syncStatusMap.get(org.id)!;
        entry.orgNome = org.nome;
        entry.apiUnidadeId = org.apiUnidadeId ?? "";
      }
    }

    let successCount = 0;
    let errorCount = 0;
    const totalOrgs = activeOrgs.length;

    // Executa SEQUENCIALMENTE — uma unidade de cada vez
    for (let i = 0; i < activeOrgs.length; i++) {
      const org = activeOrgs[i];
      const { inicio, fim } = getFullHistoryRange();
      const status = syncStatusMap.get(org.id)!;
      status.status = "running";
      status.lastError = null;
      const t0 = Date.now();

      console.log(`[autoSync] Histórico [${i + 1}/${totalOrgs}]: ${org.nome} — importando blocos mensais de ${inicio} a ${fim}`);

      // Calcular total de blocos mensais para progresso
      const startDate = new Date("2014-01-01T00:00:00-03:00");
      const endDate = new Date();
      const totalMonths = (endDate.getFullYear() - startDate.getFullYear()) * 12 + (endDate.getMonth() - startDate.getMonth()) + 1;
      status.totalBlocks = totalMonths;
      status.completedBlocks = 0;
      status.currentBlock = null;

      try {
        const result = await syncVendasChunked(
          inicio, fim,
          undefined, org.id, undefined,
          org.apiUnidadeId ?? undefined,
          org.apiHash ?? undefined,
          (msg) => {
            console.log(`[autoSync] ${org.nome}: ${msg}`);
            // Extrair o bloco mensal da mensagem (ex: "Processando 2024-03-01 → 2024-03-31...")
            const match = msg.match(/(\d{4}-\d{2})-\d{2}/);
            if (match) {
              status.currentBlock = match[1]; // ex: "2024-03"
              status.completedBlocks++;
            }
          }
        );
        await updateDimensoes(inicio, fim, org.id, undefined);
        status.status = result.ok ? "success" : "error";
        status.lastRunAt = new Date();
        status.insertedCount = result.total_inserted;
        status.fetchedCount = result.total_fetched;
        status.durationMs = Date.now() - t0;
        status.currentBlock = null;
        status.lastError = result.errors.length > 0 ? result.errors.slice(0, 3).join(" | ") : null;
        if (result.ok) {
          successCount++;
          console.log(`[autoSync] ✅ [${i + 1}/${totalOrgs}] ${org.nome} — ${result.total_inserted} registos, ${result.chunks} blocos, ${Math.round((Date.now() - t0) / 1000)}s`);
        } else {
          errorCount++;
          console.warn(`[autoSync] ⚠️ [${i + 1}/${totalOrgs}] ${org.nome} — ${result.errors.length} erros: ${result.errors.slice(0, 2).join(" | ")}`);
        }
      } catch (err: unknown) {
        errorCount++;
        status.status = "error";
        status.lastRunAt = new Date();
        status.durationMs = Date.now() - t0;
        status.currentBlock = null;
        status.lastError = err instanceof Error ? err.message : String(err);
        console.error(`[autoSync] ❌ [${i + 1}/${totalOrgs}] ${org.nome}:`, err);
      }

      // Pausa de 3s entre unidades para não sobrecarregar a API
      if (i < activeOrgs.length - 1) {
        await new Promise(r => setTimeout(r, 3000));
      }
    }

    const durationMin = Math.round((Date.now() - lastJobStartedAt!.getTime()) / 60000);
    console.log(`[autoSync] 🏁 Histórico completo concluído: ${successCount}/${totalOrgs} sucesso(s), ${errorCount} erro(s), ${durationMin}min total.`);

    // Notificar owner com resumo
    try {
      const { notifyOwner } = await import("./_core/notification");
      await notifyOwner({
        title: `🏁 Importação Histórica Concluída`,
        content: `${successCount}/${totalOrgs} unidades importadas com sucesso em ${durationMin} minutos. ${errorCount > 0 ? `${errorCount} unidade(s) com erro.` : "Sem erros."}`,
      });
    } catch { /* notificação não crítica */ }

  } catch (err) {
    console.error("[autoSync] Erro fatal no job histórico:", err);
  } finally {
    isJobRunning = false;
  }
}

// ─── JOB PRINCIPAL ──────────────────────────────────────────────────────────────────

export async function runAutoSync(): Promise<void> {if (isJobRunning) {
    console.log("[autoSync] Job já em execução, a ignorar.");
    return;
  }

  isJobRunning = true;
  lastJobStartedAt = new Date();
  console.log(`[autoSync] Iniciando sincronização de todas as unidades em ${lastJobStartedAt.toISOString()}`);

  try {
    const db = await getDb();
    if (!db) throw new Error("[autoSync] Base de dados não disponível");
    const activeOrgs = await db
      .select({
        id: orgs.id,
        nome: orgs.nome,
        apiUnidadeId: orgs.apiUnidadeId,
        apiHash: orgs.apiHash,
      })
      .from(orgs)
      .where(eq(orgs.status, "active"));

    // Inicializar entradas no mapa para orgs novas
    for (const org of activeOrgs) {
      if (!syncStatusMap.has(org.id)) {
        syncStatusMap.set(org.id, {
          orgId: org.id,
          orgNome: org.nome,
          apiUnidadeId: org.apiUnidadeId ?? "",
          status: "idle",
          lastRunAt: null,
          lastError: null,
          insertedCount: 0,
          fetchedCount: 0,
          durationMs: null,
          currentBlock: null,
          totalBlocks: null,
          completedBlocks: 0,
        });
      } else {
        // Actualizar nome caso tenha mudado
        const entry = syncStatusMap.get(org.id)!;
        entry.orgNome = org.nome;
        entry.apiUnidadeId = org.apiUnidadeId ?? "";
      }
    }

    // Executar todas em paralelo com alcance de 13 meses
    const range13 = getDateRange13Months();
    console.log(`[autoSync] Alcance: ${range13.inicio} → ${range13.fim} (13 meses)`);
    await Promise.allSettled(activeOrgs.map((org: typeof activeOrgs[number]) => syncOneUnit(org, range13)));

    const allStatuses = Array.from(syncStatusMap.values());
    const successCount = allStatuses.filter((s) => s.status === "success").length;
    const errorCount = allStatuses.filter((s) => s.status === "error").length;
    console.log(`[autoSync] Concluído: ${successCount} sucesso(s), ${errorCount} erro(s).`);
  } catch (err) {
    console.error("[autoSync] Erro fatal no job:", err);
  } finally {
    isJobRunning = false;
  }
}

// ─── SCHEDULER ────────────────────────────────────────────────────────────────
// Executa diariamente às 07:00 horário de Brasília (UTC-3 = 10:00 UTC)

function getMsUntilNext0800BRT(): number {
  const now = new Date();
  // Próximo 08:00 BRT = 11:00 UTC
  const target = new Date(now);
  target.setUTCHours(11, 0, 0, 0);
  if (target.getTime() <= now.getTime()) {
    // Já passou das 08:00 BRT hoje — agendar para amanhã
    target.setUTCDate(target.getUTCDate() + 1);
  }
  return target.getTime() - now.getTime();
}

export function startAutoSyncScheduler(): void {
  const msUntilFirst = getMsUntilNext0800BRT();
  const hoursUntil = (msUntilFirst / 3600000).toFixed(1);
  nextJobAt = new Date(Date.now() + msUntilFirst);
  console.log(`[autoSync] Scheduler iniciado — próxima execução automática às 08:00 BRT (em ${hoursUntil}h). Não executa ao arrancar.`);

  // NÃO executar ao arrancar — apenas no horário agendado ou por solicitação manual

  // Agendar execuções diárias às 08:00 BRT
  function scheduleNext() {
    const ms = getMsUntilNext0800BRT();
    nextJobAt = new Date(Date.now() + ms);
    console.log(`[autoSync] Próxima sincronização agendada para ${nextJobAt.toISOString()} (08:00 BRT).`);
    jobTimer = setTimeout(() => {
      runAutoSync()
        .catch(console.error)
        .finally(() => scheduleNext());
    }, ms);
  }

  scheduleNext();
}

export function stopAutoSyncScheduler(): void {
  if (jobTimer) {
    clearTimeout(jobTimer);
    jobTimer = null;
    console.log("[autoSync] Scheduler parado.");
  }
}

// ─── CONSULTA DE ESTADO ───────────────────────────────────────────────────────

export function getAutoSyncState(): {
  isRunning: boolean;
  lastJobStartedAt: Date | null;
  nextJobAt: Date | null;
  units: UnitSyncStatus[];
} {
  return {
    isRunning: isJobRunning,
    lastJobStartedAt,
    nextJobAt,
    units: Array.from(syncStatusMap.values()).sort((a, b) => a.orgNome.localeCompare(b.orgNome)),
  };
}
