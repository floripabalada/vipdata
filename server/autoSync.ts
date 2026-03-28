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
import { syncVendas, updateDimensoes } from "./sync";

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
}

// Mapa orgId → estado actual
const syncStatusMap = new Map<number, UnitSyncStatus>();

// Indica se o job global está a correr agora
let isJobRunning = false;
let lastJobStartedAt: Date | null = null;
let nextJobAt: Date | null = null;
let jobTimer: ReturnType<typeof setTimeout> | null = null;

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function getDateRange(): { inicio: string; fim: string } {
  const now = new Date();
  const fim = now.toISOString().slice(0, 10);
  const start = new Date(now);
  start.setDate(start.getDate() - 30);
  const inicio = start.toISOString().slice(0, 10);
  return { inicio, fim };
}

// ─── SINCRONIZAÇÃO DE UMA UNIDADE ─────────────────────────────────────────────

// Sincroniza uma unidade pelo seu orgId (para uso externo via router)
export async function syncOneUnitById(orgId: number): Promise<void> {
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
    });
  }
  await syncOneUnit(org);
}

async function syncOneUnit(org: {
  id: number;
  nome: string;
  apiUnidadeId: string | null;
  apiHash: string | null;
}): Promise<void> {
  const status = syncStatusMap.get(org.id);
  if (status) {
    status.status = "running";
    status.lastError = null;
  }

  const t0 = Date.now();
  const { inicio, fim } = getDateRange();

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

// ─── JOB PRINCIPAL ────────────────────────────────────────────────────────────

export async function runAutoSync(): Promise<void> {
  if (isJobRunning) {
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
        });
      } else {
        // Actualizar nome caso tenha mudado
        const entry = syncStatusMap.get(org.id)!;
        entry.orgNome = org.nome;
        entry.apiUnidadeId = org.apiUnidadeId ?? "";
      }
    }

    // Executar todas em paralelo
    await Promise.allSettled(activeOrgs.map((org: typeof activeOrgs[number]) => syncOneUnit(org)));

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

function getMsUntilNext0700BRT(): number {
  const now = new Date();
  // Próximo 07:00 BRT = 10:00 UTC
  const target = new Date(now);
  target.setUTCHours(10, 0, 0, 0);
  if (target.getTime() <= now.getTime()) {
    // Já passou das 07:00 BRT hoje — agendar para amanhã
    target.setUTCDate(target.getUTCDate() + 1);
  }
  return target.getTime() - now.getTime();
}

export function startAutoSyncScheduler(): void {
  const msUntilFirst = getMsUntilNext0700BRT();
  const hoursUntil = (msUntilFirst / 3600000).toFixed(1);
  nextJobAt = new Date(Date.now() + msUntilFirst);
  console.log(`[autoSync] Scheduler iniciado — próxima execução às 07:00 BRT (em ${hoursUntil}h).`);

  // Executar imediatamente ao arrancar para carregar dados actuais
  runAutoSync().catch(console.error);

  // Agendar execuções diárias às 07:00 BRT
  function scheduleNext() {
    const ms = getMsUntilNext0700BRT();
    nextJobAt = new Date(Date.now() + ms);
    console.log(`[autoSync] Próxima sincronização agendada para ${nextJobAt.toISOString()} (07:00 BRT).`);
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
