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
};

const UnitContext = createContext<UnitContextType>({
  activeOrgId: null,
  activeOrg: null,
  setActiveOrgId: () => {},
  orgs: [],
  isLoading: true,
});

const STORAGE_KEY = "vip_active_org_id";

export function UnitProvider({ children }: { children: ReactNode }) {
  const { data: orgsData, isLoading } = trpc.orgs.list.useQuery();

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

  const orgs: OrgOption[] = (orgsData ?? []).map((o: { id: number; nome: string; apiUnidadeId?: string | null; apiHash?: string | null }) => ({
    id: o.id,
    nome: o.nome,
    apiUnidadeId: o.apiUnidadeId,
    apiHash: o.apiHash,
  }));

  // Se só há uma org, seleccionar automaticamente
  useEffect(() => {
    if (!isLoading && orgs.length === 1 && activeOrgId === null) {
      setActiveOrgIdState(orgs[0].id);
    }
  }, [isLoading, orgs.length]);

  const setActiveOrgId = (id: number | null) => {
    setActiveOrgIdState(id);
    try {
      localStorage.setItem(STORAGE_KEY, id === null ? "null" : String(id));
    } catch {}
  };

  const activeOrg = orgs.find((o) => o.id === activeOrgId) ?? null;

  return (
    <UnitContext.Provider value={{ activeOrgId, activeOrg, setActiveOrgId, orgs, isLoading }}>
      {children}
    </UnitContext.Provider>
  );
}

export function useUnit() {
  return useContext(UnitContext);
}
