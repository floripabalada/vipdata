CREATE TABLE `dimensao_clientes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`clienteId` varchar(100) NOT NULL,
	`clienteNome` varchar(255),
	`telefone` varchar(30),
	`orgId` int,
	`unitId` int,
	`primeiraVenda` timestamp,
	`ultimaVenda` timestamp,
	`totalVisitas` int DEFAULT 0,
	`totalGasto` decimal(12,2) DEFAULT '0',
	`ativo` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `dimensao_clientes_id` PRIMARY KEY(`id`),
	CONSTRAINT `dimensao_clientes_clienteId_unique` UNIQUE(`clienteId`)
);
--> statement-breakpoint
CREATE TABLE `dimensao_colaboradores` (
	`id` int AUTO_INCREMENT NOT NULL,
	`colaboradorId` varchar(100) NOT NULL,
	`colaboradorNome` varchar(255),
	`tipoColaborador` enum('barbeiro','recepcao','nenhum') NOT NULL DEFAULT 'nenhum',
	`orgId` int,
	`unitId` int,
	`ativo` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `dimensao_colaboradores_id` PRIMARY KEY(`id`),
	CONSTRAINT `dimensao_colaboradores_colaboradorId_unique` UNIQUE(`colaboradorId`)
);
--> statement-breakpoint
CREATE TABLE `dimensao_produtos` (
	`id` int AUTO_INCREMENT NOT NULL,
	`produto` varchar(255) NOT NULL,
	`orgId` int,
	`unitId` int,
	`totalVendas` int DEFAULT 0,
	`totalFaturamento` decimal(12,2) DEFAULT '0',
	`ativo` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `dimensao_produtos_id` PRIMARY KEY(`id`),
	CONSTRAINT `dimensao_produtos_produto_unique` UNIQUE(`produto`)
);
--> statement-breakpoint
CREATE TABLE `sync_log` (
	`id` int AUTO_INCREMENT NOT NULL,
	`mode` enum('audit','execute') NOT NULL,
	`status` enum('success','error','partial') NOT NULL DEFAULT 'success',
	`periodoInicio` date NOT NULL,
	`periodoFim` date NOT NULL,
	`fetchedCount` int DEFAULT 0,
	`insertedCount` int DEFAULT 0,
	`deletedCount` int DEFAULT 0,
	`netChange` int DEFAULT 0,
	`errorMessage` text,
	`sourceRunId` varchar(64),
	`durationMs` int,
	`userId` int,
	`orgId` int,
	`unitId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `sync_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `vendas_api_raw` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sourceRunId` varchar(64),
	`vendaId` varchar(100) NOT NULL,
	`vendaDataText` varchar(50),
	`vendaDataTs` timestamp,
	`produto` varchar(255),
	`valorBruto` decimal(12,2),
	`valorLiquido` decimal(12,2),
	`formaPagamento` varchar(100),
	`convenio` varchar(100),
	`colaboradorId` varchar(100),
	`colaborador` varchar(255),
	`colaboradorNome` varchar(255),
	`caixaId` varchar(100),
	`caixaNome` varchar(255),
	`clienteId` varchar(100),
	`clienteNome` varchar(255),
	`telefone` varchar(30),
	`orgId` int,
	`unitId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `vendas_api_raw_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `vendas_api_raw_tmp` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sourceRunId` varchar(64),
	`vendaId` varchar(100) NOT NULL,
	`vendaDataText` varchar(50),
	`vendaDataTs` timestamp,
	`produto` varchar(255),
	`valorBruto` decimal(12,2),
	`valorLiquido` decimal(12,2),
	`formaPagamento` varchar(100),
	`convenio` varchar(100),
	`colaboradorId` varchar(100),
	`colaborador` varchar(255),
	`colaboradorNome` varchar(255),
	`caixaId` varchar(100),
	`caixaNome` varchar(255),
	`clienteId` varchar(100),
	`clienteNome` varchar(255),
	`telefone` varchar(30),
	`orgId` int,
	`unitId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `vendas_api_raw_tmp_id` PRIMARY KEY(`id`)
);
