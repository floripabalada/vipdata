import { and, desc, eq, gte, lte, sql, count, sum, isNull, isNotNull, like, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users, userProfiles, orgs, units, colaboradores, servicos, clientes, vendas, regrasComissao, comissoes, folgas, feriados, relatoriosSemanais, auditLog } from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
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
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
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
  return db.select({ profile: userProfiles, user: users }).from(userProfiles).leftJoin(users, eq(userProfiles.userId, users.id)).orderBy(desc(userProfiles.createdAt));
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
  await db.update(orgs).set(data).where(eq(orgs.id, id));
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
  await db.update(units).set(data).where(eq(units.id, id));
}

// ─── COLABORADORES ────────────────────────────────────────────────────────

export async function getColaboradores(filters?: { unitId?: number; orgId?: number; ativo?: boolean }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (filters?.unitId) conditions.push(eq(colaboradores.unitId, filters.unitId));
  if (filters?.orgId) conditions.push(eq(colaboradores.orgId, filters.orgId));
  if (filters?.ativo !== undefined) conditions.push(eq(colaboradores.ativo, filters.ativo));
  if (conditions.length > 0) return db.select().from(colaboradores).where(and(...conditions)).orderBy(colaboradores.nome);
  return db.select().from(colaboradores).orderBy(colaboradores.nome);
}

export async function getColaboradorById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(colaboradores).where(eq(colaboradores.id, id)).limit(1);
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

// ─── SERVIÇOS ─────────────────────────────────────────────────────────────

export async function getServicos(filters?: { orgId?: number; unitId?: number; ativo?: boolean }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (filters?.orgId) conditions.push(eq(servicos.orgId, filters.orgId));
  if (filters?.unitId) conditions.push(eq(servicos.unitId, filters.unitId));
  if (filters?.ativo !== undefined) conditions.push(eq(servicos.ativo, filters.ativo));
  if (conditions.length > 0) return db.select().from(servicos).where(and(...conditions)).orderBy(servicos.nome);
  return db.select().from(servicos).orderBy(servicos.nome);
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
  await db.update(servicos).set({ ativo: false, updatedAt: new Date() }).where(eq(servicos.id, id));
}

// ─── CLIENTES ─────────────────────────────────────────────────────────────

export async function getClientes(filters?: { orgId?: number; unitId?: number; status?: string; search?: string }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (filters?.orgId) conditions.push(eq(clientes.orgId, filters.orgId));
  if (filters?.unitId) conditions.push(eq(clientes.unitId, filters.unitId));
  if (filters?.status) conditions.push(eq(clientes.status, filters.status as any));
  if (filters?.search) conditions.push(or(like(clientes.nome, `%${filters.search}%`), like(clientes.telefone ?? "", `%${filters.search}%`)));
  if (conditions.length > 0) return db.select().from(clientes).where(and(...conditions)).orderBy(desc(clientes.updatedAt)).limit(200);
  return db.select().from(clientes).orderBy(desc(clientes.updatedAt)).limit(200);
}

