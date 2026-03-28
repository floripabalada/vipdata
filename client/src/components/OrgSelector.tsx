import { useUnit } from "@/contexts/UnitContext";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Building2, ChevronDown, Globe } from "lucide-react";
import { cn } from "@/lib/utils";

interface OrgSelectorProps {
  collapsed?: boolean;
}

export default function OrgSelector({ collapsed = false }: OrgSelectorProps) {
  const { activeOrgId, activeOrg, setActiveOrgId, orgs, isLoading } = useUnit();

  if (isLoading || orgs.length === 0) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-sidebar-accent/30">
        <Building2 className="h-4 w-4 text-muted-foreground shrink-0 animate-pulse" />
        {!collapsed && (
          <span className="text-xs text-muted-foreground truncate">Carregando...</span>
        )}
      </div>
    );
  }

  const label = activeOrg?.nome ?? "Todas as Unidades";
  const icon = activeOrg ? Building2 : Globe;
  const Icon = icon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className={cn(
            "w-full flex items-center gap-2 px-3 py-2 rounded-md transition-all duration-200",
            "bg-sidebar-accent/40 hover:bg-sidebar-accent/70 border border-sidebar-border/50",
            "text-left focus:outline-none focus:ring-1 focus:ring-primary/50"
          )}
          title={collapsed ? label : undefined}
        >
          <Icon className="h-4 w-4 text-primary shrink-0" />
          {!collapsed && (
            <>
              <span className="flex-1 text-xs font-medium text-foreground truncate">{label}</span>
              <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="right"
        align="start"
        sideOffset={8}
        className="w-56 bg-popover border border-border shadow-xl"
      >
        {/* Opção "Ver Todas" */}
        <DropdownMenuItem
          onClick={() => setActiveOrgId(null)}
          className={cn(
            "flex items-center gap-2 cursor-pointer",
            activeOrgId === null && "bg-primary/10 text-primary font-medium"
          )}
        >
          <Globe className="h-4 w-4 shrink-0" />
          <div className="flex flex-col">
            <span className="text-sm">Todas as Unidades</span>
            <span className="text-xs text-muted-foreground">Visão consolidada</span>
          </div>
          {activeOrgId === null && (
            <span className="ml-auto text-xs text-primary">●</span>
          )}
        </DropdownMenuItem>

        {orgs.length > 0 && <DropdownMenuSeparator />}

        {/* Lista de orgs */}
        {orgs.map((org) => (
          <DropdownMenuItem
            key={org.id}
            onClick={() => setActiveOrgId(org.id)}
            className={cn(
              "flex items-center gap-2 cursor-pointer",
              activeOrgId === org.id && "bg-primary/10 text-primary font-medium"
            )}
          >
            <Building2 className="h-4 w-4 shrink-0" />
            <div className="flex flex-col flex-1 min-w-0">
              <span className="text-sm truncate">{org.nome}</span>
              {org.apiUnidadeId && (
                <span className="text-xs text-muted-foreground">ID: {org.apiUnidadeId}</span>
              )}
            </div>
            {activeOrgId === org.id && (
              <span className="ml-auto text-xs text-primary">●</span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
