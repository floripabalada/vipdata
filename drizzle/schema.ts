import {
  boolean,
  decimal,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
  date,
  json,
  float,
  uniqueIndex,
} from "drizzle-orm/mysql-core";

// ─── USERS (Manus OAuth) ───────────────────────────────────────────────────
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  passwordHash: varchar("passwordHash", { length: 255 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// ─── USER ORGS (permissões por unidade) ───────────────────────────────────
export const userOrgs = mysqlTable("user_orgs", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  orgId: int("orgId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type UserOrg = typeof userOrgs.$inferSelect;

// ─── ORGS ─────────────────────────────────────────────────────────────────
export const orgs = mysqlTable("orgs", {
  id: int("id").autoincrement().primaryKey(),
  nome: varchar("nome", { length: 255 }).notNull(),
  status: mysqlEnum("status", ["active", "inactive"]).default("active").notNull(),
  tenantKey: varchar("tenantKey", { length: 100 }),
  apiUnidadeId: varchar("apiUnidadeId", { length: 50 }),
  apiHash: varchar("apiHash", { length: 200 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Org = typeof orgs.$inferSelect;

// ─── UNITS ────────────────────────────────────────────────────────────────
export const units = mysqlTable("units", {
  id: int("id").autoincrement().primaryKey(),
  nome: varchar("nome", { length: 255 }).notNull(),
  orgId: int("orgId").notNull(),
  status: mysqlEnum("status", ["active", "inactive"]).default("active").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Unit = typeof units.$inferSelect;

// ─── USER PROFILES ────────────────────────────────────────────────────────
export const userProfiles = mysqlTable("user_profiles", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique(),
  displayName: varchar("displayName", { length: 255 }).notNull(),
  roleBase: mysqlEnum("roleBase", [
    "master",
    "org_admin",
    "unit_manager",
    "team_lead",
    "colaborador",
  ])
    .default("colaborador")
    .notNull(),
  orgId: int("orgId"),
  unitId: int("unitId"),
  colaboradorId: int("colaboradorId"),
  loginAlias: varchar("loginAlias", { length: 100 }),
  isActive: boolean("isActive").default(true).notNull(),
  preferredLanguage: varchar("preferredLanguage", { length: 10 }).default("pt-BR"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type UserProfile = typeof userProfiles.$inferSelect;

// ─── COLABORADORES ────────────────────────────────────────────────────────
export const colaboradores = mysqlTable("colaboradores", {
  id: int("id").autoincrement().primaryKey(),
  nome: varchar("nome", { length: 255 }).notNull(),
  tipo: mysqlEnum("tipo", ["barbeiro", "recepcao", "gerente"]).default("barbeiro").notNull(),
  unitId: int("unitId"),
  orgId: int("orgId"),
  ativo: boolean("ativo").default(true).notNull(),
  email: varchar("email", { length: 320 }),
  telefone: varchar("telefone", { length: 20 }),
  dataAdmissao: date("dataAdmissao"),
  fotoUrl: text("fotoUrl"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Colaborador = typeof colaboradores.$inferSelect;

// ─── SERVIÇOS ─────────────────────────────────────────────────────────────
export const servicos = mysqlTable("servicos", {
  id: int("id").autoincrement().primaryKey(),
  nome: varchar("nome", { length: 255 }).notNull(),
  categoria: varchar("categoria", { length: 100 }),
  preco: decimal("preco", { precision: 10, scale: 2 }).notNull(),
  duracaoMinutos: int("duracaoMinutos").default(30),
  ativo: boolean("ativo").default(true).notNull(),
  orgId: int("orgId"),
  unitId: int("unitId"),
  descricao: text("descricao"),
  isExtra: boolean("isExtra").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Servico = typeof servicos.$inferSelect;

// ─── CLIENTES ─────────────────────────────────────────────────────────────
export const clientes = mysqlTable("clientes", {
  id: int("id").autoincrement().primaryKey(),
  nome: varchar("nome", { length: 255 }).notNull(),
  telefone: varchar("telefone", { length: 20 }),
  email: varchar("email", { length: 320 }),
  orgId: int("orgId"),
  unitId: int("unitId"),
  primeiraVisita: date("primeiraVisita"),
  ultimaVisita: date("ultimaVisita"),
  totalVisitas: int("totalVisitas").default(0),
  totalGasto: decimal("totalGasto", { precision: 12, scale: 2 }).default("0"),
  status: mysqlEnum("status", ["ativo", "em_risco", "perdido", "novo"]).default("novo").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Cliente = typeof clientes.$inferSelect;

// ─── VENDAS ───────────────────────────────────────────────────────────────
export const vendas = mysqlTable("vendas", {
  id: int("id").autoincrement().primaryKey(),
  clienteId: int("clienteId"),
  colaboradorId: int("colaboradorId"),
  servicoId: int("servicoId"),
  orgId: int("orgId"),
  unitId: int("unitId"),
  valor: decimal("valor", { precision: 10, scale: 2 }).notNull(),
  dataVenda: date("dataVenda").notNull(),
  isExtra: boolean("isExtra").default(false).notNull(),
  observacao: text("observacao"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Venda = typeof vendas.$inferSelect;

// ─── REGRAS DE COMISSÃO ───────────────────────────────────────────────────
export const regrasComissao = mysqlTable("regras_comissao", {
  id: int("id").autoincrement().primaryKey(),
  colaboradorId: int("colaboradorId").notNull(),
  orgId: int("orgId"),
  unitId: int("unitId"),
  tipoCalculo: mysqlEnum("tipoCalculo", ["percentual", "fixo", "escalonado"]).default("percentual").notNull(),
  percentual: decimal("percentual", { precision: 5, scale: 2 }),
  valorFixo: decimal("valorFixo", { precision: 10, scale: 2 }),
  metaMinima: decimal("metaMinima", { precision: 10, scale: 2 }),
  ativo: boolean("ativo").default(true).notNull(),
  descricao: text("descricao"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type RegraComissao = typeof regrasComissao.$inferSelect;

// ─── COMISSÕES CALCULADAS ─────────────────────────────────────────────────
export const comissoes = mysqlTable("comissoes", {
  id: int("id").autoincrement().primaryKey(),
  colaboradorId: int("colaboradorId").notNull(),
  orgId: int("orgId"),
  unitId: int("unitId"),
  periodo: varchar("periodo", { length: 7 }).notNull(), // YYYY-MM
  faturamentoBruto: decimal("faturamentoBruto", { precision: 12, scale: 2 }).default("0"),
  valorComissao: decimal("valorComissao", { precision: 12, scale: 2 }).default("0"),
  bonus: decimal("bonus", { precision: 12, scale: 2 }).default("0"),
  status: mysqlEnum("status", ["pendente", "aprovado", "pago"]).default("pendente").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Comissao = typeof comissoes.$inferSelect;

// ─── FOLGAS ───────────────────────────────────────────────────────────────
export const folgas = mysqlTable("folgas", {
  id: int("id").autoincrement().primaryKey(),
  colaboradorId: int("colaboradorId").notNull(),
  data: date("data").notNull(),
  tipo: mysqlEnum("tipo", ["folga_fixa", "folga_avulsa", "ferias", "falta"]).default("folga_avulsa").notNull(),
  observacao: text("observacao"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Folga = typeof folgas.$inferSelect;

// ─── FERIADOS ─────────────────────────────────────────────────────────────
export const feriados = mysqlTable("feriados", {
  id: int("id").autoincrement().primaryKey(),
  nome: varchar("nome", { length: 255 }).notNull(),
  data: date("data").notNull(),
  tipo: mysqlEnum("tipo", ["nacional", "estadual", "municipal", "customizado"]).default("nacional").notNull(),
  orgId: int("orgId"),
  unitId: int("unitId"),
  recorrente: boolean("recorrente").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Feriado = typeof feriados.$inferSelect;

// ─── RELATÓRIOS SEMANAIS ──────────────────────────────────────────────────
export const relatoriosSemanais = mysqlTable("relatorios_semanais", {
  id: int("id").autoincrement().primaryKey(),
  orgId: int("orgId"),
  unitId: int("unitId"),
  semanaInicio: date("semanaInicio").notNull(),
  semanaFim: date("semanaFim").notNull(),
  faturamentoTotal: decimal("faturamentoTotal", { precision: 12, scale: 2 }).default("0"),
  atendimentosTotal: int("atendimentosTotal").default(0),
  clientesNovos: int("clientesNovos").default(0),
  ticketMedio: decimal("ticketMedio", { precision: 10, scale: 2 }).default("0"),
  comentarios: text("comentarios"),
  dadosJson: json("dadosJson"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type RelatorioSemanal = typeof relatoriosSemanais.$inferSelect;

// ─── AUDIT LOG ────────────────────────────────────────────────────────────
export const auditLog = mysqlTable("audit_log", {
  id: int("id").autoincrement().primaryKey(),
  actorUserId: int("actorUserId"),
  action: varchar("action", { length: 100 }).notNull(),
  entity: varchar("entity", { length: 100 }).notNull(),
  entityId: varchar("entityId", { length: 100 }),
  orgId: int("orgId"),
  unitId: int("unitId"),
  diff: json("diff"),
  meta: json("meta"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type AuditLog = typeof auditLog.$inferSelect;

// ─── INTEGRAÇÃO: VENDAS RAW (staging + definitiva) ────────────────────────
// Tabela definitiva: recebe dados processados da API externa
export const vendasApiRaw = mysqlTable("vendas_api_raw", {
  id: int("id").autoincrement().primaryKey(),
  sourceRunId: varchar("sourceRunId", { length: 64 }),
  vendaId: varchar("vendaId", { length: 100 }).notNull(),
  vendaDataText: varchar("vendaDataText", { length: 50 }),
  vendaDataTs: timestamp("vendaDataTs"),
  produto: varchar("produto", { length: 255 }),
  valorBruto: decimal("valorBruto", { precision: 12, scale: 2 }),
  valorLiquido: decimal("valorLiquido", { precision: 12, scale: 2 }),
  formaPagamento: varchar("formaPagamento", { length: 100 }),
  convenio: varchar("convenio", { length: 100 }),
  colaboradorId: varchar("colaboradorId", { length: 100 }),
  colaborador: varchar("colaborador", { length: 255 }),
  colaboradorNome: varchar("colaboradorNome", { length: 255 }),
  caixaId: varchar("caixaId", { length: 100 }),
  caixaNome: varchar("caixaNome", { length: 255 }),
  clienteId: varchar("clienteId", { length: 100 }),
  clienteNome: varchar("clienteNome", { length: 255 }),
  telefone: varchar("telefone", { length: 30 }),
  orgId: int("orgId"),
  unitId: int("unitId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type VendaApiRaw = typeof vendasApiRaw.$inferSelect;

// Tabela de staging temporária (limpa a cada sync)
export const vendasApiRawTmp = mysqlTable("vendas_api_raw_tmp", {
  id: int("id").autoincrement().primaryKey(),
  sourceRunId: varchar("sourceRunId", { length: 64 }),
  vendaId: varchar("vendaId", { length: 100 }).notNull(),
  vendaDataText: varchar("vendaDataText", { length: 50 }),
  vendaDataTs: timestamp("vendaDataTs"),
  produto: varchar("produto", { length: 255 }),
  valorBruto: decimal("valorBruto", { precision: 12, scale: 2 }),
  valorLiquido: decimal("valorLiquido", { precision: 12, scale: 2 }),
  formaPagamento: varchar("formaPagamento", { length: 100 }),
  convenio: varchar("convenio", { length: 100 }),
  colaboradorId: varchar("colaboradorId", { length: 100 }),
  colaborador: varchar("colaborador", { length: 255 }),
  colaboradorNome: varchar("colaboradorNome", { length: 255 }),
  caixaId: varchar("caixaId", { length: 100 }),
  caixaNome: varchar("caixaNome", { length: 255 }),
  clienteId: varchar("clienteId", { length: 100 }),
  clienteNome: varchar("clienteNome", { length: 255 }),
  telefone: varchar("telefone", { length: 30 }),
  orgId: int("orgId"),
  unitId: int("unitId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type VendaApiRawTmp = typeof vendasApiRawTmp.$inferSelect;

// ─── INTEGRAÇÃO: DIMENSÕES ────────────────────────────────────────────────
// Dimensão de clientes (extraída das vendas raw)
export const dimensaoClientes = mysqlTable("dimensao_clientes", {
  id: int("id").autoincrement().primaryKey(),
  clienteId: varchar("clienteId", { length: 100 }).notNull(),
  clienteNome: varchar("clienteNome", { length: 255 }),
  telefone: varchar("telefone", { length: 30 }),
  orgId: int("orgId"),
  unitId: int("unitId"),
  primeiraVenda: timestamp("primeiraVenda"),
  ultimaVenda: timestamp("ultimaVenda"),
  dataCadastro: date("dataCadastro"),
  totalVisitas: int("totalVisitas").default(0),
  totalGasto: decimal("totalGasto", { precision: 12, scale: 2 }).default("0"),
  ativo: boolean("ativo").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (t) => ({
  clienteOrgUnique: uniqueIndex("uq_cliente_org").on(t.clienteId, t.orgId),
}));

export type DimensaoCliente = typeof dimensaoClientes.$inferSelect;

// Dimensão de colaboradores (extraída das vendas raw)
export const dimensaoColaboradores = mysqlTable("dimensao_colaboradores", {
  id: int("id").autoincrement().primaryKey(),
  colaboradorId: varchar("colaboradorId", { length: 100 }).notNull().unique(),
  colaboradorNome: varchar("colaboradorNome", { length: 255 }),
  tipoColaborador: mysqlEnum("tipoColaborador", ["barbeiro", "recepcao", "nenhum"]).default("nenhum").notNull(),
  orgId: int("orgId"),
  unitId: int("unitId"),
  ativo: boolean("ativo").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type DimensaoColaborador = typeof dimensaoColaboradores.$inferSelect;

// Dimensão de produtos/serviços (extraída das vendas raw)
export const dimensaoProdutos = mysqlTable("dimensao_produtos", {
  id: int("id").autoincrement().primaryKey(),
  produto: varchar("produto", { length: 255 }).notNull().unique(),
  orgId: int("orgId"),
  unitId: int("unitId"),
  totalVendas: int("totalVendas").default(0),
  totalFaturamento: decimal("totalFaturamento", { precision: 12, scale: 2 }).default("0"),
  ativo: boolean("ativo").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type DimensaoProduto = typeof dimensaoProdutos.$inferSelect;

// ─── INTEGRAÇÃO: LOG DE SINCRONIZAÇÕES ───────────────────────────────────
export const syncLog = mysqlTable("sync_log", {
  id: int("id").autoincrement().primaryKey(),
  mode: mysqlEnum("mode", ["audit", "execute"]).notNull(),
  status: mysqlEnum("status", ["success", "error", "partial"]).default("success").notNull(),
  periodoInicio: date("periodoInicio").notNull(),
  periodoFim: date("periodoFim").notNull(),
  fetchedCount: int("fetchedCount").default(0),
  insertedCount: int("insertedCount").default(0),
  deletedCount: int("deletedCount").default(0),
  netChange: int("netChange").default(0),
  errorMessage: text("errorMessage"),
  sourceRunId: varchar("sourceRunId", { length: 64 }),
  durationMs: int("durationMs"),
  userId: int("userId"),
  orgId: int("orgId"),
  unitId: int("unitId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type SyncLog = typeof syncLog.$inferSelect;
export type InsertSyncLog = typeof syncLog.$inferInsert;

// ─── METAS DE FATURAMENTO ─────────────────────────────────────────────────
export const metas = mysqlTable("metas", {
  id: int("id").autoincrement().primaryKey(),
  orgId: int("orgId").notNull(),
  periodo: varchar("periodo", { length: 7 }).notNull(), // formato "yyyy-MM"
  metaFaturamento: decimal("metaFaturamento", { precision: 12, scale: 2 }).notNull(),
  alertaAbaixoPercent: int("alertaAbaixoPercent").default(80),
  notificacaoEnviada: boolean("notificacaoEnviada").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type Meta = typeof metas.$inferSelect;
export type InsertMeta = typeof metas.$inferInsert;
