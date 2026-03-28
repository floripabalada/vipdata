import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState } from "react";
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
  Activity,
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
  Trophy,
  Target,
  UserCheck,
  Users,
} from "lucide-react";

import { Link, useLocation } from "wouter";

const LOGO_URL = "https://d2xsxph8kpxj0f.cloudfront.net/310419663029099127/hFaf7LL37vSb7CmCUYsUy8/logo-barbearia-vip_1542e453.png";

const navGroups = [
  {
    label: "Principal",
    items: [
      { title: "Dashboard", url: "/", icon: LayoutDashboard },
      { title: "Dashboard Mensal", url: "/dashboard-mensal", icon: BarChart3 },
      { title: "Ranking de Rede", url: "/ranking-rede", icon: Trophy },
      { title: "Metas", url: "/metas", icon: Target },
    ],
  },
  {
    label: "Análise",
    items: [
      { title: "Clientes", url: "/clientes", icon: Users },
      { title: "Raio X — Clientes", url: "/raio-x-clientes", icon: Activity },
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
      { title: "Gestores", url: "/gestores", icon: Users },
      { title: "Administração", url: "/administracao", icon: Settings },
    ],
  },
];

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showEmailForm, setShowEmailForm] = useState(false);
  const loginMutation = trpc.gestores.login.useMutation({
    onSuccess: () => { window.location.reload(); },
    onError: (e) => alert(e.message),
  });
  if (!showEmailForm) {
    return (
      <div className="w-full space-y-3">
        <p className="text-xs text-muted-foreground text-center" style={{ fontFamily: "'Manrope', sans-serif" }}>
          Acesso restrito. Faça login para continuar.
        </p>
        <button
          onClick={() => { window.location.href = getLoginUrl(); }}
          className="w-full py-3 px-6 font-bold uppercase tracking-wider transition-all duration-300 hover:shadow-[0_0_28px_rgba(112,220,143,0.35)] hover:-translate-y-px"
          style={{ background: "linear-gradient(135deg, #70dc8f 0%, #008744 100%)", color: "#00210c", fontFamily: "'Plus Jakarta Sans', sans-serif", letterSpacing: "0.05em", borderRadius: "0.125rem", fontSize: "0.875rem" }}
        >
          Entrar com Manus
        </button>
        <button
          onClick={() => setShowEmailForm(true)}
          className="w-full py-2.5 px-6 text-sm font-medium transition-all duration-200 border border-[#e9c349]/40 text-[#e9c349] hover:border-[#e9c349] hover:bg-[#e9c349]/10"
          style={{ fontFamily: "'Manrope', sans-serif", borderRadius: "0.125rem" }}
        >
          Entrar como Gestor
        </button>
      </div>
    );
  }
  return (
    <div className="w-full space-y-3">
      <p className="text-sm font-semibold text-center" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>Acesso de Gestor</p>
      <Input
        type="email"
        placeholder="Email"
        value={email}
        onChange={e => setEmail(e.target.value)}
        className="bg-black/30 border-border/50"
      />
      <Input
        type="password"
        placeholder="Senha"
        value={password}
        onChange={e => setPassword(e.target.value)}
        onKeyDown={e => e.key === "Enter" && loginMutation.mutate({ email, password })}
        className="bg-black/30 border-border/50"
      />
      <button
        onClick={() => loginMutation.mutate({ email, password })}
        disabled={loginMutation.isPending || !email || !password}
        className="w-full py-3 px-6 font-bold uppercase tracking-wider transition-all duration-300 disabled:opacity-50"
        style={{ background: "linear-gradient(135deg, #70dc8f 0%, #008744 100%)", color: "#00210c", fontFamily: "'Plus Jakarta Sans', sans-serif", borderRadius: "0.125rem", fontSize: "0.875rem" }}
      >
        {loginMutation.isPending ? "A entrar..." : "Entrar"}
      </button>
      <button
        onClick={() => setShowEmailForm(false)}
        className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors"
        style={{ fontFamily: "'Manrope', sans-serif" }}
      >
        ← Voltar
      </button>
    </div>
  );
}

