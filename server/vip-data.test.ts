import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { COOKIE_NAME } from "../shared/const";
import type { TrpcContext } from "./_core/context";

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createAdminContext(): { ctx: TrpcContext; clearedCookies: { name: string; options: Record<string, unknown> }[] } {
  const clearedCookies: { name: string; options: Record<string, unknown> }[] = [];
  const user: AuthenticatedUser = {
    id: 1,
    openId: "admin-user",
    email: "admin@vipdata.com",
    name: "Admin VIP",
    loginMethod: "manus",
    role: "admin",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };
  const ctx: TrpcContext = {
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {
      clearCookie: (name: string, options: Record<string, unknown>) => {
        clearedCookies.push({ name, options });
      },
    } as TrpcContext["res"],
  };
  return { ctx, clearedCookies };
}

function createUserContext(): { ctx: TrpcContext } {
  const user: AuthenticatedUser = {
    id: 2,
    openId: "regular-user",
    email: "user@vipdata.com",
    name: "Usuário Regular",
    loginMethod: "manus",
    role: "user",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };
  const ctx: TrpcContext = {
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {} } as TrpcContext["res"],
  };
  return { ctx };
}

function createUnauthContext(): { ctx: TrpcContext } {
  const ctx: TrpcContext = {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {} } as TrpcContext["res"],
  };
  return { ctx };
}

// ─── AUTH ────────────────────────────────────────────────────────────────────

describe("auth.logout", () => {
  it("limpa o cookie de sessão e retorna success: true", async () => {
    const { ctx, clearedCookies } = createAdminContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.logout();
    expect(result).toEqual({ success: true });
    expect(clearedCookies).toHaveLength(1);
    expect(clearedCookies[0]?.name).toBe(COOKIE_NAME);
    expect(clearedCookies[0]?.options).toMatchObject({ maxAge: -1, httpOnly: true, path: "/" });
  });

  it("auth.me retorna null para utilizador não autenticado", async () => {
    const { ctx } = createUnauthContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.me();
    expect(result).toBeNull();
  });

  it("auth.me retorna o utilizador autenticado", async () => {
    const { ctx } = createAdminContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.me();
    expect(result).toBeTruthy();
    expect(result?.role).toBe("admin");
    expect(result?.email).toBe("admin@vipdata.com");
  });
});

// ─── USERS ───────────────────────────────────────────────────────────────────

describe("users.list", () => {
  it("bloqueia utilizador não-admin com FORBIDDEN", async () => {
    const { ctx } = createUserContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.users.list()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("users.profiles", () => {
  it("bloqueia utilizador não-admin com FORBIDDEN", async () => {
    const { ctx } = createUserContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.users.profiles()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

// ─── ORGS ────────────────────────────────────────────────────────────────────

describe("orgs.create", () => {
  it("bloqueia utilizador não-admin com FORBIDDEN", async () => {
    const { ctx } = createUserContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.orgs.create({ nome: "Teste Org" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

// ─── PROTECTED ROUTES ────────────────────────────────────────────────────────

describe("protected routes", () => {
  it("colaboradores.list lança UNAUTHORIZED para utilizador não autenticado", async () => {
    const { ctx } = createUnauthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.colaboradores.list({})).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("clientes.list lança UNAUTHORIZED para utilizador não autenticado", async () => {
    const { ctx } = createUnauthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.clientes.list({})).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("dashboard.kpis lança UNAUTHORIZED para utilizador não autenticado", async () => {
    const { ctx } = createUnauthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.dashboard.kpis({ dataInicio: "2025-01-01", dataFim: "2025-01-31" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("servicos.list lança UNAUTHORIZED para utilizador não autenticado", async () => {
    const { ctx } = createUnauthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.servicos.list({})).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("relatorios.semanais lança UNAUTHORIZED para utilizador não autenticado", async () => {
    const { ctx } = createUnauthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.relatorios.semanais({})).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("comissoes.regras lança UNAUTHORIZED para utilizador não autenticado", async () => {
    const { ctx } = createUnauthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.comissoes.regras({})).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("dashboard.rankingRede lança UNAUTHORIZED para utilizador não autenticado", async () => {
    const { ctx } = createUnauthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.dashboard.rankingRede({ dataInicio: "2025-01-01", dataFim: "2025-01-31" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("sync.triggerOrgSync lança UNAUTHORIZED para utilizador não autenticado", async () => {
    const { ctx } = createUnauthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.sync.triggerOrgSync({ orgId: 1 })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("sync.triggerAllSync lança UNAUTHORIZED para utilizador não autenticado", async () => {
    const { ctx } = createUnauthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.sync.triggerAllSync()
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("clientes.raioX lança UNAUTHORIZED para utilizador não autenticado", async () => {
    const { ctx } = createUnauthContext();
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.clientes.raioX({ dataInicio: "2025-01-01", dataFim: "2025-01-31" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});
