import { and, asc, desc, eq, gt, gte, lt, lte, sql, count, like, or, isNull, isNotNull, ne } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertUser, users, userProfiles, orgs, units,
  colaboradores, servicos, clientes, vendas, regrasComissao, comissoes,
  folgas, feriados, relatoriosSemanais, auditLog,
  vendasApiRaw, dimensaoClientes, dimensaoColaboradores, dimensaoProdutos,
  metas, InsertMeta,
} from "../drizzle/schema";
import { ENV } from "./_core/env";
import { notifyOwner } from "./_core/notification";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try { _db = drizzle(process.env.DATABASE_URL); }
    catch (error) { console.warn("[Database] Failed to connect:", error); _db = null; }
  }
  return _db;
}

// ─── HELPERS ──────────────────────────────────────────────────────────────

/** Converte string YYYY-MM-DD para Date UTC início do dia em BRT (UTC-3 = 00:00 BRT = 03:00 UTC) */
function toDateStart(d: string) { return new Date(`${d}T03:00:00.000Z`); }
/** Converte string YYYY-MM-DD para Date UTC fim do dia em BRT (UTC-3 = 23:59 BRT = 02:59 UTC dia seguinte) */
function toDateEnd(d: string) {
  const dt = new Date(`${d}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + 1);
  dt.setUTCHours(2, 59, 59, 999);
  return dt;
}

// ─── USERS ────────────────────────────────────────────────────────────────

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) { console.warn("[Database] Cannot upsert user: database not available"); return; }
  try {
    const values: InsertUser = { openId: user.openId };
    const updateSet: Record<string, unknown> = {};
    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];
    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };
    textFields.forEach(assignNullable);
    if (user.lastSignedIn !== undefined) { values.lastSignedIn = user.lastSignedIn; updateSet.lastSignedIn = user.lastSignedIn; }
    if (user.role !== undefined) { values.role = user.role; updateSet.role = user.role; }
    else if (user.openId === ENV.ownerOpenId) { values.role = "admin"; updateSet.role = "admin"; }
    if (!values.lastSignedIn) values.lastSignedIn = new Date();
    if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
    await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
  } catch (error) { console.error("[Database] Failed to upsert user:", error); throw error; }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getAllUsers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(users).orderBy(desc(users.createdAt));
}

// ─── USER PROFILES ────────────────────────────────────────────────────────

export async function getUserProfile(userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1);
  return result[0];
}

export async function upsertUserProfile(data: typeof userProfiles.$inferInsert) {
  const db = await getDb();
  if (!db) return;
  await db.insert(userProfiles).values(data).onDuplicateKeyUpdate({
    set: { displayName: data.displayName, roleBase: data.roleBase, orgId: data.orgId, unitId: data.unitId, colaboradorId: data.colaboradorId, isActive: data.isActive },
  });
}

export async function getAllUserProfiles() {
  const db = await getDb();
  if (!db) return [];
  return db.select({ profile: userProfiles, user: users })
    .from(userProfiles)
    .leftJoin(users, eq(userProfiles.userId, users.id))
    .orderBy(desc(userProfiles.createdAt));
}

// ─── ORGS ─────────────────────────────────────────────────────────────────

export async function getAllOrgs() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(orgs).orderBy(orgs.nome);
}

export async function createOrg(data: typeof orgs.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.insert(orgs).values(data);
}

export async function updateOrg(id: number, data: Partial<typeof orgs.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.update(orgs).set({ ...data, updatedAt: new Date() }).where(eq(orgs.id, id));
}

// ─── UNITS ────────────────────────────────────────────────────────────────

export async function getAllUnits(orgId?: number) {
  const db = await getDb();
  if (!db) return [];
  if (orgId) return db.select().from(units).where(eq(units.orgId, orgId)).orderBy(units.nome);
  return db.select().from(units).orderBy(units.nome);
}

export async function createUnit(data: typeof units.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.insert(units).values(data);
}

export async function updateUnit(id: number, data: Partial<typeof units.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.update(units).set({ ...data, updatedAt: new Date() }).where(eq(units.id, id));
}

// ─── COLABORADORES (tabela legada + dimensão raw) ─────────────────────────

export async function getColaboradores(filters?: { unitId?: number; orgId?: number; ativo?: boolean }) {
  const db = await getDb();
  if (!db) return [];
  // Retorna da dimensão de colaboradores (dados reais sincronizados), filtrado por orgId se fornecido
  if (filters?.orgId) {
    return db.select().from(dimensaoColaboradores)
      .where(eq(dimensaoColaboradores.orgId, filters.orgId))
      .orderBy(dimensaoColaboradores.colaboradorNome);
  }
  return db.select().from(dimensaoColaboradores).orderBy(dimensaoColaboradores.colaboradorNome);
}

export async function getColaboradorById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(dimensaoColaboradores).where(eq(dimensaoColaboradores.id, id)).limit(1);
  return result[0];
}

export async function createColaborador(data: typeof colaboradores.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.insert(colaboradores).values(data);
}

export async function updateColaborador(id: number, data: Partial<typeof colaboradores.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.update(colaboradores).set({ ...data, updatedAt: new Date() }).where(eq(colaboradores.id, id));
}

/** Desempenho individual de um colaborador por período */
export async function getColaboradorDesempenho(colaboradorNome: string, dataInicio: string, dataFim: string) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select({
    atendimentos: sql<number>`COUNT(*)`,
    faturamento: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    faturamentoLiquido: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    clientesUnicos: sql<number>`COUNT(DISTINCT ${vendasApiRaw.clienteId})`,
    ticketMedio: sql<number>`CASE WHEN COUNT(*) > 0 THEN SUM(${vendasApiRaw.valorLiquido}) / COUNT(*) ELSE 0 END`,
  })
    .from(vendasApiRaw)
    .where(and(
      eq(vendasApiRaw.colaboradorNome, colaboradorNome),
      ne(vendasApiRaw.produto, ''),

      gte(vendasApiRaw.vendaDataTs, toDateStart(dataInicio)),
      lte(vendasApiRaw.vendaDataTs, toDateEnd(dataFim)),
    ));
  return rows[0] ?? null;
}

/** Ranking de colaboradores por período */
export async function getRankingColaboradores(dataInicio: string, dataFim: string) {
  const db = await getDb();
  if (!db) return [];
  return db.select({
    colaboradorNome: vendasApiRaw.colaboradorNome,
    colaboradorId: vendasApiRaw.colaboradorId,
    atendimentos: sql<number>`COUNT(*)`,
    faturamento: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    faturamentoLiquido: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    clientesUnicos: sql<number>`COUNT(DISTINCT ${vendasApiRaw.clienteId})`,
    ticketMedio: sql<number>`CASE WHEN COUNT(*) > 0 THEN SUM(${vendasApiRaw.valorLiquido}) / COUNT(*) ELSE 0 END`,
  })
    .from(vendasApiRaw)
    .where(and(
      ne(vendasApiRaw.produto, ''),

      gte(vendasApiRaw.vendaDataTs, toDateStart(dataInicio)),
      lte(vendasApiRaw.vendaDataTs, toDateEnd(dataFim)),
      ne(vendasApiRaw.colaboradorNome, ""),
    ))
    .groupBy(vendasApiRaw.colaboradorNome, vendasApiRaw.colaboradorId)
    .orderBy(sql`SUM(${vendasApiRaw.valorLiquido}) DESC`);
}

/** Ranking completo de colaboradores com todos os KPIs (para o card de desempenho por barbeiro) */
export async function getRankingColaboradoresCompleto(filters: { dataInicio: string; dataFim: string; orgId?: number }) {
  const db = await getDb();
  if (!db) return [];

  const conditions = [
    ne(vendasApiRaw.produto, ''),

    gte(vendasApiRaw.vendaDataTs, toDateStart(filters.dataInicio)),
    lte(vendasApiRaw.vendaDataTs, toDateEnd(filters.dataFim)),
    ne(vendasApiRaw.colaboradorNome, ""),
  ];
  if (filters.orgId) conditions.push(eq(vendasApiRaw.orgId, filters.orgId));

  // Query principal: todos os KPIs por colaborador
  const rows = await db.select({
    colaboradorNome: vendasApiRaw.colaboradorNome,
    colaboradorId: vendasApiRaw.colaboradorId,
    faturamento: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    atendimentos: sql<number>`COUNT(DISTINCT ${vendasApiRaw.vendaId})`,
    ticketMedio: sql<number>`CASE WHEN COUNT(DISTINCT ${vendasApiRaw.vendaId}) > 0 THEN SUM(${vendasApiRaw.valorLiquido}) / COUNT(DISTINCT ${vendasApiRaw.vendaId}) ELSE 0 END`,
    clientesUnicos: sql<number>`COUNT(DISTINCT ${vendasApiRaw.clienteId})`,
    diasTrabalhados: sql<number>`COUNT(DISTINCT LEFT(${vendasApiRaw.vendaDataText}, 10))`,
    extrasQtd: sql<number>`SUM(CASE WHEN NOT (${sql.raw(SERVICOS_BASE_PATTERN)}) AND NOT (${sql.raw(PRODUTOS_FISICOS_PATTERN)}) AND ${vendasApiRaw.produto} != '' THEN 1 ELSE 0 END)`,
    extrasValor: sql<number>`COALESCE(SUM(CASE WHEN NOT (${sql.raw(SERVICOS_BASE_PATTERN)}) AND NOT (${sql.raw(PRODUTOS_FISICOS_PATTERN)}) AND ${vendasApiRaw.produto} != '' THEN ${vendasApiRaw.valorLiquido} ELSE 0 END), 0)`,
    servicosTotais: sql<number>`SUM(CASE WHEN NOT (${sql.raw(PRODUTOS_FISICOS_PATTERN)}) AND ${vendasApiRaw.produto} != '' THEN 1 ELSE 0 END)`,
  })
    .from(vendasApiRaw)
    .where(and(...conditions))
    .groupBy(vendasApiRaw.colaboradorNome, vendasApiRaw.colaboradorId)
    .orderBy(sql`SUM(${vendasApiRaw.valorLiquido}) DESC`);

  // Clientes novos por colaborador: clientes cuja primeira venda (em qualquer período) foi feita por este colaborador
  // Simplificação: clientes que aparecem pela primeira vez no período com este colaborador
  const novosRows = await db.select({
    colaboradorNome: vendasApiRaw.colaboradorNome,
    clientesNovos: sql<number>`COUNT(DISTINCT ${vendasApiRaw.clienteId})`,
  })
    .from(vendasApiRaw)
    .where(and(
      ne(vendasApiRaw.produto, ''),

      gte(vendasApiRaw.vendaDataTs, toDateStart(filters.dataInicio)),
      lte(vendasApiRaw.vendaDataTs, toDateEnd(filters.dataFim)),
      ne(vendasApiRaw.colaboradorNome, ""),
      // Clientes novos: se a org tem dataCadastro importado, usar apenas dataCadastro;
      // senão usar primeiraVenda. Usar UNION para não misturar os dois grupos.
      sql`${vendasApiRaw.clienteId} IN (
        SELECT clienteId FROM dimensao_clientes
        WHERE dataCadastro >= ${filters.dataInicio} AND dataCadastro <= ${filters.dataFim}
        UNION
        SELECT clienteId FROM dimensao_clientes
        WHERE dataCadastro IS NULL
          AND primeiraVenda >= ${toDateStart(filters.dataInicio)} AND primeiraVenda <= ${toDateEnd(filters.dataFim)}
          AND orgId NOT IN (SELECT DISTINCT orgId FROM dimensao_clientes WHERE dataCadastro IS NOT NULL AND orgId IS NOT NULL)
      )`,
    ))
    .groupBy(vendasApiRaw.colaboradorNome);

  const novosMap = new Map(novosRows.map(r => [r.colaboradorNome, Number(r.clientesNovos ?? 0)]));

  return rows
    .filter(r => String(r.colaboradorNome ?? "") !== "Colaborador Caixa")
    .map(r => ({
      colaboradorNome: String(r.colaboradorNome ?? ""),
      colaboradorId: String(r.colaboradorId ?? ""),
      faturamento: Number(r.faturamento ?? 0),
      atendimentos: Number(r.atendimentos ?? 0),
      ticketMedio: Number(r.ticketMedio ?? 0),
      clientesUnicos: Number(r.clientesUnicos ?? 0),
      clientesNovos: novosMap.get(r.colaboradorNome ?? "") ?? 0,
      diasTrabalhados: Number(r.diasTrabalhados ?? 0),
      extrasQtd: Number(r.extrasQtd ?? 0),
      extrasValor: Number(r.extrasValor ?? 0),
      servicosTotais: Number(r.servicosTotais ?? 0),
      fatPorDia: Number(r.diasTrabalhados ?? 0) > 0 ? Number(r.faturamento ?? 0) / Number(r.diasTrabalhados) : 0,
    }));
}

/** Dias trabalhados por colaborador em um mês */
export async function getDiasTrabalhados(dataInicio: string, dataFim: string, orgId?: number) {
  const db = await getDb();
  if (!db) return [];
  const conditions: any[] = [
    ne(vendasApiRaw.produto, ''),

    gte(vendasApiRaw.vendaDataTs, toDateStart(dataInicio)),
    lte(vendasApiRaw.vendaDataTs, toDateEnd(dataFim)),
    ne(vendasApiRaw.colaboradorNome, ""),
  ];
  if (orgId != null) conditions.push(eq(vendasApiRaw.orgId, orgId));
  return db.select({
    colaboradorNome: vendasApiRaw.colaboradorNome,
    diasTrabalhados: sql<number>`COUNT(DISTINCT DATE(${vendasApiRaw.vendaDataTs}))`,
  })
    .from(vendasApiRaw)
    .where(and(...conditions))
    .groupBy(vendasApiRaw.colaboradorNome)
    .orderBy(vendasApiRaw.colaboradorNome);
}

// ─── SERVIÇOS (dimensão de produtos raw) ──────────────────────────────────

export async function getServicos(filters?: { orgId?: number; unitId?: number; ativo?: boolean }) {
  const db = await getDb();
  if (!db) return [];
  // Retorna da dimensão de produtos (dados reais sincronizados)
  return db.select().from(dimensaoProdutos).orderBy(desc(dimensaoProdutos.totalFaturamento));
}

export async function getServicosComStats(dataInicio: string, dataFim: string, orgId?: number) {
  const db = await getDb();
  if (!db) return [];
  const conditions: any[] = [
    ne(vendasApiRaw.produto, ''),

    gte(vendasApiRaw.vendaDataTs, toDateStart(dataInicio)),
    lte(vendasApiRaw.vendaDataTs, toDateEnd(dataFim)),
  ];
  if (orgId != null) conditions.push(eq(vendasApiRaw.orgId, orgId));
  return db.select({
    produto: vendasApiRaw.produto,
    qtdVendas: sql<number>`COUNT(*)`,
    faturamento: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    faturamentoLiquido: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    ticketMedio: sql<number>`CASE WHEN COUNT(*) > 0 THEN SUM(${vendasApiRaw.valorLiquido}) / COUNT(*) ELSE 0 END`,
    clientesUnicos: sql<number>`COUNT(DISTINCT ${vendasApiRaw.clienteId})`,
  })
    .from(vendasApiRaw)
    .where(and(...conditions))
    .groupBy(vendasApiRaw.produto)
    .orderBy(sql`SUM(${vendasApiRaw.valorLiquido}) DESC`);
}

export async function createServico(data: typeof servicos.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.insert(servicos).values(data);
}

export async function updateServico(id: number, data: Partial<typeof servicos.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.update(servicos).set({ ...data, updatedAt: new Date() }).where(eq(servicos.id, id));
}

export async function deleteServico(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.delete(servicos).where(eq(servicos.id, id));
}

// ─── CLIENTES (dimensão raw) ───────────────────────────────────────────────

/**
 * Lista de clientes únicos calculada a partir de vendas_api_raw.
 * Quando orgId é fornecido, retorna apenas clientes que compraram naquela unidade.
 * Isso permite que o mesmo cliente apareça em múltiplas unidades com dados correctos de cada uma.
 */
export async function getClientes(filters?: { orgId?: number; unitId?: number; status?: string; search?: string }) {
  const db = await getDb();
  if (!db) return [];

  const baseConditions: any[] = [];
  if (filters?.orgId) baseConditions.push(eq(vendasApiRaw.orgId, filters.orgId));
  if (filters?.search) {
    baseConditions.push(or(
      like(vendasApiRaw.clienteNome, `%${filters.search}%`),
      like(vendasApiRaw.telefone, `%${filters.search}%`),
    ) as any);
  }

  // Agregar dados por cliente a partir das vendas
  const rows = await db.select({
    clienteId: vendasApiRaw.clienteId,
    nome: sql<string>`MAX(${vendasApiRaw.clienteNome})`,
    telefone: sql<string>`MAX(${vendasApiRaw.telefone})`,
    totalVisitas: sql<number>`COUNT(DISTINCT DATE(${vendasApiRaw.vendaDataTs}))`,
    totalGasto: sql<string>`CAST(SUM(${vendasApiRaw.valorLiquido}) AS CHAR)`,
    ultimaVisita: sql<Date>`MAX(${vendasApiRaw.vendaDataTs})`,
    primeiraVenda: sql<Date>`MIN(${vendasApiRaw.vendaDataTs})`,
    status: sql<string>`CASE
      WHEN COUNT(DISTINCT DATE(${vendasApiRaw.vendaDataTs})) = 1 THEN 'novo'
      WHEN MAX(${vendasApiRaw.vendaDataTs}) < DATE_SUB(NOW(), INTERVAL 90 DAY) THEN 'perdido'
      WHEN MAX(${vendasApiRaw.vendaDataTs}) < DATE_SUB(NOW(), INTERVAL 45 DAY) THEN 'em_risco'
      ELSE 'ativo'
    END`,
  }).from(vendasApiRaw)
    .where(and(isNotNull(vendasApiRaw.clienteId), ...(baseConditions.length > 0 ? baseConditions : [sql`1=1`])))
    .groupBy(vendasApiRaw.clienteId)
    .having(
      filters?.status && filters.status !== 'all'
        ? filters.status === 'novo'
          ? sql`COUNT(DISTINCT DATE(${vendasApiRaw.vendaDataTs})) = 1`
          : filters.status === 'ativo'
            ? sql`MAX(${vendasApiRaw.vendaDataTs}) >= DATE_SUB(NOW(), INTERVAL 45 DAY) AND COUNT(DISTINCT DATE(${vendasApiRaw.vendaDataTs})) > 1`
            : filters.status === 'em_risco'
              ? sql`MAX(${vendasApiRaw.vendaDataTs}) < DATE_SUB(NOW(), INTERVAL 45 DAY) AND MAX(${vendasApiRaw.vendaDataTs}) >= DATE_SUB(NOW(), INTERVAL 90 DAY)`
              : sql`MAX(${vendasApiRaw.vendaDataTs}) < DATE_SUB(NOW(), INTERVAL 90 DAY)`
        : undefined
    )
    .orderBy(sql`MAX(${vendasApiRaw.vendaDataTs}) DESC`)
    .limit(500);

  return rows.map(r => ({ ...r, id: 0 }));
}

/**
 * Stats de clientes calculados a partir de vendas_api_raw por orgId.
 * Cada cliente é contado uma vez por unidade (agrupado por clienteId).
 */
export async function getClienteStats(orgId?: number, unitId?: number) {
  const db = await getDb();
  if (!db) return { total: 0, ativos: 0, emRisco: 0, perdidos: 0, novos: 0 };

  const whereClause = and(
    isNotNull(vendasApiRaw.clienteId),
    orgId != null ? eq(vendasApiRaw.orgId, orgId) : undefined,
  );

  // Agregar por cliente para obter ultima visita e total de visitas por unidade
  const subRows = await db.select({
    clienteId: vendasApiRaw.clienteId,
    ultimaVenda: sql<Date>`MAX(${vendasApiRaw.vendaDataTs})`,
    totalVisitas: sql<number>`COUNT(DISTINCT DATE(${vendasApiRaw.vendaDataTs}))`,
  }).from(vendasApiRaw)
    .where(whereClause)
    .groupBy(vendasApiRaw.clienteId);

  let total = 0, ativos = 0, emRisco = 0, perdidos = 0, novos = 0;
  const now = Date.now();
  const d45 = 45 * 24 * 60 * 60 * 1000;
  const d90 = 90 * 24 * 60 * 60 * 1000;

  for (const r of subRows) {
    total++;
    const ultima = r.ultimaVenda ? new Date(r.ultimaVenda).getTime() : 0;
    const diff = now - ultima;
    const visitas = Number(r.totalVisitas ?? 0);
    if (visitas === 1) novos++;
    else if (diff < d45) ativos++;
    else if (diff < d90) emRisco++;
    else perdidos++;
  }

  return { total, ativos, emRisco, perdidos, novos };
}

/** Clientes novos por mês (para análise de coorte) */
export async function getClientesNovosPorMes(meses: number = 6, orgId?: number) {
  const db = await getDb();
  if (!db) return [];
  const conditions: any[] = [gte(vendasApiRaw.vendaDataTs, sql`DATE_SUB(NOW(), INTERVAL ${meses} MONTH)`), ne(vendasApiRaw.produto, '')];
  if (orgId != null) conditions.push(eq(vendasApiRaw.orgId, orgId));
  return db.select({
    mes: sql<string>`DATE_FORMAT(${vendasApiRaw.vendaDataTs}, '%Y-%m')`,
    clientesNovos: sql<number>`COUNT(DISTINCT ${vendasApiRaw.clienteId})`,
  })
    .from(vendasApiRaw)
    .where(and(...conditions))
    .groupBy(sql`DATE_FORMAT(${vendasApiRaw.vendaDataTs}, '%Y-%m')`)
    .orderBy(sql`DATE_FORMAT(${vendasApiRaw.vendaDataTs}, '%Y-%m')`);
}

/** Retenção mensal calculada a partir de vendas_api_raw por orgId */
export async function getRetencaoMensal(orgId?: number) {
  const db = await getDb();
  if (!db) return [];

  const whereClause = and(
    isNotNull(vendasApiRaw.clienteId),
    orgId != null ? eq(vendasApiRaw.orgId, orgId) : undefined,
  );

  // Agregar por cliente: primeira venda e total de dias distintos visitados
  const clienteRows = await db.select({
    clienteId: vendasApiRaw.clienteId,
    primeiraVenda: sql<string>`DATE_FORMAT(MIN(${vendasApiRaw.vendaDataTs}), '%Y-%m')`,
    totalVisitas: sql<number>`COUNT(DISTINCT DATE(${vendasApiRaw.vendaDataTs}))`,
  }).from(vendasApiRaw)
    .where(whereClause)
    .groupBy(vendasApiRaw.clienteId);

  // Agrupar por mês da primeira venda
  const mesMap = new Map<string, { total: number; retornaram: number }>();
  for (const r of clienteRows) {
    const mes = r.primeiraVenda ?? 'unknown';
    const entry = mesMap.get(mes) ?? { total: 0, retornaram: 0 };
    entry.total++;
    if (Number(r.totalVisitas) > 1) entry.retornaram++;
    mesMap.set(mes, entry);
  }

  return Array.from(mesMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 12)
    .map(([mes, v]) => ({ mes, total: v.total, retornaram: v.retornaram }));
}

export async function createCliente(data: typeof clientes.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.insert(clientes).values(data);
}

export async function updateCliente(id: number, data: Partial<typeof clientes.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.update(clientes).set({ ...data, updatedAt: new Date() }).where(eq(clientes.id, id));
}

// ─── VENDAS (tabela raw) ───────────────────────────────────────────────────

export async function getVendas(filters: { dataInicio: string; dataFim: string; colaboradorNome?: string; orgId?: number; unitId?: number }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [
    ne(vendasApiRaw.produto, ''),

    gte(vendasApiRaw.vendaDataTs, toDateStart(filters.dataInicio)),
    lte(vendasApiRaw.vendaDataTs, toDateEnd(filters.dataFim)),
  ];
  if (filters.colaboradorNome) conditions.push(eq(vendasApiRaw.colaboradorNome, filters.colaboradorNome));
  return db.select().from(vendasApiRaw).where(and(...conditions)).orderBy(desc(vendasApiRaw.vendaDataTs)).limit(500);
}

// ─── DASHBOARD ────────────────────────────────────────────────────────────

// Produtos que são serviços BASE (corte, barba e acabamentos principais)
// Tudo que não for serviço base e não for produto físico é considerado EXTRA
const PRODUTOS_FISICOS_PATTERN = `produto LIKE '%Cera%' OR produto LIKE '%cera%' OR produto LIKE '%Shampoo%' OR produto LIKE '%shampoo%' OR produto LIKE '%Balm%' OR produto LIKE '%balm%' OR produto LIKE '%Óleo%' OR produto LIKE '%oleo%' OR produto LIKE '%OLEO%' OR produto LIKE '%Cerveja%' OR produto LIKE '%POWER FIX%' OR produto LIKE '%VIP Brasil%' OR produto LIKE '%Xtrom%'`;
// Serviços base: apenas os serviços principais que NÃO são contados como extras
// (alinhado com o sistema externo: Corte, Barba, Combo, Camuflagem)
const SERVICOS_BASE_PATTERN = `produto LIKE '%Corte%' OR produto LIKE '%Barba%' OR produto LIKE '%Combo%' OR produto LIKE '%Camuflagem%' OR produto LIKE '%Lavação%'`;

export async function getDashboardKpisCompleto(filters: { dataInicio: string; dataFim: string; colaboradorNome?: string; orgId?: number; unitId?: number }) {
  const db = await getDb();
  if (!db) return { faturamento: 0, faturamentoLiquido: 0, atendimentos: 0, ticketMedio: 0, clientesUnicos: 0, clientesNovos: 0, extrasQtd: 0, extrasValor: 0, servicosTotais: 0, diasTrabalhados: 0, fatPorDia: 0 };

  const conditions = [
    ne(vendasApiRaw.produto, ''),

    gte(vendasApiRaw.vendaDataTs, toDateStart(filters.dataInicio)),
    lte(vendasApiRaw.vendaDataTs, toDateEnd(filters.dataFim)),
  ];
  if (filters.colaboradorNome) conditions.push(eq(vendasApiRaw.colaboradorNome, filters.colaboradorNome));
  if (filters.orgId) conditions.push(eq(vendasApiRaw.orgId, filters.orgId));

  const rows = await db.select({
    faturamento: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    faturamentoLiquido: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    // Atendimentos = vendas únicas (por vendaId)
    atendimentos: sql<number>`COUNT(DISTINCT ${vendasApiRaw.vendaId})`,
    clientesUnicos: sql<number>`COUNT(DISTINCT ${vendasApiRaw.clienteId})`,
    // Extras = serviços que não são base nem produtos físicos
    extrasQtd: sql<number>`SUM(CASE WHEN NOT (${sql.raw(SERVICOS_BASE_PATTERN)}) AND NOT (${sql.raw(PRODUTOS_FISICOS_PATTERN)}) AND ${vendasApiRaw.produto} != '' THEN 1 ELSE 0 END)`,
    extrasValor: sql<number>`COALESCE(SUM(CASE WHEN NOT (${sql.raw(SERVICOS_BASE_PATTERN)}) AND NOT (${sql.raw(PRODUTOS_FISICOS_PATTERN)}) AND ${vendasApiRaw.produto} != '' THEN ${vendasApiRaw.valorLiquido} ELSE 0 END), 0)`,
    // Serviços totais = todos os registros com produto (base + extras, exceto produtos físicos)
    servicosTotais: sql<number>`SUM(CASE WHEN NOT (${sql.raw(PRODUTOS_FISICOS_PATTERN)}) AND ${vendasApiRaw.produto} != '' THEN 1 ELSE 0 END)`,
    // Dias trabalhados = dias distintos com faturamento
    diasTrabalhados: sql<number>`COUNT(DISTINCT LEFT(${vendasApiRaw.vendaDataText}, 10))`,
  }).from(vendasApiRaw).where(and(...conditions));

  const r = rows[0] ?? {};
  const fat = Number(r.faturamento ?? 0);
  const atend = Number(r.atendimentos ?? 0);
  const dias = Number(r.diasTrabalhados ?? 0);

  // Clientes novos no período:
  // - Se a org tem dataCadastro importado (Excel) -> usar APENAS dataCadastro (preciso)
  // - Se a org não tem dataCadastro -> usar primeiraVenda como fallback
  // Não misturar os dois na mesma query para evitar contar clientes antigos que visitaram pela 1ª vez
  const orgIdFilter = filters.orgId ? eq(dimensaoClientes.orgId, filters.orgId) : undefined;
  
  // Verificar se a org tem dataCadastro importado
  const orgHasDataCadastro = filters.orgId
    ? (await db.select({ cnt: sql<number>`COUNT(${dimensaoClientes.dataCadastro})` })
        .from(dimensaoClientes)
        .where(and(eq(dimensaoClientes.orgId, filters.orgId), sql`${dimensaoClientes.dataCadastro} IS NOT NULL`))
        .then(r => Number(r[0]?.cnt ?? 0) > 0))
    : false; // Para 'todas as unidades', usar lógica mista
  
  let clientesNovos: number;
  if (filters.orgId && orgHasDataCadastro) {
    // Org com dataCadastro: usar apenas dataCadastro
    const novosRows = await db.select({ cnt: sql<number>`COUNT(DISTINCT ${dimensaoClientes.clienteId})` })
      .from(dimensaoClientes)
      .where(and(
        orgIdFilter,
        sql`${dimensaoClientes.dataCadastro} >= ${filters.dataInicio}`,
        sql`${dimensaoClientes.dataCadastro} <= ${filters.dataFim}`,
      ));
    clientesNovos = Number(novosRows[0]?.cnt ?? 0);
  } else {
    // Org sem dataCadastro ou todas as unidades: usar primeiraVenda
    const novosRows = await db.select({ cnt: sql<number>`COUNT(DISTINCT ${dimensaoClientes.clienteId})` })
      .from(dimensaoClientes)
      .where(and(
        orgIdFilter,
        gte(dimensaoClientes.primeiraVenda, toDateStart(filters.dataInicio)),
        lte(dimensaoClientes.primeiraVenda, toDateEnd(filters.dataFim)),
      ));
    clientesNovos = Number(novosRows[0]?.cnt ?? 0);
  }

  return {
    faturamento: fat,
    faturamentoLiquido: Number(r.faturamentoLiquido ?? 0),
    atendimentos: atend,
    ticketMedio: atend > 0 ? fat / atend : 0,
    clientesUnicos: Number(r.clientesUnicos ?? 0),
    clientesNovos,
    extrasQtd: Number(r.extrasQtd ?? 0),
    extrasValor: Number(r.extrasValor ?? 0),
    servicosTotais: Number(r.servicosTotais ?? 0),
    diasTrabalhados: dias,
    fatPorDia: dias > 0 ? fat / dias : 0,
  };
}

/** @deprecated Use getDashboardKpisCompleto */
export async function getDashboardKpis(filters: { dataInicio: string; dataFim: string; colaboradorNome?: string; orgId?: number; unitId?: number }) {
  return getDashboardKpisCompleto(filters);
}

export async function getFaturamentoDiario(filters: { dataInicio: string; dataFim: string; colaboradorNome?: string; orgId?: number; unitId?: number }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [
    ne(vendasApiRaw.produto, ''),

    gte(vendasApiRaw.vendaDataTs, toDateStart(filters.dataInicio)),
    lte(vendasApiRaw.vendaDataTs, toDateEnd(filters.dataFim)),
  ];
  if (filters.colaboradorNome) conditions.push(eq(vendasApiRaw.colaboradorNome, filters.colaboradorNome));
  if (filters.orgId) conditions.push(eq(vendasApiRaw.orgId, filters.orgId));
  // TiDB requer alias explícito no SELECT para poder referenciar no GROUP BY
  return db.select({
    dia: sql<string>`LEFT(${vendasApiRaw.vendaDataText}, 10) AS dia`,
    faturamento: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    faturamentoLiquido: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    atendimentos: sql<number>`COUNT(*)`,
    clientesUnicos: sql<number>`COUNT(DISTINCT ${vendasApiRaw.clienteId})`,
  })
    .from(vendasApiRaw)
    .where(and(...conditions))
    .groupBy(sql`dia`)
    .orderBy(sql`dia`);
}

export async function getFaturamentoPorColaborador(filters: { dataInicio: string; dataFim: string; orgId?: number; unitId?: number }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [
    ne(vendasApiRaw.produto, ''),

    gte(vendasApiRaw.vendaDataTs, toDateStart(filters.dataInicio)),
    lte(vendasApiRaw.vendaDataTs, toDateEnd(filters.dataFim)),
    ne(vendasApiRaw.colaboradorNome, ""),
  ];
  if (filters.orgId) conditions.push(eq(vendasApiRaw.orgId, filters.orgId));
  return db.select({
    colaboradorNome: vendasApiRaw.colaboradorNome,
    colaboradorId: vendasApiRaw.colaboradorId,
    faturamento: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    faturamentoLiquido: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    atendimentos: sql<number>`COUNT(*)`,
    clientesUnicos: sql<number>`COUNT(DISTINCT ${vendasApiRaw.clienteId})`,
    ticketMedio: sql<number>`CASE WHEN COUNT(*) > 0 THEN SUM(${vendasApiRaw.valorLiquido}) / COUNT(*) ELSE 0 END`,
  })
    .from(vendasApiRaw)
    .where(and(...conditions))
    .groupBy(vendasApiRaw.colaboradorNome, vendasApiRaw.colaboradorId)
    .orderBy(sql`SUM(${vendasApiRaw.valorLiquido}) DESC`);
}

/** Faturamento mensal agrupado (para dashboard mensal) */
export async function getFaturamentoMensal(meses: number = 12, orgId?: number) {
  const db = await getDb();
  if (!db) return [];
  const conds: any[] = [gte(vendasApiRaw.vendaDataTs, sql`DATE_SUB(NOW(), INTERVAL ${meses} MONTH)`), ne(vendasApiRaw.produto, '')];
  if (orgId) conds.push(eq(vendasApiRaw.orgId, orgId));
  // TiDB requer alias explícito no SELECT para poder referenciar no GROUP BY
  return db.select({
    mes: sql<string>`CONCAT(SUBSTRING(${vendasApiRaw.vendaDataText},7,4),'-',SUBSTRING(${vendasApiRaw.vendaDataText},4,2)) AS mes`,
    faturamento: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    faturamentoLiquido: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    atendimentos: sql<number>`COUNT(*)`,
    clientesUnicos: sql<number>`COUNT(DISTINCT ${vendasApiRaw.clienteId})`,
    ticketMedio: sql<number>`CASE WHEN COUNT(*) > 0 THEN SUM(${vendasApiRaw.valorLiquido}) / COUNT(*) ELSE 0 END`,
  })
    .from(vendasApiRaw)
    .where(and(...conds))
    .groupBy(sql`mes`)
    .orderBy(sql`mes`);
}

/** Faturamento por produto/serviço no período */
export async function getFaturamentoPorProduto(dataInicio: string, dataFim: string, orgId?: number) {
  const db = await getDb();
  if (!db) return [];
  const conds: any[] = [
    ne(vendasApiRaw.produto, ''),

    gte(vendasApiRaw.vendaDataTs, toDateStart(dataInicio)),
    lte(vendasApiRaw.vendaDataTs, toDateEnd(dataFim)),
  ];
  if (orgId) conds.push(eq(vendasApiRaw.orgId, orgId));
  return db.select({
    produto: vendasApiRaw.produto,
    qtdVendas: sql<number>`COUNT(*)`,
    faturamento: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    faturamentoLiquido: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    ticketMedio: sql<number>`CASE WHEN COUNT(*) > 0 THEN SUM(${vendasApiRaw.valorLiquido}) / COUNT(*) ELSE 0 END`,
  })
    .from(vendasApiRaw)
    .where(and(...conds))
    .groupBy(vendasApiRaw.produto)
    .orderBy(sql`SUM(${vendasApiRaw.valorLiquido}) DESC`);
}

/** Faturamento por forma de pagamento */
export async function getFaturamentoPorPagamento(dataInicio: string, dataFim: string, orgId?: number) {
  const db = await getDb();
  if (!db) return [];
  const conds: any[] = [
    ne(vendasApiRaw.produto, ''),

    gte(vendasApiRaw.vendaDataTs, toDateStart(dataInicio)),
    lte(vendasApiRaw.vendaDataTs, toDateEnd(dataFim)),
  ];
  if (orgId) conds.push(eq(vendasApiRaw.orgId, orgId));
  return db.select({
    formaPagamento: vendasApiRaw.formaPagamento,
    qtd: sql<number>`COUNT(*)`,
    faturamento: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
  })
    .from(vendasApiRaw)
    .where(and(...conds))
    .groupBy(vendasApiRaw.formaPagamento)
    .orderBy(sql`SUM(${vendasApiRaw.valorLiquido}) DESC`);
}

export async function createVenda(data: typeof vendas.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.insert(vendas).values(data);
}

// ─── COMISSÕES ────────────────────────────────────────────────────────────

export async function getRegrasComissao(colaboradorId?: number) {
  const db = await getDb();
  if (!db) return [];
  if (colaboradorId) return db.select().from(regrasComissao).where(and(eq(regrasComissao.colaboradorId, colaboradorId), eq(regrasComissao.ativo, true)));
  return db.select().from(regrasComissao).where(eq(regrasComissao.ativo, true)).orderBy(regrasComissao.colaboradorId);
}

export async function createRegraComissao(data: typeof regrasComissao.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.insert(regrasComissao).values(data);
}

export async function updateRegraComissao(id: number, data: Partial<typeof regrasComissao.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.update(regrasComissao).set({ ...data, updatedAt: new Date() }).where(eq(regrasComissao.id, id));
}

export async function getComissoes(filters: { periodo?: string; colaboradorId?: number; orgId?: number }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (filters.periodo) conditions.push(eq(comissoes.periodo, filters.periodo));
  if (filters.colaboradorId) conditions.push(eq(comissoes.colaboradorId, filters.colaboradorId));
  if (filters.orgId) conditions.push(eq(comissoes.orgId, filters.orgId));
  if (conditions.length > 0) return db.select({ comissao: comissoes, colaborador: colaboradores }).from(comissoes).leftJoin(colaboradores, eq(comissoes.colaboradorId, colaboradores.id)).where(and(...conditions)).orderBy(desc(comissoes.createdAt));
  return db.select({ comissao: comissoes, colaborador: colaboradores }).from(comissoes).leftJoin(colaboradores, eq(comissoes.colaboradorId, colaboradores.id)).orderBy(desc(comissoes.createdAt)).limit(100);
}

/** Calcula comissões automaticamente a partir das vendas raw */
export async function calcularComissoesDoMes(periodo: string, orgId?: number) {
  const db = await getDb();
  if (!db) return [];
  const [ano, mes] = periodo.split("-");
  const dataInicio = `${ano}-${mes}-01`;
  const dataFim = `${ano}-${mes}-31`;
  const conditions: any[] = [
    ne(vendasApiRaw.produto, ''),

    gte(vendasApiRaw.vendaDataTs, toDateStart(dataInicio)),
    lte(vendasApiRaw.vendaDataTs, toDateEnd(dataFim)),
    ne(vendasApiRaw.colaboradorNome, ""),
  ];
  if (orgId != null) conditions.push(eq(vendasApiRaw.orgId, orgId));
  return db.select({
    colaboradorNome: vendasApiRaw.colaboradorNome,
    colaboradorId: vendasApiRaw.colaboradorId,
    faturamentoBruto: sql<number>`COALESCE(SUM(${vendasApiRaw.valorBruto}), 0)`,
    faturamentoLiquido: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    atendimentos: sql<number>`COUNT(*)`,
    ticketMedio: sql<number>`CASE WHEN COUNT(*) > 0 THEN SUM(${vendasApiRaw.valorLiquido}) / COUNT(*) ELSE 0 END`,
  })
    .from(vendasApiRaw)
    .where(and(...conditions))
    .groupBy(vendasApiRaw.colaboradorNome, vendasApiRaw.colaboradorId)
    .orderBy(sql`SUM(${vendasApiRaw.valorLiquido}) DESC`);
}

export async function upsertComissao(data: typeof comissoes.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.insert(comissoes).values(data).onDuplicateKeyUpdate({
    set: { faturamentoBruto: data.faturamentoBruto, valorComissao: data.valorComissao, bonus: data.bonus, status: data.status, updatedAt: new Date() },
  });
}

// ─── FOLGAS ───────────────────────────────────────────────────────────────

export async function getFolgas(filters: { colaboradorId?: number; mes?: string }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (filters.colaboradorId) conditions.push(eq(folgas.colaboradorId, filters.colaboradorId));
  if (filters.mes) {
    const [ano, mes] = filters.mes.split("-");
    conditions.push(gte(folgas.data, `${ano}-${mes}-01` as any));
    conditions.push(lte(folgas.data, `${ano}-${mes}-31` as any));
  }
  if (conditions.length > 0) return db.select().from(folgas).where(and(...conditions)).orderBy(folgas.data);
  return db.select().from(folgas).orderBy(desc(folgas.data)).limit(200);
}

export async function createFolga(data: typeof folgas.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.insert(folgas).values(data);
}

export async function deleteFolga(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.delete(folgas).where(eq(folgas.id, id));
}

// ─── FERIADOS ─────────────────────────────────────────────────────────────

export async function getFeriados(orgId?: number) {
  const db = await getDb();
  if (!db) return [];
  if (orgId) return db.select().from(feriados).where(or(eq(feriados.orgId, orgId), isNull(feriados.orgId))).orderBy(feriados.data);
  return db.select().from(feriados).orderBy(feriados.data);
}

export async function createFeriado(data: typeof feriados.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.insert(feriados).values(data);
}

export async function deleteFeriado(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.delete(feriados).where(eq(feriados.id, id));
}

// ─── RELATÓRIOS ───────────────────────────────────────────────────────────

export async function getRelatoriosSemanais(filters: { orgId?: number; unitId?: number; limit?: number }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (filters.orgId) conditions.push(eq(relatoriosSemanais.orgId, filters.orgId));
  if (filters.unitId) conditions.push(eq(relatoriosSemanais.unitId, filters.unitId));
  const q = db.select().from(relatoriosSemanais);
  if (conditions.length > 0) return q.where(and(...conditions)).orderBy(desc(relatoriosSemanais.semanaInicio)).limit(filters.limit ?? 20);
  return q.orderBy(desc(relatoriosSemanais.semanaInicio)).limit(filters.limit ?? 20);
}

/** Gera dados de relatório semanal a partir das vendas raw */
export async function getRelatorioSemanalDados(semanaInicio: string, semanaFim: string, orgId?: number) {
  const db = await getDb();
  if (!db) return null;
  const [kpis, porColaborador, porProduto, porPagamento] = await Promise.all([
    getDashboardKpis({ dataInicio: semanaInicio, dataFim: semanaFim, orgId }),
    getFaturamentoPorColaborador({ dataInicio: semanaInicio, dataFim: semanaFim, orgId }),
    getFaturamentoPorProduto(semanaInicio, semanaFim, orgId),
    getFaturamentoPorPagamento(semanaInicio, semanaFim, orgId),
  ]);
  return { kpis, porColaborador, porProduto, porPagamento };
}

export async function createRelatorioSemanal(data: typeof relatoriosSemanais.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.insert(relatoriosSemanais).values(data);
}

export async function updateRelatorioSemanal(id: number, data: Partial<typeof relatoriosSemanais.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.update(relatoriosSemanais).set({ ...data, updatedAt: new Date() }).where(eq(relatoriosSemanais.id, id));
}

// ─── AUDIT LOG ────────────────────────────────────────────────────────────

export async function createAuditLog(data: typeof auditLog.$inferInsert) {
  const db = await getDb();
  if (!db) return;
  try { await db.insert(auditLog).values(data); }
  catch (e) { console.warn("[AuditLog] Failed to log:", e); }
}

export async function getAuditLog(filters: { orgId?: number; limit?: number }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (filters.orgId) conditions.push(eq(auditLog.orgId, filters.orgId));
  if (conditions.length > 0) return db.select().from(auditLog).where(and(...conditions)).orderBy(desc(auditLog.createdAt)).limit(filters.limit ?? 100);
  return db.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(filters.limit ?? 100);
}

// ─── RANKING DE REDE ──────────────────────────────────────────────────────
const _PRODUTOS_FISICOS_REDE = `produto LIKE '%Cera%' OR produto LIKE '%cera%' OR produto LIKE '%Shampoo%' OR produto LIKE '%shampoo%' OR produto LIKE '%Balm%' OR produto LIKE '%balm%' OR produto LIKE '%Óleo%' OR produto LIKE '%oleo%' OR produto LIKE '%OLEO%' OR produto LIKE '%Cerveja%' OR produto LIKE '%POWER FIX%' OR produto LIKE '%VIP Brasil%' OR produto LIKE '%Xtrom%'`;
const _SERVICOS_BASE_REDE = `produto LIKE '%Corte%' OR produto LIKE '%Barba%' OR produto LIKE '%Combo%' OR produto LIKE '%Camuflagem%' OR produto LIKE '%Lavação%'`;

export async function getRankingRede(filters: { dataInicio: string; dataFim: string }) {
  const db = await getDb();
  if (!db) return [];

  const inicio = toDateStart(filters.dataInicio);
  const fim = toDateEnd(filters.dataFim);

  // KPIs agregados por orgId
  const rows = await db.select({
    orgId: vendasApiRaw.orgId,
    faturamento: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    atendimentos: sql<number>`COUNT(DISTINCT ${vendasApiRaw.vendaId})`,
    clientesUnicos: sql<number>`COUNT(DISTINCT ${vendasApiRaw.clienteId})`,
    extrasQtd: sql<number>`SUM(CASE WHEN NOT (${sql.raw(_SERVICOS_BASE_REDE)}) AND NOT (${sql.raw(_PRODUTOS_FISICOS_REDE)}) AND ${vendasApiRaw.produto} != '' THEN 1 ELSE 0 END)`,
    extrasValor: sql<number>`COALESCE(SUM(CASE WHEN NOT (${sql.raw(_SERVICOS_BASE_REDE)}) AND NOT (${sql.raw(_PRODUTOS_FISICOS_REDE)}) AND ${vendasApiRaw.produto} != '' THEN ${vendasApiRaw.valorLiquido} ELSE 0 END), 0)`,
    servicosTotais: sql<number>`SUM(CASE WHEN NOT (${sql.raw(_PRODUTOS_FISICOS_REDE)}) AND ${vendasApiRaw.produto} != '' THEN 1 ELSE 0 END)`,
    diasTrabalhados: sql<number>`COUNT(DISTINCT LEFT(${vendasApiRaw.vendaDataText}, 10))`,
  })
    .from(vendasApiRaw)
    .where(and(
      ne(vendasApiRaw.produto, ''),

      gte(vendasApiRaw.vendaDataTs, inicio),
      lte(vendasApiRaw.vendaDataTs, fim),
    ))
    .groupBy(vendasApiRaw.orgId);

  // Buscar nomes das orgs
  const orgRows = await db.select({ id: orgs.id, nome: orgs.nome }).from(orgs);
  const orgMap = new Map(orgRows.map(o => [o.id, o.nome]));

  // Clientes novos por org:
  // Para orgs COM dataCadastro importado: usar dataCadastro (preciso)
  // Para orgs SEM dataCadastro: usar primeiraVenda
  // Usar UNION para combinar os dois grupos sem misturar
  const db2 = await getDb();
  const novosRawResult = await db2!.execute(sql.raw(`
    SELECT orgId, COUNT(DISTINCT clienteId) AS cnt
    FROM dimensao_clientes
    WHERE dataCadastro >= '${filters.dataInicio}' AND dataCadastro <= '${filters.dataFim}'
    GROUP BY orgId
    UNION ALL
    SELECT orgId, COUNT(DISTINCT clienteId) AS cnt
    FROM dimensao_clientes
    WHERE dataCadastro IS NULL
      AND primeiraVenda >= '${filters.dataInicio} 00:00:00' AND primeiraVenda <= '${filters.dataFim} 23:59:59'
      AND orgId NOT IN (SELECT DISTINCT orgId FROM dimensao_clientes WHERE dataCadastro IS NOT NULL AND orgId IS NOT NULL)
    GROUP BY orgId
  `)) as any;
  const novosRawRows = Array.isArray(novosRawResult) ? (Array.isArray(novosRawResult[0]) ? novosRawResult[0] : novosRawResult) : [];
  const novosMap = new Map((novosRawRows as any[]).map((r: any) => [r.orgId, Number(r.cnt ?? 0)]));

  return rows.map(r => {
    const fat = Number(r.faturamento ?? 0);
    const atend = Number(r.atendimentos ?? 0);
    const dias = Number(r.diasTrabalhados ?? 0);
    return {
      orgId: r.orgId,
      orgNome: orgMap.get(r.orgId ?? 0) ?? `Unidade ${r.orgId}`,
      faturamento: fat,
      atendimentos: atend,
      ticketMedio: atend > 0 ? fat / atend : 0,
      clientesUnicos: Number(r.clientesUnicos ?? 0),
      clientesNovos: novosMap.get(r.orgId ?? 0) ?? 0,
      extrasQtd: Number(r.extrasQtd ?? 0),
      extrasValor: Number(r.extrasValor ?? 0),
      servicosTotais: Number(r.servicosTotais ?? 0),
      diasTrabalhados: dias,
      fatPorDia: dias > 0 ? fat / dias : 0,
    };
  });
}

// ─── METAS DE FATURAMENTO ─────────────────────────────────────────────────

export async function getMetas(orgId?: number, periodo?: string) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (orgId) conditions.push(eq(metas.orgId, orgId));
  if (periodo) conditions.push(eq(metas.periodo, periodo));
  const rows = conditions.length > 0
    ? await db.select().from(metas).where(and(...conditions)).orderBy(desc(metas.periodo))
    : await db.select().from(metas).orderBy(desc(metas.periodo));
  return rows;
}

export async function upsertMeta(data: { orgId: number; periodo: string; metaFaturamento: number; alertaAbaixoPercent?: number }) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  // Verificar se já existe meta para este orgId e período
  const existing = await db.select().from(metas)
    .where(and(eq(metas.orgId, data.orgId), eq(metas.periodo, data.periodo)))
    .limit(1);
  if (existing.length > 0) {
    await db.update(metas).set({
      metaFaturamento: String(data.metaFaturamento),
      alertaAbaixoPercent: data.alertaAbaixoPercent ?? 80,
      notificacaoEnviada: false,
      updatedAt: new Date(),
    }).where(eq(metas.id, existing[0].id));
    return { id: existing[0].id };
  } else {
    const result = await db.insert(metas).values({
      orgId: data.orgId,
      periodo: data.periodo,
      metaFaturamento: String(data.metaFaturamento),
      alertaAbaixoPercent: data.alertaAbaixoPercent ?? 80,
      notificacaoEnviada: false,
    });
    return { id: (result as any).insertId };
  }
}

export async function deleteMeta(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.delete(metas).where(eq(metas.id, id));
  return { success: true };
}

export async function verificarMetasENotificar() {
  const db = await getDb();
  if (!db) return { notificacoes: 0 };

  // Pegar o período actual (mês actual)
  const hoje = new Date();
  const periodoAtual = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;

  // Buscar todas as metas do mês actual que ainda não foram notificadas
  const metasAtivas = await db.select().from(metas)
    .where(and(eq(metas.periodo, periodoAtual), eq(metas.notificacaoEnviada, false)));

  if (metasAtivas.length === 0) return { notificacoes: 0 };

  // Buscar orgs para os nomes
  const orgsRows = await db.select().from(orgs);
  const orgMap = new Map(orgsRows.map(o => [o.id, o.nome]));

  // Para cada meta, calcular o faturamento actual do mês
  const inicioMes = `${periodoAtual}-01`;
  const ultimoDia = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate();
  const fimMes = `${periodoAtual}-${String(ultimoDia).padStart(2, "0")}`;

  let notificacoes = 0;

  for (const meta of metasAtivas) {
    const rows = await db.select({
      faturamento: sql<number>`COALESCE(SUM(${vendasApiRaw.valorLiquido}), 0)`,
    })
      .from(vendasApiRaw)
      .where(and(
        eq(vendasApiRaw.orgId, meta.orgId),
        ne(vendasApiRaw.produto, ''),

        gte(vendasApiRaw.vendaDataTs, toDateStart(inicioMes)),
        lte(vendasApiRaw.vendaDataTs, toDateEnd(fimMes)),
      ));

    const fatAtual = Number(rows[0]?.faturamento ?? 0);
    const metaVal = Number(meta.metaFaturamento);
    const percentAtingido = metaVal > 0 ? (fatAtual / metaVal) * 100 : 0;
    const limiteAlerta = meta.alertaAbaixoPercent ?? 80;
    const orgNome = orgMap.get(meta.orgId) ?? `Unidade ${meta.orgId}`;

    // Notificar se atingiu a meta (>= 100%) ou se está abaixo do limite de alerta
    const diasNoMes = ultimoDia;
    const diasPassados = hoje.getDate();
    const progressoEsperado = (diasPassados / diasNoMes) * 100;

    let deveNotificar = false;
    let titulo = "";
    let conteudo = "";

    if (percentAtingido >= 100) {
      deveNotificar = true;
      titulo = `🎯 Meta atingida: ${orgNome}`;
      conteudo = `A unidade **${orgNome}** atingiu a meta de faturamento de ${periodoAtual}!\n\nMeta: R$ ${metaVal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}\nFaturamento actual: R$ ${fatAtual.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}\nPercentual: ${percentAtingido.toFixed(1)}%`;
    } else if (percentAtingido < limiteAlerta && progressoEsperado > limiteAlerta) {
      deveNotificar = true;
      titulo = `⚠️ Alerta de meta: ${orgNome}`;
      conteudo = `A unidade **${orgNome}** está abaixo da meta em ${periodoAtual}.\n\nMeta: R$ ${metaVal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}\nFaturamento actual: R$ ${fatAtual.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}\nPercentual atingido: ${percentAtingido.toFixed(1)}%\nLimite de alerta: ${limiteAlerta}%`;
    }

    if (deveNotificar) {
      await notifyOwner({ title: titulo, content: conteudo });
      await db.update(metas).set({ notificacaoEnviada: true, updatedAt: new Date() }).where(eq(metas.id, meta.id));
      notificacoes++;
    }
  }

  return { notificacoes };
}

// ─── FATURAMENTO MENSAL 6 MESES (para gráfico comparativo no Dashboard) ──────

/**
 * Retorna faturamento, atendimentos e ticket médio dos últimos 6 meses completos
 * mais o mês actual, agrupados por mês.
 * Quando orgId é fornecido, filtra apenas os dados daquela unidade.
 */
export async function getFaturamentoMensal6Meses(orgId?: number) {
  const db = await getDb();
  if (!db) return [];

  // Use raw SQL to avoid Drizzle ORM issues with only_full_group_by mode on TiDB
  // Column names in TiDB are camelCase as created (vendaDataTs, valorLiquido, clienteId, orgId)
  const orgFilter = orgId != null ? `AND orgId = ${Number(orgId)}` : '';
  const rawSql = sql.raw(`
    SELECT
      DATE_FORMAT(vendaDataTs, '%Y-%m') AS mes,
      DATE_FORMAT(vendaDataTs, '%b/%y') AS mesLabel,
      ROUND(SUM(valorLiquido), 2) AS faturamento,
      COUNT(DISTINCT id) AS atendimentos,
      ROUND(
        CASE WHEN COUNT(DISTINCT id) = 0 THEN 0
             ELSE SUM(valorLiquido) / COUNT(DISTINCT id)
        END, 2
      ) AS ticketMedio,
      COUNT(DISTINCT clienteId) AS clientes
    FROM vendas_api_raw
    WHERE vendaDataTs >= DATE_SUB(DATE_FORMAT(NOW(), '%Y-%m-01'), INTERVAL 5 MONTH)
    ${orgFilter}
    GROUP BY mes, mesLabel
    ORDER BY mes ASC
  `);

  const result = await db.execute(rawSql) as any;
  const rows: any[] = Array.isArray(result) ? (Array.isArray(result[0]) ? result[0] : result) : [];

  return rows.map((r: any) => ({
    mes: String(r.mes ?? ''),
    mesLabel: String(r.mesLabel ?? ''),
    faturamento: Number(r.faturamento ?? 0),
    atendimentos: Number(r.atendimentos ?? 0),
    ticketMedio: Number(r.ticketMedio ?? 0),
    clientes: Number(r.clientes ?? 0),
  }));
}

// ─── RAIO X CLIENTES ─────────────────────────────────────────────────────────

/**
 * Calcula todos os indicadores do Raio X — Clientes para uma janela de período.
 * Usa SQL nativo para compatibilidade total com TiDB (camelCase, GROUP BY alias).
 *
 * Definições:
 *  - Activo (60d): cliente com visita nos últimos 60 dias (relativo à REF = fim do período)
 *  - Perdido: cliente com última visita > 90 dias antes da REF (e que veio ao menos 2x nos 12m)
 *  - Em risco: última visita entre 46 e 90 dias antes da REF
 *  - Novo: 1ª visita histórica dentro do período
 *  - One-Shot: cliente com apenas 1 visita no histórico de 12m
 *  - Resgatado: cliente que estava perdido e voltou no período
 */
export async function getRaioXClientes(opts: {
  orgId?: number;
  dataInicio: Date;
  dataFim: Date;
}) {
  const db = await getDb();
  if (!db) return null;

  const { orgId, dataInicio, dataFim } = opts;
  const orgFilter = orgId != null ? `AND orgId = ${Number(orgId)}` : '';
  const inicio = dataInicio.toISOString().slice(0, 10);
  const fim = dataFim.toISOString().slice(0, 10);

  // ── 1. Sinais da base ──────────────────────────────────────────────────────
  // Última visita de cada cliente (histórico completo)
  const sinaisResult = await db.execute(sql.raw(`
    SELECT
      COUNT(DISTINCT CASE WHEN DATEDIFF('${fim}', ultimaVisita) <= 60 THEN clienteId END) AS ativos60d,
      COUNT(DISTINCT CASE WHEN DATEDIFF('${fim}', ultimaVisita) > 90 AND totalVisitas12m >= 2 THEN clienteId END) AS perdidos,
      COUNT(DISTINCT CASE WHEN DATEDIFF('${fim}', ultimaVisita) BETWEEN 46 AND 90 THEN clienteId END) AS emRisco,
      COUNT(DISTINCT CASE WHEN totalVisitas12m = 1 AND DATEDIFF('${fim}', ultimaVisita) <= 60 THEN clienteId END) AS oneShotUrgente,
      COUNT(DISTINCT clienteId) AS totalBase,
      -- novos calculados separadamente via dataCadastro
      0 AS novos
    FROM (
      SELECT
        clienteId,
        MAX(DATE(vendaDataTs)) AS ultimaVisita,
        MIN(DATE(vendaDataTs)) AS primeiraVisita,
        COUNT(DISTINCT DATE(vendaDataTs)) AS totalVisitas12m
      FROM vendas_api_raw
      WHERE clienteId IS NOT NULL
        AND vendaDataTs >= DATE_SUB('${fim}', INTERVAL 12 MONTH)
        ${orgFilter}
      GROUP BY clienteId
    ) base
  `)) as any;

  // ── 1b. Novos clientes no período:
  // Se a org tem dataCadastro importado: usar apenas dataCadastro
  // Se não tem: usar primeiraVenda
  const novosResult = await db.execute(sql.raw(`
    SELECT COUNT(DISTINCT clienteId) AS novos FROM (
      -- Orgs COM dataCadastro: usar dataCadastro
      SELECT clienteId FROM dimensao_clientes
      WHERE dataCadastro >= '${inicio}' AND dataCadastro <= '${fim}'
      ${orgId != null ? `AND orgId = ${Number(orgId)}` : ''}
      UNION
      -- Orgs SEM dataCadastro: usar primeiraVenda
      SELECT clienteId FROM dimensao_clientes
      WHERE dataCadastro IS NULL
        AND primeiraVenda >= '${inicio}' AND primeiraVenda <= '${fim} 23:59:59'
        AND orgId NOT IN (SELECT DISTINCT orgId FROM dimensao_clientes WHERE dataCadastro IS NOT NULL AND orgId IS NOT NULL)
        ${orgId != null ? `AND orgId = ${Number(orgId)}` : ''}
    ) combined
  `)) as any;

  // ── 2. Resgatados no período (estavam perdidos, voltaram) ──────────────────────────────────
  const resgatadosResult = await db.execute(sql.raw(`
    SELECT COUNT(DISTINCT v.clienteId) AS resgatados
    FROM vendas_api_raw v
    WHERE v.clienteId IS NOT NULL
      AND DATE(v.vendaDataTs) BETWEEN '${inicio}' AND '${fim}'
      ${orgFilter}
      AND v.clienteId IN (
        SELECT clienteId FROM (
          SELECT clienteId, MAX(DATE(vendaDataTs)) AS ultimaAntes
          FROM vendas_api_raw
          WHERE clienteId IS NOT NULL
            AND DATE(vendaDataTs) < '${inicio}'
            ${orgFilter}
          GROUP BY clienteId
          HAVING DATEDIFF('${inicio}', ultimaAntes) > 90
        ) perdidosAntes
      )
  `)) as any;

  // ── 3. Actividade do período ───────────────────────────────────────
  const atividadeResult = await db.execute(sql.raw(`
    SELECT
      COUNT(DISTINCT clienteId) AS clientesUnicos,
      COUNT(DISTINCT CASE WHEN DATEDIFF('${fim}', ultimaVisita) <= 60 THEN clienteId END) AS ativosNaJanela
    FROM (
      SELECT
        clienteId,
        MAX(DATE(vendaDataTs)) AS ultimaVisita
      FROM vendas_api_raw
      WHERE clienteId IS NOT NULL
        AND DATE(vendaDataTs) BETWEEN '${inicio}' AND '${fim}'
        ${orgFilter}
      GROUP BY clienteId
    ) periodo
  `)) as any;

  // ── 4. Saúde da base (12 meses) ────────────────────────────────────────────
  const saudeResult = await db.execute(sql.raw(`
    SELECT
      COUNT(DISTINCT CASE WHEN DATEDIFF('${fim}', ultimaVisita) BETWEEN 46 AND 90 THEN clienteId END) AS emRisco12m,
      COUNT(DISTINCT CASE WHEN DATEDIFF('${fim}', ultimaVisita) > 90 AND totalVisitas12m >= 2 THEN clienteId END) AS perdidos12m,
      COUNT(DISTINCT CASE WHEN totalVisitas12m = 1 AND DATEDIFF('${fim}', ultimaVisita) BETWEEN 46 AND 90 THEN clienteId END) AS oneShotRisco,
      COUNT(DISTINCT CASE WHEN totalVisitas12m = 1 AND DATEDIFF('${fim}', ultimaVisita) > 90 THEN clienteId END) AS oneShotPerdido
    FROM (
      SELECT
        clienteId,
        MAX(DATE(vendaDataTs)) AS ultimaVisita,
        COUNT(DISTINCT DATE(vendaDataTs)) AS totalVisitas12m
      FROM vendas_api_raw
      WHERE clienteId IS NOT NULL
        AND vendaDataTs >= DATE_SUB('${fim}', INTERVAL 12 MONTH)
        ${orgFilter}
      GROUP BY clienteId
    ) base12m
  `)) as any;

  // ── 5. Distribuição por Perfil (Fiel/Ocasional/One-shot/Recorrente/Regular) ─
  const perfilResult = await db.execute(sql.raw(`
    SELECT perfil, COUNT(*) AS total
    FROM (
      SELECT clienteId,
        CASE
          WHEN totalVisitas >= 10 THEN 'Fiel'
          WHEN totalVisitas >= 5  THEN 'Recorrente'
          WHEN totalVisitas >= 3  THEN 'Regular'
          WHEN totalVisitas = 2   THEN 'Ocasional'
          ELSE 'One-shot'
        END AS perfil
      FROM (
        SELECT clienteId, COUNT(DISTINCT DATE(vendaDataTs)) AS totalVisitas
        FROM vendas_api_raw
        WHERE clienteId IS NOT NULL
          AND vendaDataTs >= DATE_SUB('${fim}', INTERVAL 12 MONTH)
          ${orgFilter}
        GROUP BY clienteId
      ) visitas
    ) perfis
    GROUP BY perfil
    ORDER BY total DESC
  `)) as any;

  // ── 6. Distribuição por Cadência (dias sem vir) ────────────────────────────
  const cadenciaResult = await db.execute(sql.raw(`
    SELECT cadencia, COUNT(*) AS total
    FROM (
      SELECT clienteId,
        CASE
          WHEN diasSemVir <= 30  THEN 'Mto frequente'
          WHEN diasSemVir <= 45  THEN 'Regular'
          WHEN diasSemVir <= 60  THEN 'Espaçando'
          WHEN diasSemVir <= 90  THEN 'Em risco'
          ELSE 'Perdido'
        END AS cadencia
      FROM (
        SELECT clienteId, DATEDIFF('${fim}', MAX(DATE(vendaDataTs))) AS diasSemVir
        FROM vendas_api_raw
        WHERE clienteId IS NOT NULL
          AND vendaDataTs >= DATE_SUB('${fim}', INTERVAL 12 MONTH)
          ${orgFilter}
        GROUP BY clienteId
      ) dias
    ) cad
    GROUP BY cadencia
    ORDER BY total DESC
  `)) as any;

  // ── 7. Status 12m (Saudável/Em risco/Perdido) ─────────────────────────────
  const status12mResult = await db.execute(sql.raw(`
    SELECT status, COUNT(*) AS total
    FROM (
      SELECT clienteId,
        CASE
          WHEN diasSemVir <= 45  THEN 'Saudável'
          WHEN diasSemVir <= 90  THEN 'Em risco'
          ELSE 'Perdido'
        END AS status
      FROM (
        SELECT clienteId, DATEDIFF('${fim}', MAX(DATE(vendaDataTs))) AS diasSemVir
        FROM vendas_api_raw
        WHERE clienteId IS NOT NULL
          AND vendaDataTs >= DATE_SUB('${fim}', INTERVAL 12 MONTH)
          ${orgFilter}
        GROUP BY clienteId
      ) dias
    ) st
    GROUP BY status
    ORDER BY total DESC
  `)) as any;

  // ── 8. One-Shot (clientes com apenas 1 visita) ────────────────────────────
  const oneShotResult = await db.execute(sql.raw(`
    SELECT
      COUNT(DISTINCT clienteId) AS total,
      COUNT(DISTINCT CASE WHEN diasSemVir <= 45 THEN clienteId END) AS aguardando,
      COUNT(DISTINCT CASE WHEN diasSemVir BETWEEN 46 AND 90 THEN clienteId END) AS emRisco,
      COUNT(DISTINCT CASE WHEN diasSemVir > 90 THEN clienteId END) AS perdido
    FROM (
      SELECT clienteId, DATEDIFF('${fim}', MAX(DATE(vendaDataTs))) AS diasSemVir
      FROM vendas_api_raw
      WHERE clienteId IS NOT NULL
        AND vendaDataTs >= DATE_SUB('${fim}', INTERVAL 12 MONTH)
        ${orgFilter}
      GROUP BY clienteId
      HAVING COUNT(DISTINCT DATE(vendaDataTs)) = 1
    ) oneshots
  `)) as any;

  // ── 9. Novos clientes por mês (últimos 6 meses) via dataCadastro (ou primeiraVenda como fallback) ─────
  const novosMensalResult = await db.execute(sql.raw(`
    SELECT mes, COUNT(DISTINCT clienteId) AS novos
    FROM (
      SELECT
        clienteId,
        DATE_FORMAT(
          CASE
            WHEN dataCadastro IS NOT NULL THEN dataCadastro
            ELSE primeiraVenda
          END,
          '%Y-%m'
        ) AS mes
      FROM dimensao_clientes
      WHERE (
        CASE
          WHEN dataCadastro IS NOT NULL THEN dataCadastro
          ELSE primeiraVenda
        END
      ) >= DATE_SUB('${fim}', INTERVAL 5 MONTH)
      AND (
        CASE
          WHEN dataCadastro IS NOT NULL THEN dataCadastro
          ELSE primeiraVenda
        END
      ) <= '${fim}'
      ${orgId != null ? `AND orgId = ${Number(orgId)}` : ''}
    ) primeiras
    WHERE mes IS NOT NULL
    GROUP BY mes
    ORDER BY mes ASC
  `)) as any;

  // ── 10. Clientes novos no período — recorrentes e one-shot (via dataCadastro ou primeiraVenda) ──────
  const novosDetalheResult = await db.execute(sql.raw(`
    SELECT
      COUNT(DISTINCT n.clienteId) AS totalNovos,
      COUNT(DISTINCT CASE WHEN v2.clienteId IS NOT NULL THEN n.clienteId END) AS recorrentes,
      COUNT(DISTINCT CASE WHEN v2.clienteId IS NULL THEN n.clienteId END) AS oneShotNovos
    FROM (
      SELECT clienteId
      FROM dimensao_clientes
      WHERE (
        CASE
          WHEN dataCadastro IS NOT NULL
            THEN dataCadastro >= '${inicio}' AND dataCadastro <= '${fim}'
          ELSE primeiraVenda >= '${inicio}' AND primeiraVenda <= '${fim} 23:59:59'
        END
      )
      ${orgId != null ? `AND orgId = ${Number(orgId)}` : ''}
    ) n
    LEFT JOIN (
      SELECT DISTINCT clienteId
      FROM vendas_api_raw
      WHERE clienteId IS NOT NULL
        AND DATE(vendaDataTs) > '${fim}'
        ${orgFilter}
    ) v2 ON n.clienteId = v2.clienteId
  `)) as any;
  // ── Normalizar resultados ──────────────────────────────────────────────────
  const toRows = (r: any) => Array.isArray(r) ? (Array.isArray(r[0]) ? r[0] : r) : [];
  const toRow = (r: any) => { const rows = toRows(r); return rows[0] ?? {}; };

  const sinais = toRow(sinaisResult);
  const novosData = toRow(novosResult);
  const resgatados = toRow(resgatadosResult);
  const atividade = toRow(atividadeResult);
  const saude = toRow(saudeResult);
  const perfis = toRows(perfilResult);
  const cadencias = toRows(cadenciaResult);
  const status12m = toRows(status12mResult);
  const oneShotData = toRow(oneShotResult);
  const novosMensal = toRows(novosMensalResult);
  const novosDetalhe = toRow(novosDetalheResult);

  const totalBase = Number(sinais.totalBase ?? 0);

  return {
    periodo: { inicio, fim },
    sinais: {
      ativos60d: Number(sinais.ativos60d ?? 0),
      perdidos: Number(sinais.perdidos ?? 0),
      emRisco: Number(sinais.emRisco ?? 0),
      novos: Number(novosData.novos ?? 0),
      oneShotUrgente: Number(sinais.oneShotUrgente ?? 0),
      resgatados: Number(resgatados.resgatados ?? 0),
      totalBase,
    },
    atividade: {
      clientesUnicos: Number(atividade.clientesUnicos ?? 0),
      novosNoPeriodo: Number(novosData.novos ?? 0),
      ativosNaJanela: Number(atividade.ativosNaJanela ?? 0),
      resgatados: Number(resgatados.resgatados ?? 0),
    },
    saude: {
      emRisco12m: Number(saude.emRisco12m ?? 0),
      perdidos12m: Number(saude.perdidos12m ?? 0),
      oneShotRisco: Number(saude.oneShotRisco ?? 0),
      oneShotPerdido: Number(saude.oneShotPerdido ?? 0),
    },
    distribuicoes: {
      porPerfil: (perfis as any[]).map(r => ({
        label: String(r.perfil),
        total: Number(r.total),
        pct: totalBase > 0 ? Math.round((Number(r.total) / totalBase) * 100) : 0,
      })),
      porCadencia: (cadencias as any[]).map(r => ({
        label: String(r.cadencia),
        total: Number(r.total),
        pct: totalBase > 0 ? Math.round((Number(r.total) / totalBase) * 100) : 0,
      })),
      status12m: (status12m as any[]).map(r => ({
        label: String(r.status),
        total: Number(r.total),
        pct: totalBase > 0 ? Math.round((Number(r.total) / totalBase) * 100) : 0,
      })),
      oneShot: {
        total: Number(oneShotData.total ?? 0),
        aguardando: Number(oneShotData.aguardando ?? 0),
        emRisco: Number(oneShotData.emRisco ?? 0),
        perdido: Number(oneShotData.perdido ?? 0),
      },
    },
    novosNoPeriodo: {
      total: Number(novosDetalhe.totalNovos ?? 0),
      recorrentes: Number(novosDetalhe.recorrentes ?? 0),
      oneShotNovos: Number(novosDetalhe.oneShotNovos ?? 0),
      saudeAquisicao: totalBase > 0
        ? Math.round((Number(novosDetalhe.totalNovos ?? 0) / totalBase) * 100)
        : 0,
    },
    novosMensal: (novosMensal as any[]).map(r => ({
      mes: String(r.mes),
      novos: Number(r.novos),
    })),
  };
}
