import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { UnitProvider } from "./contexts/UnitContext";
import VipLayout from "./components/VipLayout";

// Pages
import Dashboard from "./pages/Dashboard";
import DashboardMensal from "./pages/DashboardMensal";
import Clientes from "./pages/Clientes";
import RaioXClientes from "./pages/RaioXClientes";
import Colaboradores from "./pages/Colaboradores";
import Comissoes from "./pages/Comissoes";
import Faturamento from "./pages/Faturamento";
import Servicos from "./pages/Servicos";
import Relatorios from "./pages/Relatorios";
import Administracao from "./pages/Administracao";
import Calendario from "./pages/Calendario";
import Sincronizacao from "./pages/Sincronizacao";
import GestaoUtilizadores from "./pages/GestaoUtilizadores";
import RankingRede from "./pages/RankingRede";
import Metas from "./pages/Metas";

function Router() {
  return (
    <VipLayout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/dashboard-mensal" component={DashboardMensal} />
        <Route path="/clientes" component={Clientes} />
        <Route path="/raio-x-clientes" component={RaioXClientes} />
        <Route path="/colaboradores" component={Colaboradores} />
        <Route path="/comissoes" component={Comissoes} />
        <Route path="/faturamento" component={Faturamento} />
        <Route path="/servicos" component={Servicos} />
        <Route path="/relatorios" component={Relatorios} />
        <Route path="/administracao" component={Administracao} />
        <Route path="/calendario" component={Calendario} />
        <Route path="/sincronizacao" component={Sincronizacao} />
        <Route path="/gestores" component={GestaoUtilizadores} />
        <Route path="/ranking-rede" component={RankingRede} />
        <Route path="/metas" component={Metas} />
        <Route path="/404" component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </VipLayout>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <UnitProvider>
          <TooltipProvider>
            <Toaster />
            <Router />
          </TooltipProvider>
        </UnitProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
