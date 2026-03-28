# VIP Data — Todo

## Infraestrutura
- [x] Schema do banco de dados (orgs, units, users, colaboradores, clientes, serviços, vendas, comissões)
- [x] Migração SQL aplicada via webdev_execute_sql
- [x] Helpers de DB em server/db.ts
- [x] Procedures tRPC em server/routers.ts

## Autenticação e Layout
- [x] Tema visual dark com dourado (index.css)
- [x] VipLayout com sidebar e navegação completa (10 módulos)
- [x] Autenticação Manus OAuth integrada (useAuth hook)
- [x] Sistema de perfis (master, org_admin, unit_manager, team_lead, colaborador)
- [x] Página de Login com redirect Manus OAuth

## Dashboard
- [x] Dashboard principal com KPIs (faturamento, atendimentos, ticket médio, clientes únicos)
- [x] Gráficos de faturamento diário e por colaborador
- [x] Dashboard mensal com análise temporal e comparativo mensal
- [x] Tabela de desempenho por colaborador

## Clientes
- [x] Lista de clientes com filtros e busca
- [x] Análise de retenção e churn
- [x] Análise de coorte
- [x] Raio-X comportamental de clientes
- [x] Cadastro de novos clientes

## Colaboradores
- [x] Lista de colaboradores com métricas de desempenho
- [x] Detalhe individual de colaborador
- [x] Gestão de folgas

## Calendário
- [x] Calendário operacional mensal com visualização de folgas e feriados
- [x] Gestão de feriados (nacionais, estaduais, municipais, customizados)

## Comissões e Faturamento
- [x] Sistema de comissões com regras configuráveis por colaborador
- [x] Lançamento de comissões com bônus
- [x] Análise de faturamento drill-down com gráfico diário
- [x] Filtros por período, tabela por colaborador, últimas vendas
- [x] Registro de vendas

## Serviços
- [x] Cadastro de serviços com preços e duração
- [x] Categorização de serviços
- [x] Ativar/desativar serviços

## Relatórios
- [x] Relatórios semanais com análise de comentários
- [x] Consolidado mensal automático a partir dos semanais

## Administração
- [x] Gestão de usuários (listagem com roles)
- [x] Gestão de organizações (CRUD)
- [x] Gestão de unidades (CRUD)
- [x] Log de auditoria
- [x] Controle de acesso por role (admin vs user)

## Testes
- [x] Testes vitest para auth (logout, me, UNAUTHORIZED, FORBIDDEN)
- [x] Testes para proteção de rotas (colaboradores, clientes, dashboard, serviços, relatórios, comissões)
- [x] 13 testes passando

## API de Integração de Dados
- [x] Tabelas raw: vendas_api_raw, vendas_api_raw_tmp, dimensao_clientes, dimensao_colaboradores, dimensao_produtos
- [x] Endpoint tRPC: sync.audit (dry-run sem gravar)
- [x] Endpoint tRPC: sync.execute (sincroniza e grava no banco)
- [x] Endpoint tRPC: sync.updateDimensoes (atualiza dimensões de clientes/colaboradores/produtos)
- [x] Endpoint tRPC: sync.stats (contagem de registros no banco)
- [x] Configuração de secrets: API_BASE_URL, API_UNIDADE_ID, API_HASH
- [x] Página de Sincronização na UI com painel de controle
- [x] Testes vitest para endpoints de sync

## Correcção da API Externa
- [x] Analisar formato real da resposta HTML da API franquiabv.com.br
- [x] Corrigir construção da URL (parâmetros id/hash/inicio/fim)
- [x] Corrigir parser (API retorna JSON válido, não HTML)
- [x] Testar sincronização real com dados da API (207 itens retornados no teste)

## Correcção INSERT SELECT sync.ts
- [x] Corrigir INSERT SELECT: substituído por INSERT directo com records em memória