export async function getClienteStats(orgId?: number, unitId?: number) {
  const db = await getDb();
  if (!db) return { total: 0, ativos: 0, emRisco: 0, perdidos: 0, novos: 0 };
  const conditions = [];
  if (orgId) conditions.push(eq(clientes.orgId, orgId));
  if (unitId) conditions.push(eq(clientes.unitId, unitId));
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const rows = await db.select({ status: clientes.status, cnt: count() }).from(clientes).where(where).groupBy(clientes.status);
  const stats = { total: 0, ativos: 0, emRisco: 0, perdidos: 0, novos: 0 };
  for (const r of rows) {
    stats.total += Number(r.cnt);
    if (r.status === "ativo") stats.ativos = Number(r.cnt);
    if (r.status === "em_risco") stats.emRisco = Number(r.cnt);
    if (r.status === "perdido") stats.perdidos = Number(r.cnt);
    if (r.status === "novo") stats.novos = Number(r.cnt);
  }
  return stats;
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

// ─── VENDAS ───────────────────────────────────────────────────────────────

export async function getVendas(filters: { dataInicio: string; dataFim: string; colaboradorId?: number; orgId?: number; unitId?: number }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [
    gte(vendas.dataVenda, filters.dataInicio as any),
    lte(vendas.dataVenda, filters.dataFim as any),
  ];
  if (filters.colaboradorId) conditions.push(eq(vendas.colaboradorId, filters.colaboradorId));
  if (filters.orgId) conditions.push(eq(vendas.orgId, filters.orgId));
  if (filters.unitId) conditions.push(eq(vendas.unitId, filters.unitId));
  return db.select().from(vendas).where(and(...conditions)).orderBy(desc(vendas.dataVenda));
}

export async function getDashboardKpis(filters: { dataInicio: string; dataFim: string; colaboradorId?: number; orgId?: number; unitId?: number }) {
  const db = await getDb();
  if (!db) return { faturamento: 0, atendimentos: 0, ticketMedio: 0, clientesUnicos: 0, clientesNovos: 0 };
  const conditions = [
    gte(vendas.dataVenda, filters.dataInicio as any),
    lte(vendas.dataVenda, filters.dataFim as any),
  ];
  if (filters.colaboradorId) conditions.push(eq(vendas.colaboradorId, filters.colaboradorId));
  if (filters.orgId) conditions.push(eq(vendas.orgId, filters.orgId));
  if (filters.unitId) conditions.push(eq(vendas.unitId, filters.unitId));
  const rows = await db
    .select({
      faturamento: sql<number>`COALESCE(SUM(${vendas.valor}), 0)`,
      atendimentos: sql<number>`COUNT(${vendas.id})`,
      clientesUnicos: sql<number>`COUNT(DISTINCT ${vendas.clienteId})`,
    })
    .from(vendas)
    .where(and(...conditions));
  const r = rows[0] ?? { faturamento: 0, atendimentos: 0, clientesUnicos: 0 };
  const fat = Number(r.faturamento);
  const atend = Number(r.atendimentos);
  return {
    faturamento: fat,
    atendimentos: atend,
    ticketMedio: atend > 0 ? fat / atend : 0,
    clientesUnicos: Number(r.clientesUnicos),
    clientesNovos: 0,
  };
}

export async function getFaturamentoDiario(filters: { dataInicio: string; dataFim: string; colaboradorId?: number; orgId?: number; unitId?: number }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [
    gte(vendas.dataVenda, filters.dataInicio as any),
    lte(vendas.dataVenda, filters.dataFim as any),
  ];
  if (filters.colaboradorId) conditions.push(eq(vendas.colaboradorId, filters.colaboradorId));
  if (filters.orgId) conditions.push(eq(vendas.orgId, filters.orgId));
  if (filters.unitId) conditions.push(eq(vendas.unitId, filters.unitId));
  return db
    .select({
      dia: vendas.dataVenda,
      faturamento: sql<number>`COALESCE(SUM(${vendas.valor}), 0)`,
      atendimentos: sql<number>`COUNT(${vendas.id})`,
    })
    .from(vendas)
    .where(and(...conditions))
    .groupBy(vendas.dataVenda)
    .orderBy(vendas.dataVenda);
}

export async function getFaturamentoPorColaborador(filters: { dataInicio: string; dataFim: string; orgId?: number; unitId?: number }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [
    gte(vendas.dataVenda, filters.dataInicio as any),
    lte(vendas.dataVenda, filters.dataFim as any),
  ];
  if (filters.orgId) conditions.push(eq(vendas.orgId, filters.orgId));
  if (filters.unitId) conditions.push(eq(vendas.unitId, filters.unitId));
  return db
    .select({
      colaboradorId: vendas.colaboradorId,
      nome: colaboradores.nome,
      faturamento: sql<number>`COALESCE(SUM(${vendas.valor}), 0)`,
      atendimentos: sql<number>`COUNT(${vendas.id})`,
      ticketMedio: sql<number>`CASE WHEN COUNT(${vendas.id}) > 0 THEN SUM(${vendas.valor}) / COUNT(${vendas.id}) ELSE 0 END`,
    })
    .from(vendas)
    .leftJoin(colaboradores, eq(vendas.colaboradorId, colaboradores.id))
    .where(and(...conditions))
    .groupBy(vendas.colaboradorId, colaboradores.nome)
    .orderBy(sql`SUM(${vendas.valor}) DESC`);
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
  try {
    await db.insert(auditLog).values(data);
  } catch (e) {
    console.warn("[AuditLog] Failed to log:", e);
  }
}

export async function getAuditLog(filters: { orgId?: number; limit?: number }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (filters.orgId) conditions.push(eq(auditLog.orgId, filters.orgId));
  if (conditions.length > 0) return db.select().from(auditLog).where(and(...conditions)).orderBy(desc(auditLog.createdAt)).limit(filters.limit ?? 100);
  return db.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(filters.limit ?? 100);
}
