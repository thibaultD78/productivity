CREATE TABLE IF NOT EXISTS `tasks` (
    `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
    `title` VARCHAR(255) NOT NULL,
    `period` VARCHAR(50) NOT NULL, -- 'quotidien', 'hebdo', 'mensuel', 'annuel', 'ponctuel'
    `done` BOOLEAN NOT NULL DEFAULT FALSE,
    `time_in_minutes` INT NOT NULL DEFAULT 0,
    `date` DATE NOT NULL,          -- La date du jour pour l'historique et le calendrier
    INDEX (`date`),                -- Index pour accélérer les recherches par jour
    INDEX (`period`)               -- Index pour filtrer rapidement par récurrence
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;