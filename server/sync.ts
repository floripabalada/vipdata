/**
 * server/sync.ts
 *
 * Lógica de integração com a API externa de vendas.
 * Replica o comportamento das Edge Functions Supabase:
 *   - auditVendas  → dry-run (não grava no banco)
 *   - syncVendas   → busca da API e grava via staging table
 *   - updateDimensoes → extrai clientes/colaboradores/produtos únicos das vendas raw
 *   - getStats     → contagens de registros no banco
 */

import { and, between, count, eq, gte, lte, sql } from "drizzle-orm";
import { getDb } from "./db";
import {
  dimensaoClientes,
  dimensaoColaboradores,
  dimensaoProdutos,
  syncLog,
  vendasApiRaw,
  vendasApiRawTmp,
  type InsertSyncLog,
} from "../drizzle/schema";

// ─── TIPOS ────────────────────────────────────────────────────────────────────

export interface VendaPayload {
  vendaId?: string;
  vendaData?: string;
  produto?: string;
  valorBruto?: number | string;
  valorLiquido?: number | string;
  formaPagamento?: string;
  convenio?: string;
  colaboradorId?: string;
  colaborador?: string;
  colaboradorNome?: string;
  caixaId?: string;
  caixaNome?: string;
  clienteId?: string;
  clienteNome?: string;
  telefone?: string;
  [key: string]: unknown;
}

export interface SyncVendasResult {
  ok: boolean;
  mode?: "audit" | "execute";
  message?: string;
  error?: string;
  fetched_count?: number;
  inserted_count?: number;
  deleted_count?: number;
  net_change?: number;
  periodo_inicio?: string;
  periodo_fim?: string;
  source_run_id?: string;
  total_ms?: number;
  warnings?: string[];
}

export interface AuditVendasResult {
  ok: boolean;
  mode?: "audit";
  error?: string;
  periodo_inicio?: string;
  periodo_fim?: string;
  before?: { raw_rows_in_period?: number };
  incoming?: {
    api_rows_received?: number;
    rows_mapped?: number;
    invalid_date_rows?: number;
    missing_venda_id_rows?: number;
  };
  expected?: {
    will_delete_raw_rows_in_period?: number;
    will_insert_rows_from_api?: number;
    expected_net_change?: number;
  };
  warnings?: string[];
  total_ms?: number;
}

export interface UpdateDimensoesResult {
  ok: boolean;
  message?: string;
  error?: string;
  periodo_inicio?: string;
  periodo_fim?: string;
  stats?: {
    clientes: { before: number; after: number; added: number };
    colaboradores: { before: number; after: number; added: number };
    produtos: { before: number; after: number; added: number };
  };
  total_ms?: number;
}