## Reconexão dos Módulos com Dados Reais (vendas_api_raw)
- [x] Dashboard: KPIs, faturamento diário, ranking colaboradores
- [x] Dashboard Mensal: evolução mensal, comparativo, top colaboradores
- [x] Clientes: lista, stats, retenção, churn, coorte
- [x] Faturamento: drill-down por período/colaborador/produto
- [x] Relatórios: semanais e mensais com dados reais
- [x] Colaboradores: desempenho individual, ranking, atendimentos
- [x] Comissões: cálculo automático a partir das vendas raw
- [x] Serviços: lista de produtos únicos com faturamento
- [x] Calendário: dias trabalhados por colaborador

## Correcção RangeError: Invalid time value
- [x] Corrigir toDateEnd no db.ts: hora 26h inválida substituída por cálculo correcto (dia+1 02:59 UTC = 23:59 BRT)

## Seletor de Unidade / Multi-Unidade
- [x] UnitContext global com estado da unidade activa (id, nome, "todas")
- [x] Seletor de unidade na sidebar abaixo da logo (dropdown com orgs/unidades)
- [x] Opção "Ver Todas" para visão consolidada
- [x] Todos os endpoints tRPC filtram por orgId quando seleccionado
- [x] Campo orgId adicionado à tabela vendas_api_raw para identificar origem dos dados
- [x] Sincronização suporta múltiplas unidades (cada org tem apiUnidadeId e apiHash próprios)
- [x] Todas as páginas usam useUnit() e passam orgId nas queries

## Correcção CONVERT_TZ incompatível com TiDB
- [x] Substituir CONVERT_TZ() por DATE_ADD(col, INTERVAL -3 HOUR) compatível com TiDB em todas as queries do db.ts

## Correcção definitiva DATE_ADD no TiDB
- [x] Substituir DATE_ADD por LEFT(vendaDataText,10) para dia e CONCAT(SUBSTRING) para mês — compatível com TiDB

## Dashboard com 10 KPIs do sistema original
- [x] Analisar campos da tabela vendas_api_raw para identificar "extras" vs serviços normais
- [x] Criar função getDashboardKpisCompleto no db.ts com todos os 10 indicadores
- [x] Adicionar endpoint tRPC dashboard.kpis actualizado com getDashboardKpisCompleto
- [x] Redesenhar Dashboard.tsx com 10 cards KPI (2 linhas de 5) no estilo do original
- [ ] Implementar comparativos SPLY/MOM nos cards (dados históricos insuficientes por ora)

## Filtro por colaborador no Dashboard
- [x] Adicionar selector "Todos os colaboradores" no Dashboard ao lado do filtro de período
- [x] Passar colaboradorNome para o endpoint dashboard.kpis
- [x] Garantir que todos os 10 KPIs reflectem o colaborador seleccionado

## Secção "Desempenho por Barbeiro" no Dashboard
- [x] Criar endpoint tRPC dashboard.rankingCompleto com todos os KPIs por colaborador
- [x] Implementar cards individuais com posição, nome, Fat./Dia, dias trabalhados e 9 métricas
- [x] Ordenar por faturamento decrescente, filtrado pelo período e unidade seleccionados

