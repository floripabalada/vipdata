import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { z } from "zod";
import {
  getAllUsers, getAllUserProfiles, getUserProfile, upsertUserProfile,
  getAllOrgs, createOrg, updateOrg,
  getAllUnits, createUnit, updateUnit,
  getColaboradores, getColaboradorById, createColaborador, updateColaborador,
  getRankingColaboradores, getDiasTrabalhados, getColaboradorDesempenho,
  getServicos, getServicosComStats, createServico, updateServico, deleteServico,
  getClientes, getClienteStats, getClientesNovosPorMes, getRetencaoMensal, createCliente, updateCliente,
  getVendas, getDashboardKpis, getDashboardKpisCompleto, getRankingColaboradoresCompleto, getRankingRede, getFaturamentoDiario, getFaturamentoPorColaborador,
  getFaturamentoMensal, getFaturamentoPorProduto, getFaturamentoPorPagamento, createVenda, getFaturamentoMensal6Meses,
  getRegrasComissao, createRegraComissao, updateRegraComissao,
  getComissoes, upsertComissao, calcularComissoesDoMes,
  getFolgas, createFolga, deleteFolga,
  getFeriados, createFeriado, deleteFeriado,
  getRelatoriosSemanais, getRelatorioSemanalDados, createRelatorioSemanal, updateRelatorioSemanal,
  createAuditLog, getAuditLog,
  getMetas, upsertMeta, deleteMeta, verificarMetasENotificar,
  getRaioXClientes,
} from "./db";
import { TRPCError } from "@trpc/server";
import { auditVendas, syncVendas, updateDimensoes, getSyncStats, getSyncHistory } from "./sync";
import { getAutoSyncState, runAutoSync, syncOneUnitById, runFullHistorySync, syncOneUnitByIdFull } from "./autoSync";
import {
  criarGestor, listarGestores, actualizarUnidadesGestor,
  toggleGestorActivo, redefinirSenhaGestor, loginComEmailSenha, getOrgIdsPermitidos,
} from "./gestores";
import { sdk } from "./_core/sdk";
import { ONE_YEAR_MS } from "@shared/const";

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  // ─── USERS & PROFILES ───────────────────────────────────────────────────
  users: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return getAllUsers();
    }),
    profiles: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return getAllUserProfiles();
    }),
    myProfile: protectedProcedure.query(async ({ ctx }) => getUserProfile(ctx.user.id)),
    upsertProfile: protectedProcedure
      .input(z.object({
        displayName: z.string().min(1),
        roleBase: z.enum(["master", "org_admin", "unit_manager", "team_lead", "colaborador"]).optional(),
        orgId: z.number().optional(),
        unitId: z.number().optional(),
        colaboradorId: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        await upsertUserProfile({ userId: ctx.user.id, displayName: input.displayName, roleBase: input.roleBase ?? "colaborador", orgId: input.orgId, unitId: input.unitId, colaboradorId: input.colaboradorId });
        return { success: true };
      }),
  }),

  // ─── ORGS ───────────────────────────────────────────────────────────────
  orgs: router({
    list: protectedProcedure.query(() => getAllOrgs()),
    create: protectedProcedure
      .input(z.object({
        nome: z.string().min(1),
        tenantKey: z.string().optional(),
        apiUnidadeId: z.string().optional(),
        apiHash: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        await createOrg({ nome: input.nome, tenantKey: input.tenantKey, apiUnidadeId: input.apiUnidadeId, apiHash: input.apiHash });
        return { success: true };
      }),
    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        nome: z.string().optional(),
        status: z.enum(["active", "inactive"]).optional(),
        apiUnidadeId: z.string().optional(),
        apiHash: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        const { id, ...data } = input;
        await updateOrg(id, data);
        return { success: true };
      }),
  }),

  // ─── UNITS ──────────────────────────────────────────────────────────────
  units: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(({ input }) => getAllUnits(input?.orgId)),
    create: protectedProcedure
      .input(z.object({ nome: z.string().min(1), orgId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        await createUnit(input);
        return { success: true };
      }),
    update: protectedProcedure
      .input(z.object({ id: z.number(), nome: z.string().optional(), status: z.enum(["active", "inactive"]).optional() }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        const { id, ...data } = input;
        await updateUnit(id, data);
        return { success: true };
      }),
  }),

  // ─── COLABORADORES ──────────────────────────────────────────────────────
  colaboradores: router({
    list: protectedProcedure
      .input(z.object({ unitId: z.number().optional(), orgId: z.number().optional(), ativo: z.boolean().optional() }).optional())
      .query(({ input }) => getColaboradores(input ?? {})),
    byId: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(({ input }) => getColaboradorById(input.id)),
    ranking: protectedProcedure
      .input(z.object({ dataInicio: z.string(), dataFim: z.string() }))
      .query(({ input }) => getRankingColaboradores(input.dataInicio, input.dataFim)),
    diasTrabalhados: protectedProcedure
      .input(z.object({ dataInicio: z.string(), dataFim: z.string(), orgId: z.number().optional() }))
      .query(({ input }) => getDiasTrabalhados(input.dataInicio, input.dataFim, input.orgId)),
    desempenho: protectedProcedure
      .input(z.object({ colaboradorNome: z.string(), dataInicio: z.string(), dataFim: z.string() }))
      .query(({ input }) => getColaboradorDesempenho(input.colaboradorNome, input.dataInicio, input.dataFim)),
    create: protectedProcedure
      .input(z.object({ nome: z.string().min(1), tipo: z.enum(["barbeiro", "recepcao", "gerente"]).default("barbeiro"), unitId: z.number().optional(), orgId: z.number().optional(), email: z.string().email().optional(), telefone: z.string().optional(), dataAdmissao: z.string().optional() }))
      .mutation(async ({ input }) => { await createColaborador(input as any); return { success: true }; }),
    update: protectedProcedure
      .input(z.object({ id: z.number(), nome: z.string().optional(), tipo: z.enum(["barbeiro", "recepcao", "gerente"]).optional(), ativo: z.boolean().optional(), email: z.string().email().optional(), telefone: z.string().optional() }))
      .mutation(async ({ input }) => { const { id, ...data } = input; await updateColaborador(id, data as any); return { success: true }; }),
  }),

  // ─── SERVIÇOS ───────────────────────────────────────────────────────────
  servicos: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), unitId: z.number().optional(), ativo: z.boolean().optional() }).optional())
      .query(({ input }) => getServicos(input ?? {})),
    comStats: protectedProcedure
      .input(z.object({ dataInicio: z.string(), dataFim: z.string(), orgId: z.number().optional() }))
      .query(({ input }) => getServicosComStats(input.dataInicio, input.dataFim, input.orgId)),
    create: protectedProcedure
      .input(z.object({ nome: z.string().min(1), categoria: z.string().optional(), preco: z.string(), duracaoMinutos: z.number().optional(), descricao: z.string().optional(), isExtra: z.boolean().optional(), orgId: z.number().optional(), unitId: z.number().optional() }))
      .mutation(async ({ input }) => { await createServico(input as any); return { success: true }; }),
    update: protectedProcedure
      .input(z.object({ id: z.number(), nome: z.string().optional(), categoria: z.string().optional(), preco: z.string().optional(), duracaoMinutos: z.number().optional(), ativo: z.boolean().optional(), descricao: z.string().optional() }))
      .mutation(async ({ input }) => { const { id, ...data } = input; await updateServico(id, data as any); return { success: true }; }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => { await deleteServico(input.id); return { success: true }; }),
  }),

  // ─── CLIENTES ───────────────────────────────────────────────────────────
  clientes: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), unitId: z.number().optional(), status: z.string().optional(), search: z.string().optional() }).optional())
      .query(({ input }) => getClientes(input ?? {})),
    stats: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), unitId: z.number().optional() }).optional())
      .query(({ input }) => getClienteStats(input?.orgId, input?.unitId)),
    novosPorMes: protectedProcedure
      .input(z.object({ meses: z.number().optional(), orgId: z.number().optional() }).optional())
      .query(({ input }) => getClientesNovosPorMes(input?.meses ?? 6, input?.orgId)),
    retencaoMensal: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(({ input }) => getRetencaoMensal(input?.orgId)),
    create: protectedProcedure
      .input(z.object({ nome: z.string().min(1), telefone: z.string().optional(), email: z.string().email().optional(), orgId: z.number().optional(), unitId: z.number().optional() }))
      .mutation(async ({ input }) => { await createCliente(input as any); return { success: true }; }),
    update: protectedProcedure
      .input(z.object({ id: z.number(), nome: z.string().optional(), telefone: z.string().optional(), status: z.enum(["ativo", "em_risco", "perdido", "novo"]).optional() }))
      .mutation(async ({ input }) => { const { id, ...data } = input; await updateCliente(id, data as any); return { success: true }; }),
    raioX: protectedProcedure
      .input(z.object({
        orgId: z.number().optional(),
        dataInicio: z.string(),
        dataFim: z.string(),
      }))
      .query(async ({ input }) => {
        return getRaioXClientes({
          orgId: input.orgId,
          dataInicio: new Date(input.dataInicio),
          dataFim: new Date(input.dataFim),
        });
      }),
  }),

  // ─── DASHBOARD ──────────────────────────────────────────────────────────
  dashboard: router({
    kpis: protectedProcedure
      .input(z.object({ dataInicio: z.string(), dataFim: z.string(), colaboradorNome: z.string().optional(), orgId: z.number().optional(), unitId: z.number().optional() }))
      .query(({ input }) => getDashboardKpisCompleto(input)),
    diario: protectedProcedure
      .input(z.object({ dataInicio: z.string(), dataFim: z.string(), colaboradorNome: z.string().optional(), orgId: z.number().optional(), unitId: z.number().optional() }))
      .query(({ input }) => getFaturamentoDiario(input)),
    porColaborador: protectedProcedure
      .input(z.object({ dataInicio: z.string(), dataFim: z.string(), orgId: z.number().optional(), unitId: z.number().optional() }))
      .query(({ input }) => getFaturamentoPorColaborador(input)),
    rankingCompleto: protectedProcedure
      .input(z.object({ dataInicio: z.string(), dataFim: z.string(), orgId: z.number().optional() }))
      .query(({ input }) => getRankingColaboradoresCompleto(input)),
    rankingRede: protectedProcedure
      .input(z.object({ dataInicio: z.string(), dataFim: z.string() }))
      .query(({ input }) => getRankingRede(input)),
    mensal: protectedProcedure
      .input(z.object({ meses: z.number().optional(), orgId: z.number().optional() }).optional())
      .query(({ input }) => getFaturamentoMensal(input?.meses ?? 12, input?.orgId)),
    porProduto: protectedProcedure
      .input(z.object({ dataInicio: z.string(), dataFim: z.string(), orgId: z.number().optional() }))
      .query(({ input }) => getFaturamentoPorProduto(input.dataInicio, input.dataFim, input.orgId)),
    porPagamento: protectedProcedure
      .input(z.object({ dataInicio: z.string(), dataFim: z.string(), orgId: z.number().optional() }))
      .query(({ input }) => getFaturamentoPorPagamento(input.dataInicio, input.dataFim, input.orgId)),
    mensal6Meses: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(({ input }) => getFaturamentoMensal6Meses(input?.orgId)),
  }),

  // ─── VENDAS ─────────────────────────────────────────────────────────────
  vendas: router({
    list: protectedProcedure
      .input(z.object({ dataInicio: z.string(), dataFim: z.string(), colaboradorNome: z.string().optional(), orgId: z.number().optional(), unitId: z.number().optional() }))
      .query(({ input }) => getVendas(input)),
    create: protectedProcedure
      .input(z.object({ clienteId: z.number().optional(), servicoId: z.number().optional(), orgId: z.number().optional(), unitId: z.number().optional(), valor: z.string(), dataVenda: z.string(), isExtra: z.boolean().optional(), observacao: z.string().optional() }))
      .mutation(async ({ input }) => { await createVenda(input as any); return { success: true }; }),
  }),

  // ─── COMISSÕES ──────────────────────────────────────────────────────────
  comissoes: router({
    regras: protectedProcedure
      .input(z.object({ colaboradorId: z.number().optional(), orgId: z.number().optional() }).optional())
      .query(({ input }) => getRegrasComissao(input?.colaboradorId)),
    criarRegra: protectedProcedure
      .input(z.object({ colaboradorId: z.number(), tipoCalculo: z.enum(["percentual", "fixo", "escalonado"]), percentual: z.string().optional(), valorFixo: z.string().optional(), metaMinima: z.string().optional(), descricao: z.string().optional(), orgId: z.number().optional(), unitId: z.number().optional() }))
      .mutation(async ({ input }) => { await createRegraComissao(input as any); return { success: true }; }),
    atualizarRegra: protectedProcedure
      .input(z.object({ id: z.number(), percentual: z.string().optional(), valorFixo: z.string().optional(), ativo: z.boolean().optional(), descricao: z.string().optional() }))
      .mutation(async ({ input }) => { const { id, ...data } = input; await updateRegraComissao(id, data as any); return { success: true }; }),
    list: protectedProcedure
      .input(z.object({ periodo: z.string().optional(), colaboradorId: z.number().optional(), orgId: z.number().optional() }).optional())
      .query(({ input }) => getComissoes(input ?? {})),
    calcularDoMes: protectedProcedure
      .input(z.object({ periodo: z.string(), orgId: z.number().optional() }))
      .query(({ input }) => calcularComissoesDoMes(input.periodo, input.orgId)),
    salvar: protectedProcedure
      .input(z.object({ colaboradorId: z.number(), periodo: z.string(), faturamentoBruto: z.string(), valorComissao: z.string(), bonus: z.string().optional(), orgId: z.number().optional(), unitId: z.number().optional() }))
      .mutation(async ({ input }) => { await upsertComissao(input as any); return { success: true }; }),
  }),

  // ─── FOLGAS ─────────────────────────────────────────────────────────────
  folgas: router({
    list: protectedProcedure
      .input(z.object({ colaboradorId: z.number().optional(), mes: z.string().optional() }).optional())
      .query(({ input }) => getFolgas(input ?? {})),
    create: protectedProcedure
      .input(z.object({ colaboradorId: z.number(), data: z.string(), tipo: z.enum(["folga_fixa", "folga_avulsa", "ferias", "falta"]), observacao: z.string().optional() }))
      .mutation(async ({ input }) => { await createFolga(input as any); return { success: true }; }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => { await deleteFolga(input.id); return { success: true }; }),
  }),

  // ─── FERIADOS ───────────────────────────────────────────────────────────
  feriados: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional() }).optional())
      .query(({ input }) => getFeriados(input?.orgId)),
    create: protectedProcedure
      .input(z.object({ nome: z.string().min(1), data: z.string(), tipo: z.enum(["nacional", "estadual", "municipal", "customizado"]), orgId: z.number().optional(), unitId: z.number().optional(), recorrente: z.boolean().optional() }))
      .mutation(async ({ input }) => { await createFeriado(input as any); return { success: true }; }),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => { await deleteFeriado(input.id); return { success: true }; }),
  }),

  // ─── RELATÓRIOS ─────────────────────────────────────────────────────────
  relatorios: router({
    semanais: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), unitId: z.number().optional(), limit: z.number().optional() }).optional())
      .query(({ input }) => getRelatoriosSemanais(input ?? {})),
    dadosSemana: protectedProcedure
      .input(z.object({ semanaInicio: z.string(), semanaFim: z.string(), orgId: z.number().optional() }))
      .query(({ input }) => getRelatorioSemanalDados(input.semanaInicio, input.semanaFim, input.orgId)),
    criarSemanal: protectedProcedure
      .input(z.object({ semanaInicio: z.string(), semanaFim: z.string(), faturamentoTotal: z.string().optional(), atendimentosTotal: z.number().optional(), clientesNovos: z.number().optional(), ticketMedio: z.string().optional(), comentarios: z.string().optional(), orgId: z.number().optional(), unitId: z.number().optional() }))
      .mutation(async ({ input }) => { await createRelatorioSemanal(input as any); return { success: true }; }),
    atualizarSemanal: protectedProcedure
      .input(z.object({ id: z.number(), comentarios: z.string().optional(), faturamentoTotal: z.string().optional(), atendimentosTotal: z.number().optional() }))
      .mutation(async ({ input }) => { const { id, ...data } = input; await updateRelatorioSemanal(id, data as any); return { success: true }; }),
  }),

  // ─── AUDIT ──────────────────────────────────────────────────────────────
  audit: router({
    log: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), limit: z.number().optional() }).optional())
      .query(({ input }) => getAuditLog(input ?? {})),
    create: protectedProcedure
      .input(z.object({ acao: z.string(), recurso: z.string(), detalhes: z.string().optional(), orgId: z.number().optional() }))
      .mutation(async ({ ctx, input }) => { await createAuditLog({ ...input, userId: ctx.user.id } as any); return { success: true }; }),
  }),

  // ─── GESTORES (login email/senha + permissões por unidade) ─────────────
  gestores: router({
    // Login com email e senha (público)
    login: publicProcedure
      .input(z.object({ email: z.string().email(), password: z.string().min(6) }))
      .mutation(async ({ ctx, input }) => {
        let user;
        try {
          user = await loginComEmailSenha(input.email, input.password);
        } catch (e: any) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: e.message });
        }
        // Gerar sessão JWT usando o mesmo mecanismo do OAuth
        const sessionToken = await sdk.signSession(
          { openId: user.openId, appId: process.env.VITE_APP_ID ?? "vipdata", name: user.name ?? user.email ?? "Gestor" },
          { expiresInMs: ONE_YEAR_MS }
        );
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
        return { success: true, user: { id: user.id, name: user.name, email: user.email, role: user.role } };
      }),
    // Criar novo gestor (apenas admin)
    criar: protectedProcedure
      .input(z.object({
        name: z.string().min(1),
        email: z.string().email(),
        password: z.string().min(6),
        orgIds: z.array(z.number()),
      }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        const user = await criarGestor(input);
        return { success: true, userId: user.id };
      }),
    // Listar gestores (apenas admin)
    listar: protectedProcedure
      .query(async ({ ctx }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        return listarGestores();
      }),
    // Actualizar unidades de um gestor (apenas admin)
    actualizarUnidades: protectedProcedure
      .input(z.object({ userId: z.number(), orgIds: z.array(z.number()) }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        await actualizarUnidadesGestor(input.userId, input.orgIds);
        return { success: true };
      }),
    // Activar/desactivar gestor (apenas admin)
    toggleActivo: protectedProcedure
      .input(z.object({ userId: z.number(), isActive: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        await toggleGestorActivo(input.userId, input.isActive);
        return { success: true };
      }),
    // Redefinir senha (apenas admin)
    redefinirSenha: protectedProcedure
      .input(z.object({ userId: z.number(), newPassword: z.string().min(6) }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        await redefinirSenhaGestor(input.userId, input.newPassword);
        return { success: true };
      }),
    // Obter unidades permitidas para o utilizador actual
    minhasUnidades: protectedProcedure
      .query(async ({ ctx }) => {
        const orgIds = await getOrgIdsPermitidos(ctx.user.id);
        return { orgIds }; // null = vê tudo (admin/master)
      }),
  }),

  // ─── SYNC ───────────────────────────────────────────────────────────────
  sync: router({
    audit: protectedProcedure
      .input(z.object({ inicio: z.string(), fim: z.string(), unidadeId: z.string().optional(), hashOverride: z.string().optional() }))
      .mutation(async ({ input }) => auditVendas(input.inicio, input.fim, input.unidadeId, input.hashOverride)),
    execute: protectedProcedure
      .input(z.object({ inicio: z.string(), fim: z.string(), unidadeId: z.string().optional(), hashOverride: z.string().optional(), userId: z.number().optional(), orgId: z.number().optional(), unitId: z.number().optional() }))
      .mutation(async ({ ctx, input }) => syncVendas(input.inicio, input.fim, ctx.user.id, input.orgId, input.unitId, input.unidadeId, input.hashOverride)),
    updateDimensoes: protectedProcedure
      .input(z.object({ inicio: z.string(), fim: z.string(), orgId: z.number().optional(), unitId: z.number().optional() }).optional())
      .mutation(async ({ input }) => updateDimensoes(input?.inicio ?? '2020-01-01', input?.fim ?? new Date().toISOString().slice(0, 10), input?.orgId, input?.unitId)),
    stats: protectedProcedure.query(() => getSyncStats()),
     history: protectedProcedure
      .input(z.object({ limit: z.number().optional() }).optional())
      .query(({ input }) => getSyncHistory(input?.limit ?? 15)),
    autoSyncStatus: protectedProcedure
      .query(() => getAutoSyncState()),
    triggerAllSync: protectedProcedure
      .mutation(async () => {
        // Dispara em background sem bloquear a resposta
        runAutoSync().catch(console.error);
        return { ok: true, message: "Sincronização de todas as unidades iniciada em background" };
      }),
    triggerOrgSync: protectedProcedure
      .input(z.object({ orgId: z.number() }))
      .mutation(async ({ input }) => {
        // Dispara sync de uma unidade específica em background (últimos 13 meses)
        syncOneUnitById(input.orgId).catch(console.error);
        return { ok: true, message: `Sincronização da unidade ${input.orgId} iniciada em background` };
      }),
    triggerFullHistorySync: protectedProcedure
      .mutation(async () => {
        // Dispara sincronização histórica completa (desde 2020-01-01) de todas as unidades
        runFullHistorySync().catch(console.error);
        return { ok: true, message: "Sincronização histórica completa de todas as unidades iniciada em background" };
      }),
    triggerFullHistoryOrgSync: protectedProcedure
      .input(z.object({ orgId: z.number() }))
      .mutation(async ({ input }) => {
        // Dispara sincronização histórica completa de uma unidade específica
        syncOneUnitByIdFull(input.orgId).catch(console.error);
        return { ok: true, message: `Sincronização histórica completa da unidade ${input.orgId} iniciada em background` };
      }),
  }),

  // ─── METAS ────────────────────────────────────────────────────────────────────────────────────────
  metas: router({
    list: protectedProcedure
      .input(z.object({ orgId: z.number().optional(), periodo: z.string().optional() }).optional())
      .query(({ input }) => getMetas(input?.orgId, input?.periodo)),
    upsert: protectedProcedure
      .input(z.object({
        orgId: z.number(),
        periodo: z.string(),
        metaFaturamento: z.number(),
        alertaAbaixoPercent: z.number().optional(),
      }))
      .mutation(({ input }) => upsertMeta(input)),
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(({ input }) => deleteMeta(input.id)),
    verificarENotificar: protectedProcedure
      .mutation(() => verificarMetasENotificar()),
  }),
});
export type AppRouter = typeof appRouter;