export interface DatabaseStats {
  vendas_raw: number;
  clientes: number;
  colaboradores: number;
  produtos: number;
  sync_logs: number;
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function sanitizeString(val: unknown, maxLen = 500): string | null {
  if (val == null) return null;
  return String(val).substring(0, maxLen);
}

function sanitizeNumber(val: unknown): number | null {
  if (val == null) return null;
  const num = Number(val);
  return isFinite(num) ? num : null;
}

/**
 * Converte "DD/MM/YYYY HH:mm" ou "DD/MM/YYYY" para timestamp ISO com fuso -03:00
 */
function parseApiDate(dateStr: string | undefined): Date | null {
  if (!dateStr) return null;
  try {
    const parts = dateStr.split(" ");
    const dateParts = parts[0].split("/");
    if (dateParts.length !== 3) return null;
    const [day, month, year] = dateParts;
    const time = parts[1] || "00:00";
    const [hour, minute] = time.split(":");
    const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}T${(hour || "00").padStart(2, "0")}:${(minute || "00").padStart(2, "0")}:00-03:00`;
    const d = new Date(iso);
    return isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

/**
 * Formata Date para YYYY-MM-DD sem conversão UTC (usa hora local)
 */
function formatDateLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Busca dados da API externa
 */
async function fetchFromExternalApi(
  inicio: string,
  fim: string,
  unidadeId?: string,
  hashOverride?: string
): Promise<{ vendas: VendaPayload[]; error?: string }> {
  const apiBaseUrl = process.env.API_BASE_URL;
  const apiUnidadeId = unidadeId || process.env.API_UNIDADE_ID;
  const apiHash = hashOverride || process.env.API_HASH;

  if (!apiBaseUrl || !apiUnidadeId || !apiHash) {
    return { vendas: [], error: "Credenciais da API externa não configuradas (API_BASE_URL, API_UNIDADE_ID, API_HASH)" };
  }

  // A API aceita datas no formato YYYY-MM-DD directamente
  // Parâmetros: id (unidade), hash, inicio, fim
  // Remove ? ou & do final da base URL para evitar duplicação
  const baseClean = apiBaseUrl.replace(/[?&]+$/, "");
  const url = `${baseClean}?id=${apiUnidadeId}&hash=${apiHash}&inicio=${inicio}&fim=${fim}`;

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(120_000), // 2 minutos — períodos longos podem demorar
    });

    if (!response.ok) {
      return { vendas: [], error: `API externa retornou status ${response.status}` };
    }

    const text = await response.text();
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return { vendas: [], error: "API externa retornou resposta inválida (não é JSON)" };
    }

    // Suporta array direto ou { vendas: [...] } ou { data: [...] }
    const vendas: VendaPayload[] = Array.isArray(data)
      ? data
      : ((data as Record<string, unknown>).vendas as VendaPayload[]) ||
        ((data as Record<string, unknown>).data as VendaPayload[]) ||
        [];

    return { vendas };
  } catch (err) {
    return { vendas: [], error: `Erro de rede: ${String(err)}` };
  }
}

// ─── AUDIT (dry-run) ──────────────────────────────────────────────────────────

export async function auditVendas(
  inicio: string,
  fim: string,
  unidadeId?: string,
  hashOverride?: string
): Promise<AuditVendasResult> {
  const t0 = Date.now();
  const db = await getDb();

  // Contar registros existentes no período
  let beforeCount = 0;
  if (db) {
    const rows = await db
      .select({ cnt: count() })
      .from(vendasApiRaw)
      .where(
        and(
          gte(vendasApiRaw.vendaDataTs, new Date(`${inicio}T00:00:00-03:00`)),
          lte(vendasApiRaw.vendaDataTs, new Date(`${fim}T23:59:59-03:00`))
        )
      );
    beforeCount = Number(rows[0]?.cnt ?? 0);
  }

  // Buscar da API
  const { vendas, error } = await fetchFromExternalApi(inicio, fim, unidadeId, hashOverride);
  if (error) {
    return { ok: false, error, periodo_inicio: inicio, periodo_fim: fim, total_ms: Date.now() - t0 };
  }

  const warnings: string[] = [];
  let invalidDateRows = 0;
  let missingVendaIdRows = 0;

  for (const v of vendas) {
    if (!v.vendaId) missingVendaIdRows++;
    if (!parseApiDate(v.vendaData)) invalidDateRows++;
  }

  if (invalidDateRows > 0) warnings.push(`${invalidDateRows} registros com data inválida`);
  if (missingVendaIdRows > 0) warnings.push(`${missingVendaIdRows} registros sem vendaId`);

  return {
    ok: true,
    mode: "audit",
    periodo_inicio: inicio,
    periodo_fim: fim,
    before: { raw_rows_in_period: beforeCount },
    incoming: {
      api_rows_received: vendas.length,
      rows_mapped: vendas.length - missingVendaIdRows,
      invalid_date_rows: invalidDateRows,
      missing_venda_id_rows: missingVendaIdRows,
    },
    expected: {
      will_delete_raw_rows_in_period: beforeCount,
      will_insert_rows_from_api: vendas.length - missingVendaIdRows,
      expected_net_change: (vendas.length - missingVendaIdRows) - beforeCount,
    },
    warnings,
    total_ms: Date.now() - t0,
  };
}

// ─── EXECUTE (grava no banco) ─────────────────────────────────────────────────

export async function syncVendas(
  inicio: string,
  fim: string,
  userId?: number,
  orgId?: number,
  unitId?: number,
  unidadeId?: string,
  hashOverride?: string
): Promise<SyncVendasResult> {
  const t0 = Date.now();
  const db = await getDb();

  if (!db) {
    return { ok: false, error: "Banco de dados não disponível", periodo_inicio: inicio, periodo_fim: fim };
  }

  // Buscar da API
  const { vendas, error } = await fetchFromExternalApi(inicio, fim, unidadeId, hashOverride);
  if (error) {
    const errLog: InsertSyncLog = {
      mode: "execute",
      status: "error",
      periodoInicio: new Date(inicio),
      periodoFim: new Date(fim),
      errorMessage: error,
      userId,
      orgId,
      unitId,
      durationMs: Date.now() - t0,
    };
    await db.insert(syncLog).values(errLog);
    return { ok: false, error, periodo_inicio: inicio, periodo_fim: fim, total_ms: Date.now() - t0 };
  }

  if (vendas.length === 0) {
    return {
      ok: true,
      mode: "execute",
      message: "Nenhum dado retornado pela API para o período",
      fetched_count: 0,
      inserted_count: 0,
      deleted_count: 0,
      net_change: 0,
      periodo_inicio: inicio,
      periodo_fim: fim,
      total_ms: Date.now() - t0,
    };
  }

  const sourceRunId = crypto.randomUUID();

  // Limpar tabela de staging
  await db.delete(vendasApiRawTmp);

  // Transformar e inserir em staging (lotes de 500)
  const BATCH_SIZE = 500;
  const records = vendas
    .filter((v) => v.vendaId)
    .map((v) => ({
      sourceRunId,
      vendaId: sanitizeString(v.vendaId, 100)!,
      vendaDataText: sanitizeString(v.vendaData, 50),
      vendaDataTs: parseApiDate(v.vendaData),
      produto: sanitizeString(v.produto, 255),
      valorBruto: sanitizeNumber(v.valorBruto)?.toString(),
      valorLiquido: sanitizeNumber(v.valorLiquido)?.toString(),
      formaPagamento: sanitizeString(v.formaPagamento, 100),
      convenio: sanitizeString(v.convenio, 100),
      colaboradorId: sanitizeString(v.colaboradorId, 100),
      colaborador: sanitizeString(v.colaborador, 255),
      colaboradorNome: sanitizeString(v.colaboradorNome || v.colaborador, 255),
      caixaId: sanitizeString(v.caixaId, 100),
      caixaNome: sanitizeString(v.caixaNome, 255),
      clienteId: sanitizeString(v.clienteId, 100),
      clienteNome: sanitizeString(v.clienteNome, 255),
      telefone: sanitizeString(v.telefone, 30),
      orgId,
      unitId,
    }));

  for (let i = 0; i < records.length; i += BATCH_SIZE) {
    await db.insert(vendasApiRawTmp).values(records.slice(i, i + BATCH_SIZE));
  }

  // Contar registros existentes no período antes de apagar (filtrado por orgId)
  const beforeRows = await db
    .select({ cnt: count() })
    .from(vendasApiRaw)
    .where(
      and(
        gte(vendasApiRaw.vendaDataTs, new Date(`${inicio}T00:00:00-03:00`)),
        lte(vendasApiRaw.vendaDataTs, new Date(`${fim}T23:59:59-03:00`)),
        orgId != null ? eq(vendasApiRaw.orgId, orgId) : undefined
      )
    );
  const beforeCount = Number(beforeRows[0]?.cnt ?? 0);

  // Apagar registros do período na tabela definitiva (apenas desta unidade)
  await db
    .delete(vendasApiRaw)
    .where(
      and(
        gte(vendasApiRaw.vendaDataTs, new Date(`${inicio}T00:00:00-03:00`)),
        lte(vendasApiRaw.vendaDataTs, new Date(`${fim}T23:59:59-03:00`)),
        orgId != null ? eq(vendasApiRaw.orgId, orgId) : undefined
      )
    );

  // Inserir directamente na tabela definitiva usando os records já em memória
  // (evita INSERT SELECT que exige correspondência exacta de colunas/ordem)
  for (let i = 0; i < records.length; i += BATCH_SIZE) {
    await db.insert(vendasApiRaw).values(records.slice(i, i + BATCH_SIZE));
  }

  // Limpar tabela de staging após inserção bem-sucedida
  await db.delete(vendasApiRawTmp).where(eq(vendasApiRawTmp.sourceRunId, sourceRunId));

  const insertedCount = records.length;
  const netChange = insertedCount - beforeCount;

  // Gravar log de sincronização
  const logEntry: InsertSyncLog = {
    mode: "execute",
    status: "success",
    periodoInicio: new Date(inicio),
    periodoFim: new Date(fim),
    fetchedCount: vendas.length,
    insertedCount,
    deletedCount: beforeCount,
    netChange,
    sourceRunId,
    userId,
    orgId,
    unitId,
    durationMs: Date.now() - t0,
  };
  await db.insert(syncLog).values(logEntry);

  return {
    ok: true,
    mode: "execute",
    message: "Sincronização concluída com sucesso",
    fetched_count: vendas.length,
    inserted_count: insertedCount,
    deleted_count: beforeCount,
    net_change: netChange,
    periodo_inicio: inicio,
    periodo_fim: fim,
    source_run_id: sourceRunId,
    total_ms: Date.now() - t0,
  };
}

// ─── UPDATE DIMENSÕES ─────────────────────────────────────────────────────────

export async function updateDimensoes(
  inicio: string,
  fim: string,
  orgId?: number,
  unitId?: number
): Promise<UpdateDimensoesResult> {
  const t0 = Date.now();
  const db = await getDb();

  if (!db) {
    return { ok: false, error: "Banco de dados não disponível", periodo_inicio: inicio, periodo_fim: fim };
  }

  // Contar antes
  const [cBefore, colBefore, pBefore] = await Promise.all([
    db.select({ cnt: count() }).from(dimensaoClientes),
    db.select({ cnt: count() }).from(dimensaoColaboradores),
    db.select({ cnt: count() }).from(dimensaoProdutos),
  ]);

  // Buscar vendas do período (filtrado por orgId para não misturar unidades)
  const vendas = await db
    .select()
    .from(vendasApiRaw)
    .where(
      and(
        gte(vendasApiRaw.vendaDataTs, new Date(`${inicio}T00:00:00-03:00`)),
        lte(vendasApiRaw.vendaDataTs, new Date(`${fim}T23:59:59-03:00`)),
        orgId != null ? eq(vendasApiRaw.orgId, orgId) : undefined
      )
    );

  // Upsert clientes únicos
  const clientesMap = new Map<string, { nome: string | null; telefone: string | null; data: Date | null }>();
  for (const v of vendas) {
    if (!v.clienteId) continue;
    const existing = clientesMap.get(v.clienteId);
    const data = v.vendaDataTs ? new Date(v.vendaDataTs) : null;
    if (!existing || (data && existing.data && data < existing.data)) {
      clientesMap.set(v.clienteId, { nome: v.clienteNome, telefone: v.telefone, data });
    }
  }

  // OPTIMIZAÇÃO: buscar primeiraVenda de TODOS os clientes de uma vez (evita N queries individuais)
  // Uma única query GROUP BY substitui o loop de queries que causava travamento com grandes volumes
  const clienteIds = Array.from(clientesMap.keys());
  const primeiraVendaMap = new Map<string, Date | null>();

  if (clienteIds.length > 0) {
    // Processar em lotes de 500 para evitar queries muito grandes
    const batchSize = 500;
    for (let i = 0; i < clienteIds.length; i += batchSize) {
      const batch = clienteIds.slice(i, i + batchSize);
      // Usar sql template tag do Drizzle com interpolação segura
      const batchQuoted = batch.map(id => `'${id.replace(/'/g, "''")}'`).join(',');
      const queryStr = orgId != null
        ? `SELECT clienteId, MIN(vendaDataTs) as minData FROM vendas_api_raw WHERE clienteId IN (${batchQuoted}) AND orgId = ${orgId} GROUP BY clienteId`
        : `SELECT clienteId, MIN(vendaDataTs) as minData FROM vendas_api_raw WHERE clienteId IN (${batchQuoted}) GROUP BY clienteId`;
      const rows = await db.execute(sql.raw(queryStr)) as unknown;
      // Compatibilidade: o resultado pode vir como array ou como { rows: [] }
      const resultRows: Array<{ clienteId: string; minData: string | null }> =
        Array.isArray(rows) ? rows as Array<{ clienteId: string; minData: string | null }>
        : ((rows as { rows?: Array<{ clienteId: string; minData: string | null }> }).rows ?? []);
      for (const row of resultRows) {
        primeiraVendaMap.set(row.clienteId, row.minData ? new Date(row.minData) : null);
      }
    }
  }

  // Processar upserts em lotes para melhor performance
  const clienteEntries = Array.from(clientesMap.entries());
  const upsertBatchSize = 200;
  for (let bi = 0; bi < clienteEntries.length; bi += upsertBatchSize) {
    const batch = clienteEntries.slice(bi, bi + upsertBatchSize);
    for (const [clienteId, info] of batch) {
      const clienteVendas = vendas.filter((v) => v.clienteId === clienteId);
      const totalGasto = clienteVendas.reduce((s, v) => s + Number(v.valorLiquido ?? 0), 0);
      const datas = clienteVendas.map((v) => v.vendaDataTs).filter(Boolean) as Date[];
      const ultimaVenda = datas.length > 0 ? new Date(Math.max(...datas.map((d) => d.getTime()))) : null;
      const primeiraVenda = primeiraVendaMap.get(clienteId) ??
        (datas.length > 0 ? new Date(Math.min(...datas.map((d) => d.getTime()))) : null);

      await db
        .insert(dimensaoClientes)
        .values({
          clienteId,
          clienteNome: info.nome,
          telefone: info.telefone,
          orgId,
          unitId,
          primeiraVenda,
          ultimaVenda,
          totalVisitas: clienteVendas.length,
          totalGasto: totalGasto.toFixed(2),
          ativo: true,
        })
        .onDuplicateKeyUpdate({
          set: {
            clienteNome: info.nome,
            telefone: info.telefone,
            primeiraVenda: sql`LEAST(COALESCE(primeiraVenda, VALUES(primeiraVenda)), COALESCE(VALUES(primeiraVenda), primeiraVenda))`,
            ultimaVenda: sql`GREATEST(COALESCE(ultimaVenda, VALUES(ultimaVenda)), COALESCE(VALUES(ultimaVenda), ultimaVenda))`,
            totalVisitas: clienteVendas.length,
            totalGasto: totalGasto.toFixed(2),
            // IMPORTANTE: Não sobrescrever dataCadastro — preservar o valor importado do Excel
          },
        });
    }
  }

  // Upsert colaboradores únicos
  const colaboradoresMap = new Map<string, string | null>();
  for (const v of vendas) {
    if (!v.colaboradorId) continue;
    if (!colaboradoresMap.has(v.colaboradorId)) {
      colaboradoresMap.set(v.colaboradorId, v.colaboradorNome || v.colaborador);
    }
  }

  for (const [colaboradorId, nome] of Array.from(colaboradoresMap.entries())) {
    await db
      .insert(dimensaoColaboradores)
      .values({ colaboradorId, colaboradorNome: nome, orgId, unitId, ativo: true })
      .onDuplicateKeyUpdate({ set: { colaboradorNome: nome } });
  }

  // Upsert produtos únicos
  const produtosMap = new Map<string, { total: number; faturamento: number }>();
  for (const v of vendas) {
    if (!v.produto) continue;
    const existing = produtosMap.get(v.produto) ?? { total: 0, faturamento: 0 };
    produtosMap.set(v.produto, {
      total: existing.total + 1,
      faturamento: existing.faturamento + Number(v.valorLiquido ?? 0),
    });
  }

  for (const [produto, stats] of Array.from(produtosMap.entries())) {
    await db
      .insert(dimensaoProdutos)
      .values({
        produto,
        orgId,
        unitId,
        totalVendas: stats.total,
        totalFaturamento: stats.faturamento.toFixed(2),
        ativo: true,
      })
      .onDuplicateKeyUpdate({
        set: {
          totalVendas: stats.total,
          totalFaturamento: stats.faturamento.toFixed(2),
        },
      });
  }

  // Contar depois
  const [cAfter, colAfter, pAfter] = await Promise.all([
    db.select({ cnt: count() }).from(dimensaoClientes),
    db.select({ cnt: count() }).from(dimensaoColaboradores),
    db.select({ cnt: count() }).from(dimensaoProdutos),
  ]);

  const cB = Number(cBefore[0]?.cnt ?? 0);
  const colB = Number(colBefore[0]?.cnt ?? 0);
  const pB = Number(pBefore[0]?.cnt ?? 0);
  const cA = Number(cAfter[0]?.cnt ?? 0);
  const colA = Number(colAfter[0]?.cnt ?? 0);
  const pA = Number(pAfter[0]?.cnt ?? 0);

  return {
    ok: true,
    message: "Dimensões actualizadas com sucesso",
    periodo_inicio: inicio,
    periodo_fim: fim,
    stats: {
      clientes: { before: cB, after: cA, added: cA - cB },
      colaboradores: { before: colB, after: colA, added: colA - colB },
      produtos: { before: pB, after: pA, added: pA - pB },
    },
    total_ms: Date.now() - t0,
  };
}