## Identidade Visual Barbearia VIP
- [x] Aplicar variáveis CSS da identidade VIP no index.css (verde neon #70dc8f, dourado #e9c349, fundos escuros)
- [x] Carregar fontes Plus Jakarta Sans + Manrope via Google Fonts no index.html
- [x] Aplicar border-radius 0.125rem (cantos quase retos) em toda a UI
- [x] Actualizar botão primário com gradiente verde VIP (#70dc8f → #008744)
- [x] Actualizar botão secundário com outline dourado
- [x] Aplicar glassmorphism na sidebar/navbar
- [x] Actualizar inputs com foco verde VIP (box-shadow 0 2px 0 0 #70dc8f)
- [x] Ajustar tipografia: títulos Plus Jakarta Sans 800, corpo Manrope 400-600

## Logótipo Oficial Barbearia VIP
- [x] Upload do logo para CDN e substituição do ícone de tesoura na sidebar e tela de login
- [x] Actualizar favicon com o logo oficial

## Inserção das 31 Unidades da Rede
- [x] Corrigir unidadeId de Joinville para 29 no banco (já estava correcto)
- [x] Inserir as 30 novas unidades da rede Barbearia VIP
- [x] Verificar que o selector de unidade mostra todas as unidades correctamente

## Sincronização Automática Multi-Unidade
- [x] Criar job de sincronização automática no servidor (scheduler 30 minutos, todas as unidades em paralelo)
- [x] Endpoint tRPC para disparar sincronização manual de todas as unidades
- [x] Endpoint tRPC para consultar estado/progresso de cada unidade
- [x] Actualizar página de Sincronização com painel de estado em tempo real
- [x] Persistir último resultado de sync por unidade na tabela sync_log (via sync_log existente)

## Sistema de Permissões de Gestores
- [x] Tabela user_orgs para associar gestores a unidades
- [x] Endpoint tRPC para login email/senha de gestores
- [x] Página Gestores com CRUD de contas e atribuição de unidades
- [x] Filtro de unidades no UnitContext baseado nas permissões do utilizador
- [x] Login com dois modos: OAuth (admin) e email/senha (gestores)

## Correcção Bugs Críticos de Isolamento de Dados
- [x] syncVendas: corrigir DELETE sem WHERE orgId (apagava dados de todas as unidades)
- [x] getFaturamentoDiario, getFaturamentoPorColaborador, getFaturamentoMensal, etc.: adicionar filtro orgId

## Botão de Sincronização Manual no Dashboard
- [x] Adicionar botão "Sincronizar" no cabeçalho do Dashboard
- [x] Sincroniza apenas a unidade seleccionada (triggerOrgSync) ou todas (triggerAllSync)
- [x] Estado de loading com ícone animado durante sincronização
- [x] Toast de confirmação após iniciar sincronização
- [x] Invalidação automática dos KPIs após 5 segundos

## Página de Ranking de Rede
- [x] Criar endpoint tRPC dashboard.rankingRede com KPIs agregados por unidade
- [x] Criar página RankingRede.tsx com tabela de ranking de todas as unidades
- [x] Gráfico de barras comparativo (Top 15 unidades)
- [x] KPIs totais da rede (Faturamento Total, Atendimentos, Ticket Médio)
- [x] Ordenação por qualquer KPI (Faturamento, Atendimentos, Ticket Médio, Fat./Dia, Clientes, Serviços)
- [x] Medalhas 🥇🥈🥉 para top 3
- [x] Adicionar ao menu lateral (secção Principal)
- [x] 28 testes passando (3 novos testes adicionados)

## Bug: Botão Ranking de Rede no menu lateral não navega
- [x] Corrigir clique no botão "Ranking de Rede" do menu lateral que não abre a página

## Responsividade
- [x] Auditar todos os componentes e páginas para identificar problemas de responsividade
- [x] Corrigir responsividade do layout principal e menu lateral (VipLayout)
- [x] Corrigir responsividade do Dashboard (grelhas, tabelas, cabeçalho)
- [x] Corrigir responsividade das páginas de análise (Clientes, Faturamento, Relatórios)
- [x] Corrigir responsividade das páginas de gestão (Colaboradores, Comissões, Serviços, Calendário)
- [x] Corrigir responsividade das páginas de configuração e Ranking de Rede
- [x] Garantir compatibilidade cross-browser (Chrome, Firefox, Safari, Edge)

## Auditoria de Integridade de Dados por Unidade
- [ ] Auditar todos os endpoints tRPC para verificar filtro de orgId
- [ ] Auditar todas as funções db.ts para verificar filtro de orgId
- [ ] Auditar todas as páginas frontend para verificar que passam orgId
- [ ] Corrigir endpoints/funções que não filtram por orgId correctamente

## Novas Funcionalidades (Mar 2026)
- [ ] Filtro de período personalizado no Dashboard (padrão = mês actual)
- [ ] Filtro de período personalizado no Ranking de Rede
- [ ] Exportação Excel no Dashboard
- [ ] Exportação Excel no Ranking de Rede
- [ ] Exportação PDF no Dashboard
- [ ] Exportação PDF no Ranking de Rede
- [ ] Schema da tabela metas no drizzle/schema.ts
- [ ] Endpoints tRPC para CRUD de metas
- [ ] Página de Metas no frontend com criação/edição por unidade
- [ ] Notificações automáticas quando meta é atingida ou ficou abaixo
- [ ] Indicador de meta no Ranking de Rede (barra de progresso)

## Gráfico Comparativo Mensal no Dashboard
- [x] Endpoint getFaturamentoMensal6Meses no db.ts
- [x] Endpoint tRPC dashboard.faturamentoMensal6Meses no routers.ts
- [x] Gráfico de barras agrupadas (Faturamento + Atendimentos + Ticket Médio) no Dashboard

## Raio X — Clientes
- [x] Funções backend getRaioXClientes (sinais, saúde, distribuições, novos, gráfico mensal)
- [x] Endpoint tRPC clientes.raioX no routers.ts
- [x] Página RaioXClientes.tsx com todas as secções visuais
- [x] Rota /raio-x-clientes e item de menu abaixo de Clientes
- [x] Teste vitest clientes.raioX UNAUTHORIZED (29 testes passando)

## Ranking de Rede — Mascaramento de Dados por Unidade
- [x] Quando logado numa unidade específica: mascarar faturamento, fat./dia, atendimentos, clientes e serviços das outras unidades
- [x] Mostrar apenas nome e posição no ranking para as outras unidades (ticket médio visível para todos)
- [x] KPIs do topo: mostrar apenas dados da unidade própria (excepto ticket médio da rede)
- [x] Gráfico de barras: barras das outras unidades quase invisíveis; tooltip mostra "Dado restrito"
- [x] Aviso visual (banner amarelo) a explicar o modo restrito
- [x] Linha da unidade própria destacada com borda verde e badge "Sua unidade"
- [x] Quando "todas as unidades" seleccionado: comportamento actual mantido

## Sincronização — Correção de Upsert e Alcance Histórico
- [x] Diagnosticado: getDateRange() buscava apenas 30 dias — corrigido para 395 dias (13 meses)
- [x] Upsert já estava correcto (delete+insert por período e orgId, sem apagar dados de outros períodos)
- [x] Novo modo "Importar Histórico Completo" busca desde 2020-01-01 até hoje
- [x] Endpoint triggerFullHistorySync (todas as unidades) e triggerFullHistoryOrgSync (por unidade)
- [x] Botão "Importar Histórico Completo" adicionado na página de Sincronização
- [x] Sincronização histórica executa sequencialmente (não paralela) para não sobrecarregar a API
- [x] CORRIGIDO: timeout de 30s aumentado para 120s na chamada à API externa
- [x] CORRIGIDO: importação histórica agora usa syncVendasChunked (blocos mensais) em vez de uma única chamada com 6 anos de dados
- [x] Cada bloco mensal é processado individualmente com pausa de 500ms entre blocos

## Histórico Completo — Data de Início 2014
- [x] Alterada data de início de 2020-01-01 para 2014-01-01 no autoSync.ts
- [x] Recalcular primeiraVenda via SQL já implementado (executado após importação)

## Clientes Novos — Corrigir Lógica
- [x] Investigado: API não retorna data de cadastro; sistema externo conta novos cadastros
- [x] Corrigida primeiraVenda: calculada do histórico completo em vez do período sincronizado
- [x] Histórico de Joinville importado desde 2018 (máximo disponível na API)
- [ ] Pendente: integrar endpoint de cadastro de clientes quando disponível

## Sincronização — Alcance Auto-Sync para 2 Dias
- [x] Alterado getDateRange: retorna apenas os últimos 2 dias (era 395 dias / 13 meses)

## Sincronização — Indicador de Estado Preso em 'Em Execução'
- [x] Causa: syncOneUnitByIdFull e syncOneUnitById não geriam isJobRunning
- [x] Corrigido: ambas as funções agora definem isJobRunning=true no início e false no finally
- [x] Corrigido: syncOneUnitById agora verifica isJobRunning antes de iniciar (evita jobs paralelos)

## Date Picker Visual
- [x] Criado componente DateRangePicker reutilizável com calendário popup (shadcn/ui Calendar + Popover)
- [x] Substituir selectores de data no Dashboard
- [x] Substituir selectores de data no Ranking de Rede
- [x] Substituir selectores de data no Faturamento (+ opção Personalizado adicionada)
- [x] Substituir selectores de data no Raio X Clientes
- [x] Substituir selectores de data na Sincronização
- [x] Dashboard Mensal, Relatórios e Metas: não tinham inputs de data nativos (usam Select de período)

## Extras — Corrigir Lógica de Classificação
- [x] Analisados todos os produtos do período: 25 produtos distintos classificados
- [x] SERVICOS_BASE_PATTERN corrigido: Corte+Barba+Combo+Camuflagem+Lavação (removidos Pezinho, Sobrancelha, Depilação, Acabamento)
- [x] _SERVICOS_BASE_REDE corrigido com a mesma lógica
- [x] Extras Joinville 01/03-26/03: 19 → 170 (sistema externo mostra 163; diferença de 7 = Depilação Nariz+Orelha no mesmo atendimento conta como 2 no nosso banco)
- [x] Confirmado: manter contagem por linhas (não deduplicar por vendaId+produto)

## Faturamento — Excluir Registros com Produto Vazio
- [x] Adicionado ne(vendasApiRaw.produto, '') em todos os 17 blocos de conditions do db.ts
- [x] Validado: total Joinville 01/03-26/03 = R$ 68.456,45 (era R$ 71.445,45) — correcto!

## Faturamento — Usar valorLiquido em vez de valorBruto
- [x] Substituir SUM(valorBruto) por SUM(valorLiquido) em todos os cálculos de faturamento no db.ts (30 ocorrências)
- [x] Substituir SUM(valorBruto) por SUM(valorLiquido) no cálculo de ticket médio
- [x] Substituir SUM(valorBruto) por SUM(valorLiquido) no cálculo de extras (valor)
- [x] Substituir SUM(valorBruto) por SUM(valorLiquido) no ordenamento (ORDER BY) do ranking
- [x] routers.ts não tinha cálculos directos com valorBruto (confirmado)
- [x] Frontend Faturamento.tsx: lista de vendas agora usa valorLiquido
- [x] Mantido: faturamentoBruto nas Comissões continua usando valorBruto (campo de comparação)

## Sincronização — Desactivar Auto-Sync ao Arrancar
- [x] Removida execução automática ao arrancar o servidor (runAutoSync no startAutoSyncScheduler)
- [x] Ajustado horário do scheduler para 08:00 BRT (11:00 UTC)
- [x] Frontend não tinha chamadas automáticas ao carregar páginas (confirmado)
- [x] Apenas: agendamento diário 08:00 BRT + botões manuais na página de Sincronização

## Dashboard — Card de Posição no Ranking
- [x] Card clicavel que navega para /ranking-rede
- [x] Quando unidade seleccionada: mostra posição (1º/2º/3º com emoji, restantes com círculo), total de unidades e faturamento do período
- [x] Quando "Todas as Unidades": mostra total de unidades activas e convite a seleccionar unidade
- [x] Skeleton de loading durante a query
- [x] Hover com destaque de borda e fundo

## Metas — Filtro por Unidade
- [x] Gestor vê e cria metas apenas para a sua unidade activa
- [x] Admin vê e gere metas de todas as unidades
- [x] Modal de criação: gestor vê unidade pré-seleccionada (não editavel); admin tem dropdown completo
- [x] Secção "Unidades sem meta" visível apenas para admin
- [x] Subtítulo dinâmico conforme contexto (admin vs gestor)

## Validação e Reforço — Importação Histórica Completa (todas as unidades)

- [ ] Adicionar pausa entre unidades (3s) para não sobrecarregar a API
- [ ] Adicionar retry automático (2 tentativas) por bloco mensal com erro de rede
- [ ] Persistir progresso no banco (sync_log) para retomar após reinício
- [ ] Mostrar bloco mensal actual em tempo real no card de cada unidade
- [ ] Notificar owner ao concluir a importação histórica completa
- [ ] Validar que isJobRunning não bloqueia a sincronização automática diária durante histórico
