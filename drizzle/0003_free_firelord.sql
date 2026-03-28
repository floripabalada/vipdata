CREATE TABLE `user_orgs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`orgId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `user_orgs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `orgs` ADD `apiUnidadeId` varchar(50);--> statement-breakpoint
ALTER TABLE `orgs` ADD `apiHash` varchar(200);--> statement-breakpoint
ALTER TABLE `users` ADD `passwordHash` varchar(255);--> statement-breakpoint
ALTER TABLE `users` ADD `isActive` boolean DEFAULT true NOT NULL;