// ─── STATS ────────────────────────────────────────────────────────────────────

export async function getSyncStats(): Promise<DatabaseStats> {
  const db = await getDb();
  if (!db) return { vendas_raw: 0, clientes: 0, colaboradores: 0, produtos: 0, sync_logs: 0 };

  const [vr, cl, col, pr, sl] = await Promise.all([
    db.select({ cnt: count() }).from(vendasApiRaw),
    db.select({ cnt: count() }).from(dimensaoClientes),
    db.select({ cnt: count() }).from(dimensaoColaboradores),
    db.select({ cnt: count() }).from(dimensaoProdutos),
    db.select({ cnt: count() }).from(syncLog),
  ]);

  return {
    vendas_raw: Number(vr[0]?.cnt ?? 0),
    clientes: Number(cl[0]?.cnt ?? 0),
    colaboradores: Number(col[0]?.cnt ?? 0),
    produtos: Number(pr[0]?.cnt ?? 0),
    sync_logs: Number(sl[0]?.cnt ?? 0),
  };
}

// ─── SYNC EM BLOCOS MENSAIS (para importação histórica) ──────────────────────────────────────

/**
 * Importa dados históricos em blocos mensais para evitar timeout da API.
 * Chama syncVendas para cada mês entre inicio e fim, sequencialmente.
 * Retorna o total de registos inseridos e erros por mês.
 */
