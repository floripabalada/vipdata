/**
 * Helpers de DB para gestão de utilizadores locais (email/senha) e permissões por unidade.
 */
import { eq, inArray, and } from "drizzle-orm";
import { getDb } from "./db";
import { users, userOrgs, orgs } from "../drizzle/schema";
import * as crypto from "crypto";

// ─── Hash de senha (SHA-256 com salt) ─────────────────────────────────────
export function hashPassword(password: string): string {
  const salt = "vipdata_salt_2026";
  return crypto.createHash("sha256").update(salt + password).digest("hex");
}

export function verifyPassword(password: string, hash: string): boolean {
  return hashPassword(password) === hash;
}

// ─── Criar gestor local ────────────────────────────────────────────────────
export async function criarGestor(data: {
  name: string;
  email: string;
  password: string;
  orgIds: number[];
}) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");

  // Verificar se email já existe
  const existing = await db.select({ id: users.id })
    .from(users)
    .where(eq(users.email, data.email))
    .limit(1);
  if (existing.length > 0) throw new Error("Email já cadastrado");

  const openId = `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const passwordHash = hashPassword(data.password);

  await db.insert(users).values({
    openId,
    name: data.name,
    email: data.email,
    loginMethod: "email",
    passwordHash,
    role: "user",
    isActive: true,
    lastSignedIn: new Date(),
  });

  const [newUser] = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  if (!newUser) throw new Error("Erro ao criar utilizador");

  // Atribuir unidades
  if (data.orgIds.length > 0) {
    await db.insert(userOrgs).values(
      data.orgIds.map(orgId => ({ userId: newUser.id, orgId }))
    );
  }

  return newUser;
}

// ─── Listar gestores locais ────────────────────────────────────────────────
export async function listarGestores() {
  const db = await getDb();
  if (!db) return [];

  const gestores = await db.select({
    id: users.id,
    name: users.name,
    email: users.email,
    role: users.role,
    isActive: users.isActive,
    createdAt: users.createdAt,
    lastSignedIn: users.lastSignedIn,
  })
    .from(users)
    .where(eq(users.loginMethod, "email"));

  const gestorIds = gestores.map(g => g.id);
  if (gestorIds.length === 0) return gestores.map(g => ({ ...g, orgs: [] }));

  const atribuicoes = await db.select({
    userId: userOrgs.userId,
    orgId: userOrgs.orgId,
    orgNome: orgs.nome,
  })
    .from(userOrgs)
    .leftJoin(orgs, eq(userOrgs.orgId, orgs.id))
    .where(inArray(userOrgs.userId, gestorIds));

  return gestores.map(g => ({
    ...g,
    orgs: atribuicoes
      .filter(a => a.userId === g.id)
      .map(a => ({ id: a.orgId, nome: a.orgNome ?? "" })),
  }));
}

// ─── Actualizar unidades de um gestor ─────────────────────────────────────
export async function actualizarUnidadesGestor(userId: number, orgIds: number[]) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");

  // Remover todas as atribuições actuais
  await db.delete(userOrgs).where(eq(userOrgs.userId, userId));

  // Inserir novas
  if (orgIds.length > 0) {
    await db.insert(userOrgs).values(
      orgIds.map(orgId => ({ userId, orgId }))
    );
  }
}

// ─── Activar/desactivar gestor ─────────────────────────────────────────────
export async function toggleGestorActivo(userId: number, isActive: boolean) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.update(users).set({ isActive, updatedAt: new Date() }).where(eq(users.id, userId));
}

// ─── Redefinir senha de gestor ─────────────────────────────────────────────
export async function redefinirSenhaGestor(userId: number, newPassword: string) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const passwordHash = hashPassword(newPassword);
  await db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, userId));
}

// ─── Obter unidades permitidas para um utilizador ─────────────────────────
export async function getOrgIdsPermitidos(userId: number): Promise<number[] | null> {
  const db = await getDb();
  if (!db) return null;

  const user = await db.select({ role: users.role, loginMethod: users.loginMethod })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user[0]) return null;

  // Admin (master) vê tudo
  if (user[0].role === "admin") return null;

  // Utilizador OAuth sem atribuições vê tudo (retrocompatibilidade)
  if (user[0].loginMethod !== "email") return null;

  // Gestor local: retorna apenas as suas unidades
  const atribuicoes = await db.select({ orgId: userOrgs.orgId })
    .from(userOrgs)
    .where(eq(userOrgs.userId, userId));

  return atribuicoes.map(a => a.orgId);
}

// ─── Login com email/senha ─────────────────────────────────────────────────
export async function loginComEmailSenha(email: string, password: string) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");

  const [user] = await db.select()
    .from(users)
    .where(and(eq(users.email, email), eq(users.loginMethod, "email")))
    .limit(1);

  if (!user) throw new Error("Email ou senha incorrectos");
  if (!user.isActive) throw new Error("Conta desactivada. Contacte o administrador.");
  if (!user.passwordHash) throw new Error("Email ou senha incorrectos");
  if (!verifyPassword(password, user.passwordHash)) throw new Error("Email ou senha incorrectos");

  // Actualizar lastSignedIn
  await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, user.id));

  return user;
}
