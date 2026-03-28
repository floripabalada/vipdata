import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import OrgSelector from "@/components/OrgSelector";
import { trpc } from "@/lib/trpc";
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  DollarSign,
  FileBarChart,
  LayoutDashboard,
  LogOut,
  Package,
  RefreshCw,
  Settings,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { useLocation } from "wouter";

const navGroups = [
  {
    label: "Visão Geral",
    items: [
      { title: "Dashboard", url: "/", icon: LayoutDashboard },
      { title: "Dashboard Mensal", url: "/dashboard-mensal", icon: BarChart3 },
    ],
  },
  {
    label: "Análise",
    items: [
      { title: "Clientes", url: "/clientes", icon: Users },
      { title: "Faturamento", url: "/faturamento", icon: DollarSign },
      { title: "Relatórios", url: "/relatorios", icon: FileBarChart },
    ],
  },
  {
    label: "Gestão",
    items: [
      { title: "Colaboradores", url: "/colaboradores", icon: UserCheck },
      { title: "Comissões", url: "/comissoes", icon: DollarSign },
      { title: "Serviços", url: "/servicos", icon: Package },
      { title: "Calendário", url: "/calendario", icon: CalendarDays },
    ],
  },
  {
    label: "Configuração",
    items: [
      { title: "Sincronização", url: "/sincronizacao", icon: RefreshCw },
      { title: "Administração", url: "/administracao", icon: Settings },
    ],
  },
];

function VipSidebar() {
  const [location, navigate] = useLocation();
  const { state } = useSidebar();
  const collapsed = state === "collapsed";

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border bg-sidebar">
      <SidebarHeader className="border-b border-sidebar-border p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-6 w-6 text-primary shrink-0" />
          {!collapsed && (
            <span className="text-lg font-bold text-gradient-gold">VIP Data</span>
          )}
        </div>
        <OrgSelector collapsed={collapsed} />
      </SidebarHeader>

      <SidebarContent className="px-2 py-2">
        {navGroups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel className="text-xs text-muted-foreground uppercase tracking-wider px-2">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const active = location === item.url || (item.url !== "/" && location.startsWith(item.url));
                  return (
                    <SidebarMenuItem key={item.url}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={collapsed ? item.title : undefined}
                      >
                        <button
                          onClick={() => navigate(item.url)}
                          className={`flex items-center gap-3 px-3 py-2 rounded-md transition-all duration-200 w-full text-left
                            ${active
                              ? "bg-primary/15 text-primary border-l-2 border-primary"
                              : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-foreground"
                            }`}
                        >
                          <item.icon className={`h-4 w-4 shrink-0 ${active ? "text-primary" : ""}`} />
                          {!collapsed && <span className="font-medium">{item.title}</span>}
                        </button>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-4">
        {!collapsed && (
          <p className="text-xs text-muted-foreground text-center">
            © {new Date().getFullYear()} VIP Data
          </p>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}

export default function VipLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="relative h-8 w-8">
          <div className="absolute inset-0 rounded-full border-2 border-primary/20" />
          <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="flex flex-col items-center gap-8 p-8 max-w-md w-full">
          <div className="flex flex-col items-center gap-3">
            <Sparkles className="h-12 w-12 text-primary" />
            <h1 className="text-2xl font-bold text-gradient-gold text-center">VIP Data</h1>
            <p className="text-sm text-muted-foreground text-center">
              Gestão Inteligente de Dados para Barbearias
            </p>
          </div>
          <div className="w-full space-y-3">
            <p className="text-sm text-muted-foreground text-center">
              Acesso restrito. Faça login para continuar.
            </p>
            <Button
              onClick={() => { window.location.href = getLoginUrl(); }}
              size="lg"
              className="w-full shadow-gold"
            >
              Entrar com Manus
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const initials = user.name
    ? user.name.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2)
    : "U";

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full dark">
        <VipSidebar />
        <SidebarInset className="flex flex-col flex-1 min-w-0">
          {/* Header */}
          <header className="flex h-14 items-center gap-3 border-b border-border px-4 bg-background/80 backdrop-blur-sm sticky top-0 z-10">
            <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
            <div className="flex-1" />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2 h-8">
                  <Avatar className="h-6 w-6">
                    <AvatarFallback className="text-xs bg-primary/20 text-primary">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-sm font-medium hidden sm:inline">{user.name}</span>
                  <ChevronDown className="h-3 w-3 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <div className="px-2 py-1.5">
                  <p className="text-sm font-medium">{user.name}</p>
                  <p className="text-xs text-muted-foreground">{user.email}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={logout} className="text-destructive">
                  <LogOut className="h-4 w-4 mr-2" />
                  Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </header>

          {/* Main content */}
          <main className="flex-1 overflow-auto p-4 md:p-6 min-w-0">
            {children}
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