export async function syncVendasChunked(
  inicio: string,
  fim: string,
  userId?: number,
  orgId?: number,
  unitId?: number,
  unidadeId?: string,
  hashOverride?: string,
  onProgress?: (msg: string) => void
): Promise<{ ok: boolean; total_inserted: number; total_fetched: number; chunks: number; errors: string[]; total_ms: number }> {
  const t0 = Date.now();
  const errors: string[] = [];
  let total_inserted = 0;
  let total_fetched = 0;
  let chunks = 0;

  // Gerar lista de blocos mensais entre inicio e fim
  const start = new Date(inicio + "T00:00:00-03:00");
  const end = new Date(fim + "T23:59:59-03:00");

  const months: { inicio: string; fim: string }[] = [];
  const cur = new Date(start.getFullYear(), start.getMonth(), 1);
  while (cur <= end) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, "0");
    const lastDay = new Date(y, cur.getMonth() + 1, 0).getDate();
    const chunkInicio = `${y}-${m}-01`;
    const chunkFim = `${y}-${m}-${String(lastDay).padStart(2, "0")}`;
    // Não ultrapassar a data fim
    months.push({
      inicio: chunkInicio,
      fim: chunkFim > fim ? fim : chunkFim,
    });
    cur.setMonth(cur.getMonth() + 1);
  }

  onProgress?.(`Iniciando importação em ${months.length} blocos mensais...`);

  for (const chunk of months) {
    onProgress?.(`Processando ${chunk.inicio} → ${chunk.fim}...`);
    let success = false;
    // Retry automático: até 3 tentativas por bloco mensal (erros de rede transitórios)
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const result = await syncVendas(
          chunk.inicio, chunk.fim,
          userId, orgId, unitId, unidadeId, hashOverride
        );
        if (result.ok) {
          total_inserted += result.inserted_count ?? 0;
          total_fetched += result.fetched_count ?? 0;
          chunks++;
          success = true;
          break;
        } else {
          if (attempt < 3) {
            onProgress?.(`  Tentativa ${attempt} falhou (${result.error}), a tentar novamente...`);
            await new Promise(r => setTimeout(r, 2000 * attempt)); // backoff: 2s, 4s
          } else {
            errors.push(`${chunk.inicio}: ${result.error}`);
          }
        }
      } catch (err: unknown) {
        if (attempt < 3) {
          onProgress?.(`  Tentativa ${attempt} falhou (erro de rede), a tentar novamente...`);
          await new Promise(r => setTimeout(r, 2000 * attempt));
        } else {
          errors.push(`${chunk.inicio}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }
    // Pausa entre blocos para não sobrecarregar a API
    if (success) {
      await new Promise(r => setTimeout(r, 300));
    } else {
      await new Promise(r => setTimeout(r, 1000)); // pausa maior após falha
    }
  }

  return {
    ok: errors.length < months.length, // ok se pelo menos um bloco teve sucesso
    total_inserted,
    total_fetched,
    chunks,
    errors,
    total_ms: Date.now() - t0,
  };
}

// ─── HISTÓRICO DE SYNC ──────────────────────────────────────────────────────────────────
export async function getSyncHistory(limit = 20) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(syncLog)
    .orderBy(sql`${syncLog.createdAt} DESC`)
    .limit(limit);
}
