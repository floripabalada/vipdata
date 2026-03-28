CREATE TABLE `metas` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orgId` int NOT NULL,
	`periodo` varchar(7) NOT NULL,
	`metaFaturamento` decimal(12,2) NOT NULL,
	`alertaAbaixoPercent` int DEFAULT 80,
	`notificacaoEnviada` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `metas_id` PRIMARY KEY(`id`)
);