function VipSidebar() {
  const [location, navigate] = useLocation();
  const { state } = useSidebar();
  const collapsed = state === "collapsed";

  return (
    <Sidebar
      collapsible="icon"
      className="border-r border-sidebar-border"
      style={{ background: "rgba(13, 13, 13, 0.92)", backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)" }}
    >
      {/* Logo */}
      <SidebarHeader className="border-b border-sidebar-border p-4 space-y-3">
        <div className="flex items-center gap-2.5">
          <img
            src={LOGO_URL}
            alt="Barbearia VIP"
            className="w-8 h-8 shrink-0 object-contain"
            style={{ filter: "drop-shadow(0 0 6px rgba(233,195,73,0.4))" }}
          />
          {!collapsed && (
            <div className="flex flex-col leading-none">
              <span
                className="text-base font-extrabold tracking-tight"
                style={{
                  fontFamily: "'Plus Jakarta Sans', sans-serif",
                  letterSpacing: "-0.02em",
                  background: "linear-gradient(135deg, #70dc8f 0%, #e9c349 100%)",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  backgroundClip: "text",
                }}
              >
                VIP Data
              </span>
              <span className="text-[9px] text-muted-foreground tracking-[0.12em] uppercase" style={{ fontFamily: "'Manrope', sans-serif" }}>
                Barbearia VIP
              </span>
            </div>
          )}
        </div>
        <OrgSelector collapsed={collapsed} />
      </SidebarHeader>

      <SidebarContent className="px-2 py-2">
        {navGroups.map((group) => (
          <SidebarGroup key={group.label} className="mb-1">
            <SidebarGroupLabel
              className="text-[10px] uppercase tracking-[0.12em] px-2 mb-0.5"
              style={{ fontFamily: "'Manrope', sans-serif", color: "oklch(0.45 0.02 145)" }}
            >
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
                        <Link
                          href={item.url}
                          className={`flex items-center gap-3 px-3 py-2 transition-all duration-200 w-full text-left text-sm
                            ${active
                              ? "text-[#70dc8f] border-l-2 border-[#70dc8f]"
                              : "text-sidebar-foreground hover:text-[#70dc8f]"
                            }`}
                          style={{
                            borderRadius: "0.125rem",
                            background: active ? "rgba(112, 220, 143, 0.08)" : "transparent",
                            fontFamily: "'Manrope', sans-serif",
                            fontWeight: active ? 600 : 400,
                            textDecoration: "none",
                          }}
                        >
                          <item.icon className={`h-4 w-4 shrink-0 ${active ? "text-[#70dc8f]" : ""}`} />
                          {!collapsed && <span>{item.title}</span>}
                        </Link>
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
          <p className="text-[10px] text-muted-foreground text-center tracking-wider" style={{ fontFamily: "'Manrope', sans-serif" }}>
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
      <div
        className="flex items-center justify-center min-h-screen"
        style={{ background: "linear-gradient(135deg, #0d0d0d 0%, #131313 50%, #0a0a0a 100%)" }}
      >
        {/* Glow de fundo */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: "radial-gradient(ellipse 800px 600px at 50% 40%, rgba(112, 220, 143, 0.06), transparent 70%)",
          }}
        />
        <div className="relative flex flex-col items-center gap-8 p-8 max-w-sm w-full">
          {/* Logo */}
          <div className="flex flex-col items-center gap-4">
            <div
              className="w-20 h-20 flex items-center justify-center"
            >
              <img
                src={LOGO_URL}
                alt="Barbearia VIP"
                className="w-20 h-20 object-contain"
                style={{ filter: "drop-shadow(0 0 20px rgba(233,195,73,0.5))" }}
              />
            </div>
            <div className="text-center">
              <h1
                className="text-3xl font-extrabold tracking-tight"
                style={{
                  fontFamily: "'Plus Jakarta Sans', sans-serif",
                  letterSpacing: "-0.02em",
                  background: "linear-gradient(135deg, #70dc8f 0%, #e9c349 100%)",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  backgroundClip: "text",
                }}
              >
                VIP Data
              </h1>
              <p
                className="text-xs text-muted-foreground mt-1 tracking-[0.15em] uppercase"
                style={{ fontFamily: "'Manrope', sans-serif" }}
              >
                Barbearia VIP
              </p>
            </div>
            <p className="text-sm text-muted-foreground text-center" style={{ fontFamily: "'Manrope', sans-serif" }}>
              Gestão Inteligente de Dados para Barbearias
            </p>
          </div>

          {/* Login Form */}
          <LoginForm />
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
          {/* Header com glassmorphism */}
          <header
            className="flex h-14 items-center gap-3 border-b border-border px-4 sticky top-0 z-10"
            style={{
              background: "rgba(19, 19, 19, 0.75)",
              backdropFilter: "blur(20px)",
              WebkitBackdropFilter: "blur(20px)",
            }}
          >
            <SidebarTrigger className="text-muted-foreground hover:text-[#70dc8f] transition-colors" />
            <div className="flex-1" />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2 h-8 hover:bg-primary/10">
                  <Avatar className="h-6 w-6">
                    <AvatarFallback
                      className="text-xs font-bold"
                      style={{
                        background: "linear-gradient(135deg, rgba(112, 220, 143, 0.2) 0%, rgba(0, 135, 68, 0.2) 100%)",
                        color: "#70dc8f",
                        fontFamily: "'Plus Jakarta Sans', sans-serif",
                      }}
                    >
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-sm font-medium hidden sm:inline" style={{ fontFamily: "'Manrope', sans-serif" }}>
                    {user.name}
                  </span>
                  <ChevronDown className="h-3 w-3 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <div className="px-2 py-1.5">
                  <p className="text-sm font-semibold" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>{user.name}</p>
                  <p className="text-xs text-muted-foreground" style={{ fontFamily: "'Manrope', sans-serif" }}>{user.email}</p>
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
