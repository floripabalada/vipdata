ALTER TABLE `dimensao_clientes` DROP INDEX `dimensao_clientes_clienteId_unique`;--> statement-breakpoint
ALTER TABLE `dimensao_clientes` ADD CONSTRAINT `uq_cliente_org` UNIQUE(`clienteId`,`orgId`);