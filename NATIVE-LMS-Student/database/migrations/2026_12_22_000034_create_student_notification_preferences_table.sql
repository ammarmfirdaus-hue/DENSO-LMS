-- Creates student notification preference toggles table used by the Student portal.
CREATE TABLE IF NOT EXISTS student_notification_preferences (
  student_id INT(11) NOT NULL,
  notif_course TINYINT(1) NOT NULL DEFAULT 1,
  notif_remind TINYINT(1) NOT NULL DEFAULT 1,
  notif_quiz TINYINT(1) NOT NULL DEFAULT 1,
  notif_system TINYINT(1) NOT NULL DEFAULT 1,
  notif_forum TINYINT(1) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

