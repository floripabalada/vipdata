CREATE TABLE `audit_log` (
	`id` int AUTO_INCREMENT NOT NULL,
	`actorUserId` int,
	`action` varchar(100) NOT NULL,
	`entity` varchar(100) NOT NULL,
	`entityId` varchar(100),
	`orgId` int,
	`unitId` int,
	`diff` json,
	`meta` json,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `audit_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `clientes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nome` varchar(255) NOT NULL,
	`telefone` varchar(20),
	`email` varchar(320),
	`orgId` int,
	`unitId` int,
	`primeiraVisita` date,
	`ultimaVisita` date,
	`totalVisitas` int DEFAULT 0,
	`totalGasto` decimal(12,2) DEFAULT '0',
	`status` enum('ativo','em_risco','perdido','novo') NOT NULL DEFAULT 'novo',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `clientes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `colaboradores` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nome` varchar(255) NOT NULL,
	`tipo` enum('barbeiro','recepcao','gerente') NOT NULL DEFAULT 'barbeiro',
	`unitId` int,
	`orgId` int,
	`ativo` boolean NOT NULL DEFAULT true,
	`email` varchar(320),
	`telefone` varchar(20),
	`dataAdmissao` date,
	`fotoUrl` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `colaboradores_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `comissoes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`colaboradorId` int NOT NULL,
	`orgId` int,
	`unitId` int,
	`periodo` varchar(7) NOT NULL,
	`faturamentoBruto` decimal(12,2) DEFAULT '0',
	`valorComissao` decimal(12,2) DEFAULT '0',
	`bonus` decimal(12,2) DEFAULT '0',
	`status` enum('pendente','aprovado','pago') NOT NULL DEFAULT 'pendente',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `comissoes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `feriados` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nome` varchar(255) NOT NULL,
	`data` date NOT NULL,
	`tipo` enum('nacional','estadual','municipal','customizado') NOT NULL DEFAULT 'nacional',
	`orgId` int,
	`unitId` int,
	`recorrente` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `feriados_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `folgas` (
	`id` int AUTO_INCREMENT NOT NULL,
	`colaboradorId` int NOT NULL,
	`data` date NOT NULL,
	`tipo` enum('folga_fixa','folga_avulsa','ferias','falta') NOT NULL DEFAULT 'folga_avulsa',
	`observacao` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `folgas_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `orgs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nome` varchar(255) NOT NULL,
	`status` enum('active','inactive') NOT NULL DEFAULT 'active',
	`tenantKey` varchar(100),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `orgs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `regras_comissao` (
	`id` int AUTO_INCREMENT NOT NULL,
	`colaboradorId` int NOT NULL,
	`orgId` int,
	`unitId` int,
	`tipoCalculo` enum('percentual','fixo','escalonado') NOT NULL DEFAULT 'percentual',
	`percentual` decimal(5,2),
	`valorFixo` decimal(10,2),
	`metaMinima` decimal(10,2),
	`ativo` boolean NOT NULL DEFAULT true,
	`descricao` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `regras_comissao_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `relatorios_semanais` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int,
	`unitId` int,
	`semanaInicio` date NOT NULL,
	`semanaFim` date NOT NULL,
	`faturamentoTotal` decimal(12,2) DEFAULT '0',
	`atendimentosTotal` int DEFAULT 0,
	`clientesNovos` int DEFAULT 0,
	`ticketMedio` decimal(10,2) DEFAULT '0',
	`comentarios` text,
	`dadosJson` json,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `relatorios_semanais_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `servicos` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nome` varchar(255) NOT NULL,
	`categoria` varchar(100),
	`preco` decimal(10,2) NOT NULL,
	`duracaoMinutos` int DEFAULT 30,
	`ativo` boolean NOT NULL DEFAULT true,
	`orgId` int,
	`unitId` int,
	`descricao` text,
	`isExtra` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `servicos_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `units` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nome` varchar(255) NOT NULL,
	`orgId` int NOT NULL,
	`status` enum('active','inactive') NOT NULL DEFAULT 'active',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `units_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `user_profiles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`displayName` varchar(255) NOT NULL,
	`roleBase` enum('master','org_admin','unit_manager','team_lead','colaborador') NOT NULL DEFAULT 'colaborador',
	`orgId` int,
	`unitId` int,
	`colaboradorId` int,
	`loginAlias` varchar(100),
	`isActive` boolean NOT NULL DEFAULT true,
	`preferredLanguage` varchar(10) DEFAULT 'pt-BR',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `user_profiles_id` PRIMARY KEY(`id`),
	CONSTRAINT `user_profiles_userId_unique` UNIQUE(`userId`)
);
--> statement-breakpoint
CREATE TABLE `vendas` (
	`id` int AUTO_INCREMENT NOT NULL,
	`clienteId` int,
	`colaboradorId` int,
	`servicoId` int,
	`orgId` int,
	`unitId` int,
	`valor` decimal(10,2) NOT NULL,
	`dataVenda` date NOT NULL,
	`isExtra` boolean NOT NULL DEFAULT false,
	`observacao` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `vendas_id` PRIMARY KEY(`id`)
);
