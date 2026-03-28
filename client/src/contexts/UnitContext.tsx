import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { trpc } from "@/lib/trpc";

export type OrgOption = {
  id: number;
  nome: string;
  apiUnidadeId?: string | null;
  apiHash?: string | null;
};

type UnitContextType = {
  /** null = "Ver Todas" */
  activeOrgId: number | null;
  activeOrg: OrgOption | null;
  setActiveOrgId: (id: number | null) => void;
  orgs: OrgOption[];
  isLoading: boolean;
  /** true = utilizador é admin/master (vê tudo) */
  isMaster: boolean;
};

const UnitContext = createContext<UnitContextType>({
  activeOrgId: null,
  activeOrg: null,
  setActiveOrgId: () => {},
  orgs: [],
  isLoading: true,
  isMaster: true,
});

const STORAGE_KEY = "vip_active_org_id";

export function UnitProvider({ children }: { children: ReactNode }) {
  const { data: orgsData, isLoading: orgsLoading } = trpc.orgs.list.useQuery();
  const { data: minhasUnidadesData, isLoading: permLoading } = trpc.gestores.minhasUnidades.useQuery();

  const [activeOrgId, setActiveOrgIdState] = useState<number | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "null" || stored === null) return null;
      const parsed = parseInt(stored, 10);
      return isNaN(parsed) ? null : parsed;
    } catch {
      return null;
    }
  });

  const isLoading = orgsLoading || permLoading;

  // orgIds permitidos: null = vê tudo (admin/master), array = apenas essas
  const permittedOrgIds: number[] | null = minhasUnidadesData?.orgIds ?? null;
  const isMaster = permittedOrgIds === null;

  const allOrgs: OrgOption[] = (orgsData ?? []).map((o: { id: number; nome: string; apiUnidadeId?: string | null; apiHash?: string | null }) => ({
    id: o.id,
    nome: o.nome,
    apiUnidadeId: o.apiUnidadeId,
    apiHash: o.apiHash,
  }));

  // Filtrar orgs pelas unidades permitidas
  const orgs: OrgOption[] = isMaster
    ? allOrgs
    : allOrgs.filter(o => permittedOrgIds!.includes(o.id));

  // Se só há uma org disponível, seleccionar automaticamente
  useEffect(() => {
    if (!isLoading && orgs.length === 1 && activeOrgId === null) {
      setActiveOrgIdState(orgs[0].id);
    }
  }, [isLoading, orgs.length]);

  // Se o activeOrgId não está nas orgs permitidas, limpar
  useEffect(() => {
    if (!isLoading && activeOrgId !== null && orgs.length > 0) {
      const isAllowed = orgs.some(o => o.id === activeOrgId);
      if (!isAllowed) {
        setActiveOrgIdState(orgs[0]?.id ?? null);
      }
    }
  }, [isLoading, orgs.length, activeOrgId]);

  const setActiveOrgId = (id: number | null) => {
    setActiveOrgIdState(id);
    try {
      localStorage.setItem(STORAGE_KEY, id === null ? "null" : String(id));
    } catch {}
  };

  const activeOrg = orgs.find((o) => o.id === activeOrgId) ?? null;

  return (
    <UnitContext.Provider value={{ activeOrgId, activeOrg, setActiveOrgId, orgs, isLoading, isMaster }}>
      {children}
    </UnitContext.Provider>
  );
}

export function useUnit() {
  return useContext(UnitContext);
}
