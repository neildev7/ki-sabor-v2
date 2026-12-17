CREATE TABLE operation_schedule(
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 channel ENUM('QR','PICKUP','DELIVERY') NOT NULL,
 day_of_week TINYINT UNSIGNED NOT NULL,
 open_time TIME NOT NULL,
 close_time TIME NOT NULL,
 active TINYINT(1) NOT NULL DEFAULT 1,
 CONSTRAINT chk_schedule_day CHECK(day_of_week<=6),
 INDEX(channel,day_of_week,active)
) ENGINE=InnoDB;
