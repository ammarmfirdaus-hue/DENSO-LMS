/*M!999999\- enable the sandbox mode */ 
-- MariaDB dump 10.20-11.8.9-MariaDB, for debian-linux-gnu (x86_64)
--
-- Host: 127.0.0.1    Database: dls_student
-- ------------------------------------------------------
-- Server version	11.8.9-MariaDB-4 from Debian

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*M!100616 SET @OLD_NOTE_VERBOSITY=@@NOTE_VERBOSITY, NOTE_VERBOSITY=0 */;

--
-- Table structure for table `activity_logs`
--

DROP TABLE IF EXISTS `activity_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `activity_logs` (
  `activity_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `student_id` bigint(20) unsigned DEFAULT NULL,
  `activity_type` varchar(50) NOT NULL,
  `description` varchar(500) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`activity_id`),
  KEY `fk_student_activity` (`student_id`),
  KEY `idx_student_activity_logs_created_type` (`created_at`,`activity_type`),
  CONSTRAINT `fk_student_activity` FOREIGN KEY (`student_id`) REFERENCES `student_accounts` (`student_id`)
) ENGINE=InnoDB AUTO_INCREMENT=29 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `activity_logs`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `activity_logs` WRITE;
/*!40000 ALTER TABLE `activity_logs` DISABLE KEYS */;
INSERT INTO `activity_logs` VALUES
(19,41,'course_completed','Dina Rahmawati menyelesaikan modul Keselamatan Kerja Manufaktur & LOTO.','2026-12-08 15:16:18'),
(20,42,'course_completed','Bima Prasetyo menyelesaikan modul Keselamatan Kerja Manufaktur & LOTO.','2026-12-07 15:16:18'),
(21,43,'course_completed','Sari Wulandari menyelesaikan modul Keselamatan Kerja Manufaktur & LOTO.','2026-12-06 15:16:18'),
(22,44,'course_completed','Rizky Ramadhan menyelesaikan modul Keselamatan Kerja Manufaktur & LOTO.','2026-12-05 15:16:18'),
(23,45,'course_completed','Nadia Putri menyelesaikan modul Keselamatan Kerja Manufaktur & LOTO.','2026-12-04 15:16:18'),
(24,46,'course_completed','Ilham Saputra menyelesaikan modul Keselamatan Kerja Manufaktur & LOTO.','2026-12-03 15:16:18'),
(25,47,'course_completed','Putri Maharani menyelesaikan modul Keselamatan Kerja Manufaktur & LOTO.','2026-12-02 15:16:18'),
(26,48,'course_completed','Arif Hidayat menyelesaikan modul Keselamatan Kerja Manufaktur & LOTO.','2026-12-01 15:16:18'),
(27,49,'course_completed','Lina Marlina menyelesaikan modul Keselamatan Kerja Manufaktur & LOTO.','2026-11-30 15:16:18'),
(28,50,'course_completed','Yoga Mahendra menyelesaikan modul Keselamatan Kerja Manufaktur & LOTO.','2026-11-29 15:16:18');
/*!40000 ALTER TABLE `activity_logs` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `course_enrollment_requests`
--

DROP TABLE IF EXISTS `course_enrollment_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `course_enrollment_requests` (
  `request_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `student_id` bigint(20) unsigned NOT NULL,
  `course_id` bigint(20) unsigned NOT NULL,
  `request_type` enum('student_request','teacher_recommendation') NOT NULL,
  `requested_by_npk` varchar(50) NOT NULL,
  `requested_by_role` enum('student','teacher') NOT NULL,
  `request_note` varchar(1000) DEFAULT NULL,
  `status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `decision_by_npk` varchar(50) DEFAULT NULL,
  `decision_note` varchar(1000) DEFAULT NULL,
  `requested_at` datetime NOT NULL DEFAULT current_timestamp(),
  `decided_at` datetime DEFAULT NULL,
  `pending_key` varchar(50) GENERATED ALWAYS AS (case when `status` = 'pending' then concat(`student_id`,':',`course_id`) else NULL end) STORED,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`request_id`),
  UNIQUE KEY `uq_enrollment_request_pending` (`pending_key`),
  KEY `idx_enrollment_requests_status_requested` (`status`,`requested_at`),
  KEY `idx_enrollment_requests_student_course` (`student_id`,`course_id`,`request_id`),
  KEY `idx_enrollment_requests_requester` (`requested_by_npk`,`request_type`,`request_id`),
  KEY `fk_enrollment_request_course` (`course_id`),
  CONSTRAINT `fk_enrollment_request_course` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`),
  CONSTRAINT `fk_enrollment_request_student` FOREIGN KEY (`student_id`) REFERENCES `student_accounts` (`student_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `course_enrollment_requests`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `course_enrollment_requests` WRITE;
/*!40000 ALTER TABLE `course_enrollment_requests` DISABLE KEYS */;
/*!40000 ALTER TABLE `course_enrollment_requests` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `course_enrollments`
--

DROP TABLE IF EXISTS `course_enrollments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `course_enrollments` (
  `enrollment_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `student_id` bigint(20) unsigned NOT NULL,
  `course_id` bigint(20) unsigned NOT NULL,
  `progress` tinyint(3) unsigned NOT NULL DEFAULT 0,
  `score` decimal(5,2) DEFAULT NULL,
  `quiz_score` decimal(5,2) DEFAULT NULL,
  `grade_feedback` text DEFAULT NULL,
  `graded_at` datetime DEFAULT NULL,
  `enrollment_status` enum('active','completed','dropped') NOT NULL DEFAULT 'active',
  `completed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`enrollment_id`),
  UNIQUE KEY `uq_student_course` (`student_id`,`course_id`),
  KEY `fk_enroll_course` (`course_id`),
  KEY `idx_course_enrollments_status_updated` (`enrollment_status`,`updated_at`),
  CONSTRAINT `fk_enroll_course` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`),
  CONSTRAINT `fk_enroll_student` FOREIGN KEY (`student_id`) REFERENCES `student_accounts` (`student_id`),
  CONSTRAINT `ck_course_enrollments_quiz_score` CHECK (`quiz_score` is null or `quiz_score` >= 0 and `quiz_score` <= 100)
) ENGINE=InnoDB AUTO_INCREMENT=10502 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `course_enrollments`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `course_enrollments` WRITE;
/*!40000 ALTER TABLE `course_enrollments` DISABLE KEYS */;
INSERT INTO `course_enrollments` VALUES
(509,41,91356,100,80.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(510,41,91357,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(511,41,91358,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(512,41,91360,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(513,41,91362,100,84.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(514,41,91364,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(515,41,91365,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(516,41,91366,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(517,41,91368,100,88.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(518,41,91369,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(519,41,91370,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(520,41,91373,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(521,41,91374,100,92.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(522,42,91356,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(523,42,91357,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(524,42,91358,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(525,42,91360,100,84.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(526,42,91361,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(527,42,91362,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(528,42,91363,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(529,42,91364,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(530,42,91365,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(531,42,91366,40,88.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(532,42,91368,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(533,42,91369,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(534,42,91370,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(535,42,91372,40,96.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(536,42,91373,0,92.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(537,42,91374,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(538,43,91356,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(539,43,91357,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(540,43,91358,100,84.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(541,43,91359,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(542,43,91360,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(543,43,91361,0,96.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(544,43,91362,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(545,43,91363,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(546,43,91364,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(547,43,91365,0,88.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(548,43,91366,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(549,43,91368,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(550,43,91369,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(551,43,91370,0,92.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(552,43,91371,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(553,43,91372,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(554,43,91373,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(555,43,91374,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(556,44,91356,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(557,44,91357,100,84.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(558,44,91358,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(559,44,91360,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(560,44,91362,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(561,44,91364,100,88.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(562,44,91365,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(563,44,91366,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(564,44,91368,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(565,44,91369,100,92.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(566,44,91370,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(567,44,91373,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(568,44,91374,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(569,45,91356,100,84.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(570,45,91357,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(571,45,91358,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(572,45,91360,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(573,45,91362,100,88.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(574,45,91364,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(575,45,91365,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(576,45,91366,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(577,45,91367,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(578,45,91368,80,92.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(579,45,91369,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(580,45,91370,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(581,45,91373,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(582,45,91374,80,96.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(583,46,91356,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(584,46,91357,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(585,46,91358,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(586,46,91359,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(587,46,91360,80,88.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(588,46,91362,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(589,46,91364,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(590,46,91365,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(591,46,91366,80,92.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(592,46,91368,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(593,46,91369,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(594,46,91370,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(595,46,91371,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(596,46,91373,40,96.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(597,46,91374,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(598,47,91356,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(599,47,91357,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(600,47,91358,100,88.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(601,47,91360,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(602,47,91361,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(603,47,91362,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(604,47,91363,100,82.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(605,47,91364,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(606,47,91365,40,92.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(607,47,91366,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(608,47,91368,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(609,47,91369,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(610,47,91370,40,96.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(611,47,91372,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(612,47,91373,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(613,47,91374,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(614,48,91356,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(615,48,91357,100,88.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(616,48,91358,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(617,48,91360,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(618,48,91362,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(619,48,91364,100,92.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(620,48,91365,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(621,48,91366,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(622,48,91367,0,82.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(623,48,91368,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(624,48,91369,80,96.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(625,48,91370,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(626,48,91373,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(627,48,91374,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(628,48,91375,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(629,49,91356,100,88.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(630,49,91357,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(631,49,91358,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(632,49,91360,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(633,49,91362,100,92.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(634,49,91364,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(635,49,91365,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(636,49,91366,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(637,49,91368,100,96.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(638,49,91369,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(639,49,91370,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(640,49,91373,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(641,49,91374,100,82.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(642,50,91356,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(643,50,91357,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(644,50,91358,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(645,50,91359,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(646,50,91360,80,92.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(647,50,91362,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(648,50,91364,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(649,50,91365,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(650,50,91366,80,96.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(651,50,91368,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(652,50,91369,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(653,50,91370,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(654,50,91371,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(655,50,91373,40,82.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(656,50,91374,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(657,51,91356,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(658,51,91357,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(659,51,91358,100,92.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(660,51,91360,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(661,51,91362,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(662,51,91364,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(663,51,91365,100,96.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(664,51,91366,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(665,51,91367,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(666,51,91368,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(667,51,91369,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(668,51,91370,80,82.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(669,51,91373,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(670,51,91374,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(671,51,91375,100,86.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(672,52,91356,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(673,52,91357,100,92.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(674,52,91358,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(675,52,91360,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(676,52,91362,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(677,52,91364,100,96.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(678,52,91365,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(679,52,91366,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(680,52,91368,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(681,52,91369,100,82.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(682,52,91370,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(683,52,91373,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(684,52,91374,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(685,53,91356,100,92.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(686,53,91357,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(687,53,91358,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(688,53,91359,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(689,53,91360,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(690,53,91361,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(691,53,91362,40,96.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(692,53,91363,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(693,53,91364,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(694,53,91365,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(695,53,91366,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(696,53,91368,0,82.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(697,53,91369,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(698,53,91370,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(699,53,91371,40,90.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(700,53,91373,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(701,53,91374,100,86.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(702,54,91356,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(703,54,91357,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(704,54,91358,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(705,54,91360,100,96.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(706,54,91361,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(707,54,91362,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(708,54,91363,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(709,54,91364,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(710,54,91365,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(711,54,91366,40,82.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(712,54,91368,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(713,54,91369,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(714,54,91370,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(715,54,91372,40,90.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(716,54,91373,0,86.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(717,54,91374,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(718,55,91356,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(719,55,91357,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(720,55,91358,100,96.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(721,55,91360,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(722,55,91362,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(723,55,91364,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(724,55,91365,100,82.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(725,55,91366,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(726,55,91368,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(727,55,91369,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(728,55,91370,100,86.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(729,55,91373,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(730,55,91374,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(731,56,91356,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(732,56,91357,100,96.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(733,56,91358,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(734,56,91360,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(735,56,91362,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(736,56,91364,100,82.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(737,56,91365,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(738,56,91366,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(739,56,91368,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(740,56,91369,100,86.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(741,56,91370,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(742,56,91373,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(743,56,91374,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(744,56,91375,100,90.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(745,57,91356,100,96.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(746,57,91357,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(747,57,91358,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(748,57,91360,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(749,57,91362,100,82.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(750,57,91364,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(751,57,91365,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(752,57,91366,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(753,57,91367,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(754,57,91368,80,86.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(755,57,91369,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(756,57,91370,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(757,57,91373,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(758,57,91374,80,90.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(759,58,91356,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(760,58,91357,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(761,58,91358,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(762,58,91360,100,82.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(763,58,91362,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(764,58,91364,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(765,58,91365,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(766,58,91366,100,86.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(767,58,91368,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(768,58,91369,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(769,58,91370,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(770,58,91373,100,90.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(771,58,91374,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(772,59,91356,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(773,59,91357,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(774,59,91358,100,82.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(775,59,91359,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(776,59,91360,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(777,59,91362,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(778,59,91364,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(779,59,91365,80,86.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(780,59,91366,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(781,59,91368,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(782,59,91369,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(783,59,91370,80,90.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(784,59,91371,40,94.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(785,59,91373,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(786,59,91374,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(787,60,91356,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(788,60,91357,100,82.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(789,60,91358,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(790,60,91360,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(791,60,91362,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(792,60,91364,100,86.00,75.00,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(793,60,91365,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(794,60,91366,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(795,60,91367,0,94.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(796,60,91368,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(797,60,91369,80,90.00,NULL,'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.','2026-12-07 15:16:18','active',NULL,'2026-12-09 15:16:18','2026-12-09 22:16:20'),
(798,60,91370,40,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(799,60,91373,0,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(800,60,91374,100,NULL,75.00,NULL,NULL,'completed','2026-12-07 15:16:18','2026-12-09 15:16:18','2026-12-09 22:16:20'),
(801,60,91375,80,NULL,NULL,NULL,NULL,'active',NULL,'2026-12-09 15:16:18','2026-12-09 15:16:18');
/*!40000 ALTER TABLE `course_enrollments` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `course_materials`
--

DROP TABLE IF EXISTS `course_materials`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `course_materials` (
  `material_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `source_material_id` bigint(20) DEFAULT NULL,
  `session_id` bigint(20) unsigned NOT NULL,
  `title` varchar(200) NOT NULL,
  `material_type` enum('text','video','pdf','image','link','audio','document') NOT NULL DEFAULT 'text',
  `content` mediumtext DEFAULT NULL,
  `file_path` varchar(500) DEFAULT NULL,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`material_id`),
  UNIQUE KEY `source_material_id` (`source_material_id`),
  KEY `fk_student_material_session` (`session_id`),
  KEY `idx_course_materials_active_type` (`is_active`,`material_type`),
  CONSTRAINT `fk_student_material_session` FOREIGN KEY (`session_id`) REFERENCES `course_sessions` (`session_id`)
) ENGINE=InnoDB AUTO_INCREMENT=413324 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `course_materials`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `course_materials` WRITE;
/*!40000 ALTER TABLE `course_materials` DISABLE KEYS */;
INSERT INTO `course_materials` VALUES
(364824,587,182781,'Materi Bacaan: Lean Six Sigma Yellow Belt: Metodologi DMAIC','text','<h3>Ringkasan Materi: Lean Six Sigma Yellow Belt: Metodologi DMAIC</h3>\n      <p>Pelatihan terstruktur pemecahan masalah kompleks berbasis data melalui 5 fase DMAIC (Define, Measure, Analyze, Improve, Control) untuk menurunkan variasi proses.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Menyusun Project Charter dan SIPOC pada fase Define.</li><li>Melakukan validasi sistem pengukuran (MSA / Gage R&R) pada fase Measure.</li><li>Mengunci hasil perbaikan pada fase Control menggunakan SOP dan SPC.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364825,588,182781,'Pengenalan Lengkap Metodologi Six Sigma DMAIC','video','https://www.youtube.com/watch?v=1I8CiseE3VQ',NULL,2,1,'2026-12-09 22:16:19'),
(364826,589,182781,'Dokumen SOP: Lean Six Sigma Yellow Belt: Metodologi DMAIC','pdf','Dokumen SOP resmi (DX-6SIG-009) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/589/file',3,1,'2026-12-09 22:16:19'),
(364827,590,182782,'Panduan Implementasi: Lean Six Sigma Yellow Belt: Metodologi DMAIC','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Lean Six Sigma Yellow Belt: Metodologi DMAIC</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Definisikan metrik CTQ (Critical to Quality)</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Kumpulkan data baseline yang valid</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Verifikasi akar masalah dengan uji hipotesis</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Implementasikan rencana kontrol jangka panjang</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364828,591,182782,'Checklist Verifikasi Lapangan (DX-6SIG-009)','pdf','Lembar checklist audit & verifikasi lapangan (DX-6SIG-009) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/591/file',2,1,'2026-12-09 22:16:19'),
(364829,627,182785,'Materi Bacaan: Dasar Metrologi, Kalibrasi Alat Ukur & MSA','text','<h3>Ringkasan Materi: Dasar Metrologi, Kalibrasi Alat Ukur & MSA</h3>\n      <p>Tata cara penggunaan, pembacaan, dan pemeliharaan alat ukur presisi (Caliper, Micrometer, Dial Gauge) serta pemahaman status stiker kalibrasi dan Gage R&R.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Memeriksa tanggal jatuh tempo stiker kalibrasi sebelum memakai alat ukur.</li><li>Melakukan zero-setting dan teknik penekanan ratchet stop yang konsisten.</li><li>Menjaga kebersihan dan penyimpanan alat ukur agar akurasi tetap terjaga.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364830,628,182785,'Akurasi Alat Ukur, Kalibrasi & Measurement System Analysis','video','https://www.youtube.com/watch?v=mp_weUOJsQc',NULL,2,1,'2026-12-09 22:16:19'),
(364831,629,182785,'Dokumen SOP: Dasar Metrologi, Kalibrasi Alat Ukur & MSA','pdf','Dokumen SOP resmi (DX-CAL-017) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/629/file',3,1,'2026-12-09 22:16:19'),
(364832,630,182786,'Panduan Implementasi: Dasar Metrologi, Kalibrasi Alat Ukur & MSA','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Dasar Metrologi, Kalibrasi Alat Ukur & MSA</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Cek stiker kalibrasi masih berlaku sebelum pengukuran</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Bersihkan permukaan anvil dan benda kerja dari debu/oli</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Lakukan zero check pada micrometer/caliper</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Simpan kembali di kotak pelindung setelah dipakai</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364833,631,182786,'Checklist Verifikasi Lapangan (DX-CAL-017)','pdf','Lembar checklist audit & verifikasi lapangan (DX-CAL-017) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/631/file',2,1,'2026-12-09 22:16:19'),
(364834,632,182789,'Materi Bacaan: Penanganan Bahan Kimia Berbahaya (B3) & Pemahaman SDS/GHS','text','<h3>Ringkasan Materi: Penanganan Bahan Kimia Berbahaya (B3) & Pemahaman SDS/GHS</h3>\n      <p>Pengenalan simbol bahaya GHS, cara membaca 16 bagian Safety Data Sheet (SDS), penggunaan APD kimia, serta penanganan darurat paparan bahan kimia.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Mengenali 9 piktogram bahaya GHS pada kemasan bahan kimia.</li><li>Menemukan informasi APD dan pertolongan pertama pada dokumen SDS.</li><li>Memastikan wadah sekunder selalu diberi label identitas kimia yang jelas.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364835,633,182789,'Piktogram GHS, Safety Data Sheet (SDS) & Penanganan Kimia','video','https://www.youtube.com/watch?v=n1gWyBOn4OM',NULL,2,1,'2026-12-09 22:16:19'),
(364836,634,182789,'Dokumen SOP: Penanganan Bahan Kimia Berbahaya (B3) & Pemahaman SDS/GHS','pdf','Dokumen SOP resmi (DX-CHEM-018) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/634/file',3,1,'2026-12-09 22:16:19'),
(364837,635,182790,'Panduan Implementasi: Penanganan Bahan Kimia Berbahaya (B3) & Pemahaman SDS/GHS','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Penanganan Bahan Kimia Berbahaya (B3) & Pemahaman SDS/GHS</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Baca ringkasan bahaya di SDS sebelum memakai kimia baru</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Pastikan eyewash & safety shower berfungsi baik dan bebas halangan</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Gunakan sarung tangan nitril/kimia dan pelindung wajah</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Jangan pernah menuang bahan kimia ke botol air minum</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364838,636,182790,'Checklist Verifikasi Lapangan (DX-CHEM-018)','pdf','Lembar checklist audit & verifikasi lapangan (DX-CHEM-018) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/636/file',2,1,'2026-12-09 22:16:19'),
(364839,617,182793,'Materi Bacaan: Ergonomi Industri & Pencegahan Cedera Otot (MSDs)','text','<h3>Ringkasan Materi: Ergonomi Industri & Pencegahan Cedera Otot (MSDs)</h3>\n      <p>Penerapan prinsip ergonomi untuk menyesuaikan stasiun kerja dengan postur tubuh operator guna mencegah gangguan otot rangka (Musculoskeletal Disorders / MSDs).</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Menerapkan teknik angkat beban manual yang benar (tekuk lutut, punggung lurus).</li><li>Mengatur ketinggian meja kerja dan jangkauan komponen di Zona Emas.</li><li>Melakukan peregangan ringan (stretching) sebelum dan di sela shift kerja.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364840,618,182793,'Ergonomi Tempat Kerja & Teknik Angkat Beban Aman','video','https://www.youtube.com/watch?v=W-ILJ6HJHeg',NULL,2,1,'2026-12-09 22:16:19'),
(364841,619,182793,'Dokumen SOP: Ergonomi Industri & Pencegahan Cedera Otot (MSDs)','pdf','Dokumen SOP resmi (DX-ERG-015) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/619/file',3,1,'2026-12-09 22:16:19'),
(364842,620,182794,'Panduan Implementasi: Ergonomi Industri & Pencegahan Cedera Otot (MSDs)','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Ergonomi Industri & Pencegahan Cedera Otot (MSDs)</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Dekatkan beban ke pusat tubuh sebelum mengangkat</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Hindari gerakan memutar pinggang saat membawa beban</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Gunakan alat bantu angkat untuk beban di atas 20 kg</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Ikuti senam peregangan awal shift selama 3 menit</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364843,621,182794,'Checklist Verifikasi Lapangan (DX-ERG-015)','pdf','Lembar checklist audit & verifikasi lapangan (DX-ERG-015) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/621/file',2,1,'2026-12-09 22:16:19'),
(364844,607,182797,'Materi Bacaan: Pengendalian Electrostatic Discharge (ESD) Area Elektronik','text','<h3>Ringkasan Materi: Pengendalian Electrostatic Discharge (ESD) Area Elektronik</h3>\n      <p>Prosedur perlindungan komponen elektronik sensitif (ECU, PCB, sensor) dari kerusakan laten akibat pelepasan muatan elektrostatik sesuai standar ANSI/ESD S20.20.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Menguji kelayakan Wrist Strap dan ESD Footwear setiap awal shift.</li><li>Menjaga zona EPA (ESD Protected Area) bebas dari bahan isolator biasa.</li><li>Menangani PCB dan komponen semikonduktor menggunakan kemasan shielding ESD.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364845,608,182797,'Dasar ESD, Grounding Wrist Strap & EPA Area','video','https://www.youtube.com/watch?v=Ez-7DD9Z_DA',NULL,2,1,'2026-12-09 22:16:19'),
(364846,609,182797,'Dokumen SOP: Pengendalian Electrostatic Discharge (ESD) Area Elektronik','pdf','Dokumen SOP resmi (DX-ESD-013) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/609/file',3,1,'2026-12-09 22:16:19'),
(364847,610,182798,'Panduan Implementasi: Pengendalian Electrostatic Discharge (ESD) Area Elektronik','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Pengendalian Electrostatic Discharge (ESD) Area Elektronik</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Uji wrist strap & sepatu ESD pada ESD Checker sebelum masuk line</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Jauhkan plastik biasa, styrofoam, dan kertas non-ESD dari meja kerja</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Pastikan ionizer menyala dan mengarah ke area perakitan</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Gunakan kantong shielding perak untuk transfer komponen</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364848,611,182798,'Checklist Verifikasi Lapangan (DX-ESD-013)','pdf','Lembar checklist audit & verifikasi lapangan (DX-ESD-013) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/611/file',2,1,'2026-12-09 22:16:19'),
(364849,612,182801,'Materi Bacaan: Tanggap Darurat Kebakaran & Penggunaan APAR (Metode PASS)','text','<h3>Ringkasan Materi: Tanggap Darurat Kebakaran & Penggunaan APAR (Metode PASS)</h3>\n      <p>Kesiapsiagaan menghadapi keadaan darurat kebakaran di pabrik: klasifikasi api (A, B, C, D), pemilihan media APAR yang tepat, metode PASS, dan prosedur evakuasi.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Memilih jenis APAR yang tepat (CO2, Dry Chemical Powder, Foam) sesuai kelas api.</li><li>Mempraktikkan teknik PASS (Pull, Aim, Squeeze, Sweep) secara aman.</li><li>Mengetahui jalur evakuasi, titik kumpul (Assembly Point), dan peran tim ERT.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364850,613,182801,'Pelatihan APAR: Klasifikasi Api & Metode PASS','video','https://www.youtube.com/watch?v=5lqpCsr3kvY',NULL,2,1,'2026-12-09 22:16:19'),
(364851,614,182801,'Dokumen SOP: Tanggap Darurat Kebakaran & Penggunaan APAR (Metode PASS)','pdf','Dokumen SOP resmi (DX-FIRE-014) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/614/file',3,1,'2026-12-09 22:16:19'),
(364852,615,182802,'Panduan Implementasi: Tanggap Darurat Kebakaran & Penggunaan APAR (Metode PASS)','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Tanggap Darurat Kebakaran & Penggunaan APAR (Metode PASS)</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Periksa tekanan jarum APAR berada di zona hijau tiap bulan</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Pastikan akses menuju APAR dan Hydrant tidak terhalang barang</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Gunakan teknik PASS dari jarak aman 2-3 meter searah angin</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Segera menuju Assembly Point saat alarm evakuasi berbunyi</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364853,616,182802,'Checklist Verifikasi Lapangan (DX-FIRE-014)','pdf','Lembar checklist audit & verifikasi lapangan (DX-FIRE-014) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/616/file',2,1,'2026-12-09 22:16:19'),
(364854,572,182805,'Materi Bacaan: Process FMEA (AIAG-VDA) & Mitigasi Risiko Manufaktur','text','<h3>Ringkasan Materi: Process FMEA (AIAG-VDA) & Mitigasi Risiko Manufaktur</h3>\n      <p>Analisis mode kegagalan proses (PFMEA) berbasis standar harmonisasi AIAG-VDA untuk memprioritaskan tindakan pencegahan (Prevention) sebelum cacat mencapai pelanggan.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Menyusun struktur proses, fungsi, dan failure mode secara sistematis.</li><li>Menilai Severity, Occurrence, Detection serta Action Priority (AP).</li><li>Menetapkan Control Plan dan Poka-Yoke dari item prioritas tinggi.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364855,573,182805,'Panduan Step-by-Step Process FMEA (PFMEA)','video','https://www.youtube.com/watch?v=1NGhJSuhA4w',NULL,2,1,'2026-12-09 22:16:19'),
(364856,574,182805,'Dokumen SOP: Process FMEA (AIAG-VDA) & Mitigasi Risiko Manufaktur','pdf','Dokumen SOP resmi (DX-FMEA-006) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/574/file',3,1,'2026-12-09 22:16:19'),
(364857,575,182806,'Panduan Implementasi: Process FMEA (AIAG-VDA) & Mitigasi Risiko Manufaktur','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Process FMEA (AIAG-VDA) & Mitigasi Risiko Manufaktur</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Petakan seluruh langkah proses di PFMEA worksheet</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Tentukan Severity berdasarkan dampak ke customer/plant</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Prioritaskan Prevention Control dibanding Detection</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Tinjau ulang AP setelah implementasi perbaikan</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364858,576,182806,'Checklist Verifikasi Lapangan (DX-FMEA-006)','pdf','Lembar checklist audit & verifikasi lapangan (DX-FMEA-006) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/576/file',2,1,'2026-12-09 22:16:19'),
(364859,602,182809,'Materi Bacaan: Keselamatan Operasi Forklift & Material Handling','text','<h3>Ringkasan Materi: Keselamatan Operasi Forklift & Material Handling</h3>\n      <p>Pelatihan keselamatan operasional forklift dan hand pallet di area gudang dan jalur logistik pabrik untuk mencegah tabrakan, muatan terguling, dan cedera pejalan kaki.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Melakukan P2H (Pemeriksaan & Pemeliharaan Harian) forklift sebelum beroperasi.</li><li>Memahami prinsip Segitiga Stabilitas dan batas kapasitas angkut.</li><li>Menerapkan aturan kecepatan, klakson di persimpangan, dan jalur pejalan kaki.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364860,603,182809,'OSHA Forklift Safety: Segitiga Stabilitas & Blind Spot','video','https://www.youtube.com/watch?v=Kfk5cMTe-vg',NULL,2,1,'2026-12-09 22:16:19'),
(364861,604,182809,'Dokumen SOP: Keselamatan Operasi Forklift & Material Handling','pdf','Dokumen SOP resmi (DX-FORK-012) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/604/file',3,1,'2026-12-09 22:16:19'),
(364862,605,182810,'Panduan Implementasi: Keselamatan Operasi Forklift & Material Handling','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Keselamatan Operasi Forklift & Material Handling</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Cek rem, klakson, lampu rotary, dan tekanan ban/baterai</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Posisikan garpu rendah (10-15 cm) saat berjalan</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Bunyikan klakson di setiap tikungan blind spot</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Pastikan beban tidak menghalangi pandangan depan</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364863,606,182810,'Checklist Verifikasi Lapangan (DX-FORK-012)','pdf','Lembar checklist audit & verifikasi lapangan (DX-FORK-012) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/606/file',2,1,'2026-12-09 22:16:19'),
(364864,597,182813,'Materi Bacaan: Pengelolaan Lingkungan ISO 14001 & Limbah B3','text','<h3>Ringkasan Materi: Pengelolaan Lingkungan ISO 14001 & Limbah B3</h3>\n      <p>Kepatuhan lingkungan kerja sesuai ISO 14001:2015 meliputi pemilahan limbah domestik vs B3, pencegahan tumpahan bahan kimia (spill containment), dan efisiensi energi.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Membedakan tempat sampah organik, anorganik daur ulang, dan limbah B3.</li><li>Menggunakan Spill Kit dengan benar saat terjadi kebocoran oli atau bahan kimia.</li><li>Berpartisipasi aktif dalam penghematan listrik, air, dan udara bertekanan.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364865,598,182813,'Implementasi ISO 14001 & Pemilahan Limbah Industri','video','https://www.youtube.com/watch?v=lOEqli-YV2I',NULL,2,1,'2026-12-09 22:16:19'),
(364866,599,182813,'Dokumen SOP: Pengelolaan Lingkungan ISO 14001 & Limbah B3','pdf','Dokumen SOP resmi (DX-ISO14-011) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/599/file',3,1,'2026-12-09 22:16:19'),
(364867,600,182814,'Panduan Implementasi: Pengelolaan Lingkungan ISO 14001 & Limbah B3','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Pengelolaan Lingkungan ISO 14001 & Limbah B3</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Buang majun terkontaminasi oli ke wadah B3 merah</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Pastikan kemasan bahan kimia memiliki label GHS & MSDS</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Periksa secondary containment drum kimia</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Matikan lampu dan kompresor saat line tidak beroperasi</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364868,601,182814,'Checklist Verifikasi Lapangan (DX-ISO14-011)','pdf','Lembar checklist audit & verifikasi lapangan (DX-ISO14-011) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/601/file',2,1,'2026-12-09 22:16:19'),
(364869,592,182817,'Materi Bacaan: Sistem Manajemen Mutu ISO 9001:2015 & IATF 16949','text','<h3>Ringkasan Materi: Sistem Manajemen Mutu ISO 9001:2015 & IATF 16949</h3>\n      <p>Pemahaman standar manajemen mutu ISO 9001:2015 dan persyaratan spesifik industri otomotif IATF 16949 terkait pengendalian dokumen, traceability, dan audit internal.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Memahami 7 prinsip manajemen mutu dan siklus PDCA berbasis risiko.</li><li>Menjaga ketertelusuran (traceability) lot produksi dan status inspeksi.</li><li>Menyiapkan bukti objektif yang rapi saat audit internal maupun eksternal.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364870,593,182817,'Klausul Inti ISO 9001 & Pendekatan Proses Otomotif','video','https://www.youtube.com/watch?v=aey2c0VsZNc',NULL,2,1,'2026-12-09 22:16:19'),
(364871,594,182817,'Dokumen SOP: Sistem Manajemen Mutu ISO 9001:2015 & IATF 16949','pdf','Dokumen SOP resmi (DX-ISO9-010) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/594/file',3,1,'2026-12-09 22:16:19'),
(364872,595,182818,'Panduan Implementasi: Sistem Manajemen Mutu ISO 9001:2015 & IATF 16949','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Sistem Manajemen Mutu ISO 9001:2015 & IATF 16949</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Gunakan hanya dokumen kerja berstatus Terkendali (Controlled)</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Pastikan label status OK/NG/Hold terpasang jelas</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Catat nomor lot material pada kartu proses</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Tindak lanjuti temuan CAR sebelum tenggat waktu</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364873,596,182818,'Checklist Verifikasi Lapangan (DX-ISO9-010)','pdf','Lembar checklist audit & verifikasi lapangan (DX-ISO9-010) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/596/file',2,1,'2026-12-09 22:16:19'),
(364874,547,182821,'Materi Bacaan: Keselamatan Kerja Manufaktur & LOTO (OSHA 1910.147)','text','<h3>Ringkasan Materi: Keselamatan Kerja Manufaktur & LOTO (OSHA 1910.147)</h3>\n      <p>Standar wajib K3 manufaktur mencakup penggunaan APD, identifikasi sumber energi berbahaya, dan 6 langkah baku Lockout/Tagout (LOTO) sesuai OSHA 1910.147.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Mengidentifikasi 5 jenis energi berbahaya (listrik, pneumatik, hidrolik, termal, gravitasi).</li><li>Melaksanakan 6 langkah isolasi energi LOTO dan verifikasi Zero Energy State.</li><li>Menerapkan inspeksi APD wajib sebelum memasuki lini produksi.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364875,548,182821,'Prosedur Langkah Demi Langkah Lockout / Tagout (LOTO)','video','https://www.youtube.com/watch?v=n1gWyBOn4OM',NULL,2,1,'2026-12-09 22:16:19'),
(364876,549,182821,'Dokumen SOP: Keselamatan Kerja Manufaktur & LOTO (OSHA 1910.147)','pdf','Dokumen SOP resmi (DX-K3-001) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/549/file',3,1,'2026-12-09 22:16:19'),
(364877,550,182822,'Panduan Implementasi: Keselamatan Kerja Manufaktur & LOTO (OSHA 1910.147)','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Keselamatan Kerja Manufaktur & LOTO (OSHA 1910.147)</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Matikan mesin melalui panel kontrol normal</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Isolasi breaker listrik & valve tekanan utama</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Pasang gembok LOTO pribadi & tag identitas</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Uji tombol start untuk memastikan Zero Energy State</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364878,551,182822,'Checklist Verifikasi Lapangan (DX-K3-001)','pdf','Lembar checklist audit & verifikasi lapangan (DX-K3-001) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/551/file',2,1,'2026-12-09 22:16:19'),
(364879,637,182825,'Materi Bacaan: Sistem Kanban, Pull Production & Manajemen Inventori','text','<h3>Ringkasan Materi: Sistem Kanban, Pull Production & Manajemen Inventori</h3>\n      <p>Konsep Just-in-Time (JIT) dan sistem tarik menggunakan kartu Kanban untuk mencegah penumpukan Work-in-Process (WIP) dan menjaga aliran material antar proses.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Membedakan Production Kanban dan Withdrawal Kanban.</li><li>Menghitung kebutuhan jumlah kartu Kanban berdasarkan lead time dan demand.</li><li>Menangani aturan FIFO lane dan eskalasi saat terjadi stockout.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364880,638,182825,'Sistem Tarik (Pull System) & Aliran Kanban Just-in-Time','video','https://www.youtube.com/watch?v=lr7xACh6xvA',NULL,2,1,'2026-12-09 22:16:19'),
(364881,639,182825,'Dokumen SOP: Sistem Kanban, Pull Production & Manajemen Inventori','pdf','Dokumen SOP resmi (DX-KAN-019) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/639/file',3,1,'2026-12-09 22:16:19'),
(364882,640,182826,'Panduan Implementasi: Sistem Kanban, Pull Production & Manajemen Inventori','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Sistem Kanban, Pull Production & Manajemen Inventori</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Produksi hanya dilakukan sesuai kartu Kanban yang tersedia</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Selalu lampirkan kartu Kanban pada setiap kontainer part</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Ambil material dari rak supermarket sesuai aturan FIFO</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Laporkan ke leader jika kartu Kanban hilang atau rusak</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364883,641,182826,'Checklist Verifikasi Lapangan (DX-KAN-019)','pdf','Lembar checklist audit & verifikasi lapangan (DX-KAN-019) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/641/file',2,1,'2026-12-09 22:16:19'),
(364884,642,182829,'Materi Bacaan: Kepemimpinan Lini Produksi, Coaching & Pelaporan Harian','text','<h3>Ringkasan Materi: Kepemimpinan Lini Produksi, Coaching & Pelaporan Harian</h3>\n      <p>Pengembangan kompetensi Line Leader dan Koordinator dalam memimpin briefing pagi (Asaichi), melakukan coaching 4-langkah TWI-JI kepada operator baru, dan eskalasi cepat.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Memimpin Asaichi 5 menit dengan fokus Safety, Quality, Delivery, Cost.</li><li>Menerapkan metode Job Instruction (Prepare, Present, Try Out, Follow Up).</li><li>Mengelola papan SQDCM dan melakukan eskalasi tepat waktu saat terjadi deviasi.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,2,1,'2026-12-09 22:16:19'),
(364885,643,182829,'Komunikasi Efektif, Asaichi Briefing & Coaching Operator','video','https://www.youtube.com/watch?v=ctkjvss98nM',NULL,3,1,'2026-12-09 22:16:19'),
(364886,644,182829,'Dokumen SOP: Kepemimpinan Lini Produksi, Coaching & Pelaporan Harian','pdf','Dokumen SOP resmi (DX-LEAD-020) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/644/file',1,1,'2026-12-09 22:16:19'),
(364887,645,182830,'Panduan Implementasi: Kepemimpinan Lini Produksi, Coaching & Pelaporan Harian','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Kepemimpinan Lini Produksi, Coaching & Pelaporan Harian</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Sampaikan target shift dan isu kualitas kemarin saat Asaichi</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Lakukan observasi kerja standar minimal 1 operator per hari</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Berikan umpan balik spesifik dan konstruktif di tempat kerja</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Update papan SQDCM setiap jam sesuai capaian aktual</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364888,646,182830,'Checklist Verifikasi Lapangan (DX-LEAD-020)','pdf','Lembar checklist audit & verifikasi lapangan (DX-LEAD-020) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/646/file',2,1,'2026-12-09 22:16:19'),
(364889,557,182833,'Materi Bacaan: Lean Manufacturing & Siklus Kaizen PDCA','text','<h3>Ringkasan Materi: Lean Manufacturing & Siklus Kaizen PDCA</h3>\n      <p>Metodologi Lean Manufacturing untuk mengidentifikasi 7+1 pemborosan (Muda), pemetaan Value Stream (VSM), serta eksekusi perbaikan berkelanjutan dengan siklus PDCA.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Mengenali 7+1 jenis pemborosan di lantai produksi dan logistik.</li><li>Menyusun analisis akar masalah menggunakan 5-Why dan Fishbone.</li><li>Menjalankan proyek Kaizen PDCA dan standardisasi hasil perbaikan.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364890,558,182833,'Kaizen, PDCA & Eliminasi Pemborosan (Muda)','video','https://www.youtube.com/watch?v=lr7xACh6xvA',NULL,2,1,'2026-12-09 22:16:19'),
(364891,559,182833,'Dokumen SOP: Lean Manufacturing & Siklus Kaizen PDCA','pdf','Dokumen SOP resmi (DX-LEAN-003) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/559/file',3,1,'2026-12-09 22:16:19'),
(364892,560,182834,'Panduan Implementasi: Lean Manufacturing & Siklus Kaizen PDCA','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Lean Manufacturing & Siklus Kaizen PDCA</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Observasi langsung di Gemba selama 30 menit</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Kelompokkan aktivitas Value-Added vs Non-Value-Added</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Susun hipotesis perbaikan pada tahap Plan</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Validasi hasil sebelum standardisasi (Act)</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364893,561,182834,'Checklist Verifikasi Lapangan (DX-LEAN-003)','pdf','Lembar checklist audit & verifikasi lapangan (DX-LEAN-003) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/561/file',2,1,'2026-12-09 22:16:19'),
(364894,567,182837,'Materi Bacaan: Autonomous Maintenance & Total Productive Maintenance (TPM)','text','<h3>Ringkasan Materi: Autonomous Maintenance & Total Productive Maintenance (TPM)</h3>\n      <p>Penerapan 8 pilar TPM dengan fokus pada Autonomous Maintenance (Jishu Hozen) agar operator mampu mendeteksi keabnormalan mesin sejak dini dan mencegah unplanned breakdown.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Memahami konsep Cleaning with Meaning sebagai langkah awal inspeksi.</li><li>Memasang Fuguai Tag (kartu temuan keabnormalan) pada titik kritis mesin.</li><li>Menyusun standar CIL (Cleaning, Inspection, Lubrication) harian.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364895,568,182837,'7 Langkah Autonomous Maintenance (Jishu Hozen) TPM','video','https://www.youtube.com/watch?v=mUf0sJNZxOQ',NULL,2,1,'2026-12-09 22:16:19'),
(364896,569,182837,'Dokumen SOP: Autonomous Maintenance & Total Productive Maintenance (TPM)','pdf','Dokumen SOP resmi (DX-MNT-005) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/569/file',3,1,'2026-12-09 22:16:19'),
(364897,570,182838,'Panduan Implementasi: Autonomous Maintenance & Total Productive Maintenance (TPM)','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Autonomous Maintenance & Total Productive Maintenance (TPM)</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Periksa level oli hidrolik dan pelumas</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Deteksi suara, getaran, atau suhu abnormal</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Pasang kartu merah/putih pada temuan Fuguai</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Kencangkan baut pengaman yang kendor</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364898,571,182838,'Checklist Verifikasi Lapangan (DX-MNT-005)','pdf','Lembar checklist audit & verifikasi lapangan (DX-MNT-005) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/571/file',2,1,'2026-12-09 22:16:19'),
(364899,562,182841,'Materi Bacaan: Otomasi Industri & Safety Light Curtain (ISO 13849)','text','<h3>Ringkasan Materi: Otomasi Industri & Safety Light Curtain (ISO 13849)</h3>\n      <p>Pelatihan teknis bagi tim Engineering dan Maintenance mengenai arsitektur Safety PLC, sensor optik/induktif, sinyal dual-channel OSSD, dan verifikasi safety light curtain.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Memahami prinsip kerja pemancar/penerima Light Curtain dan sinyal OSSD.</li><li>Menghitung jarak aman pemasangan tirai cahaya berdasarkan waktu henti mesin.</li><li>Melakukan pengujian fungsi interlock sebelum serah terima produksi.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364900,563,182841,'Cara Kerja Safety Light Curtain, Sinyal OSSD & Safety PLC','video','https://www.youtube.com/watch?v=jjiUkTd58Jo',NULL,2,1,'2026-12-09 22:16:19'),
(364901,564,182841,'Dokumen SOP: Otomasi Industri & Safety Light Curtain (ISO 13849)','pdf','Dokumen SOP resmi (DX-PLC-004) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/564/file',3,1,'2026-12-09 22:16:19'),
(364902,565,182842,'Panduan Implementasi: Otomasi Industri & Safety Light Curtain (ISO 13849)','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Otomasi Industri & Safety Light Curtain (ISO 13849)</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Verifikasi dual-channel OSSD pada modul Safety Relay</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Uji test rod pada zona atas, tengah, dan bawah</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Pastikan lampu indikator hijau/merah merespons instan</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Dokumentasikan hasil uji di log maintenance</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364903,566,182842,'Checklist Verifikasi Lapangan (DX-PLC-004)','pdf','Lembar checklist audit & verifikasi lapangan (DX-PLC-004) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/566/file',2,1,'2026-12-09 22:16:19'),
(364904,577,182845,'Materi Bacaan: Poka-Yoke (Error Proofing) di Lini Perakitan','text','<h3>Ringkasan Materi: Poka-Yoke (Error Proofing) di Lini Perakitan</h3>\n      <p>Teknik pencegahan kesalahan manusia (human error) di lini perakitan melalui desain jig asimetris, sensor kehadiran part, dan mekanisme shutdown otomatis.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Membedakan metode Control, Warning, dan Contact Poka-Yoke.</li><li>Mengidentifikasi titik rawan kesalahan pemasangan atau salah komponen.</li><li>Memverifikasi efektivitas Poka-Yoke menggunakan master sample NG setiap awal shift.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364905,578,182845,'Konsep & Contoh Nyata Poka-Yoke Error Proofing','video','https://www.youtube.com/watch?v=hGIRCAVXmKE',NULL,2,1,'2026-12-09 22:16:19'),
(364906,579,182845,'Dokumen SOP: Poka-Yoke (Error Proofing) di Lini Perakitan','pdf','Dokumen SOP resmi (DX-POKA-007) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/579/file',3,1,'2026-12-09 22:16:19'),
(364907,580,182846,'Panduan Implementasi: Poka-Yoke (Error Proofing) di Lini Perakitan','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Poka-Yoke (Error Proofing) di Lini Perakitan</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Lakukan uji Master NG (Red Rabbit) sebelum produksi</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Pastikan sensor menghentikan siklus jika part terbalik</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Catat hasil verifikasi Poka-Yoke di checksheet</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Laporkan segera jika sensor gagal mendeteksi NG</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364908,581,182846,'Checklist Verifikasi Lapangan (DX-POKA-007)','pdf','Lembar checklist audit & verifikasi lapangan (DX-POKA-007) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/581/file',2,1,'2026-12-09 22:16:19'),
(364909,552,182849,'Materi Bacaan: Pengendalian Kualitas & Implementasi 5S Area Kerja','text','<h3>Ringkasan Materi: Pengendalian Kualitas & Implementasi 5S Area Kerja</h3>\n      <p>Pembekalan pengendalian mutu berbasis Built-in Quality dan penerapan 5 pilar 5S (Seiri, Seiton, Seiso, Seiketsu, Shitsuke) untuk menjaga lingkungan kerja bebas defect.</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Memahami prinsip Jangan Terima, Jangan Buat, Jangan Kirim Defect.</li><li>Melakukan Red Tagging (Seiri) dan Shadow Board (Seiton) di stasiun kerja.</li><li>Melaksanakan audit 5S harian lintas shift secara konsisten.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364910,553,182849,'Masterclass 5S Lean di Lantai Produksi','video','https://www.youtube.com/watch?v=ctkjvss98nM',NULL,2,1,'2026-12-09 22:16:19'),
(364911,554,182849,'Dokumen SOP: Pengendalian Kualitas & Implementasi 5S Area Kerja','pdf','Dokumen SOP resmi (DX-QA-002) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/554/file',3,1,'2026-12-09 22:16:19'),
(364912,555,182850,'Panduan Implementasi: Pengendalian Kualitas & Implementasi 5S Area Kerja','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Pengendalian Kualitas & Implementasi 5S Area Kerja</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Pisahkan barang perlu dan tidak perlu (Red Tag)</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Kembalikan alat ke shadow board berlabel</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Bersihkan mesin sambil inspeksi kebocoran</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Catat skor audit harian di papan kontrol visual</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364913,556,182850,'Checklist Verifikasi Lapangan (DX-QA-002)','pdf','Lembar checklist audit & verifikasi lapangan (DX-QA-002) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/556/file',2,1,'2026-12-09 22:16:19'),
(364914,622,182853,'Materi Bacaan: Keselamatan & Kalibrasi TCP Robot Industri','text','<h3>Ringkasan Materi: Keselamatan & Kalibrasi TCP Robot Industri</h3>\n      <p>Panduan keselamatan pengoperasian sel robot industri (teach pendant, mode T1/Auto, interlock pagar) serta prosedur dasar verifikasi Tool Center Point (TCP).</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Memahami perbedaan mode operasi T1 (kecepatan terbatas) dan Auto.</li><li>Menggunakan Deadman Switch pada Teach Pendant dengan benar.</li><li>Melakukan pengecekan titik referensi TCP setelah penggantian gripper/nozzle.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364915,623,182853,'Pengenalan Robot Industri, Zona Aman & Kalibrasi TCP','video','https://www.youtube.com/watch?v=V8vVv0it0VY',NULL,2,1,'2026-12-09 22:16:19'),
(364916,624,182853,'Dokumen SOP: Keselamatan & Kalibrasi TCP Robot Industri','pdf','Dokumen SOP resmi (DX-ROB-016) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/624/file',3,1,'2026-12-09 22:16:19'),
(364917,625,182854,'Panduan Implementasi: Keselamatan & Kalibrasi TCP Robot Industri','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Keselamatan & Kalibrasi TCP Robot Industri</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Pastikan tidak ada personel di dalam sel sebelum mode Auto</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Gunakan mode T1 saat melakukan teaching di dekat lintasan robot</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Uji tombol Emergency Stop pada Teach Pendant dan panel utama</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Verifikasi posisi kalibrasi pin referensi sebelum produksi</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364918,626,182854,'Checklist Verifikasi Lapangan (DX-ROB-016)','pdf','Lembar checklist audit & verifikasi lapangan (DX-ROB-016) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/626/file',2,1,'2026-12-09 22:16:19'),
(364919,582,182857,'Materi Bacaan: Statistical Process Control (SPC) & Kapabilitas Proses (Cp/Cpk)','text','<h3>Ringkasan Materi: Statistical Process Control (SPC) & Kapabilitas Proses (Cp/Cpk)</h3>\n      <p>Pengendalian proses statistik menggunakan peta kendali X-bar R dan P-chart untuk membedakan variasi alami (common cause) dan variasi khusus (special cause).</p>\n      <h4>Tujuan Pembelajaran</h4>\n      <ul>\n        <li>Membaca peta kendali X-bar R dan mendeteksi sinyal out-of-control.</li><li>Menghitung indeks kapabilitas proses Cp dan Cpk (target >= 1.33).</li><li>Mengambil tindakan korektif berbasis data statistik sebelum terjadi scrap.</li>\n      </ul>\n      <p>Pastikan Anda menonton video pelatihan dan membaca dokumen SOP lengkap pada modul ini sebelum mengerjakan kuis evaluasi.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364920,583,182857,'Memahami Control Chart X-bar R & Kapabilitas Cp/Cpk','video','https://www.youtube.com/watch?v=mp_weUOJsQc',NULL,2,1,'2026-12-09 22:16:19'),
(364921,584,182857,'Dokumen SOP: Statistical Process Control (SPC) & Kapabilitas Proses (Cp/Cpk)','pdf','Dokumen SOP resmi (DX-SPC-008) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/584/file',3,1,'2026-12-09 22:16:19'),
(364922,585,182858,'Panduan Implementasi: Statistical Process Control (SPC) & Kapabilitas Proses (Cp/Cpk)','text','<h3>Standar Implementasi &amp; Checklist Lapangan</h3>\n    <p>Berikut adalah langkah-langkah verifikasi standar yang wajib dipatuhi pada saat implementasi di lantai produksi untuk materi <strong>Statistical Process Control (SPC) & Kapabilitas Proses (Cp/Cpk)</strong>:</p>\n    <table>\n      <thead>\n        <tr><th>No</th><th>Poin Verifikasi</th><th>Status Wajib</th></tr>\n      </thead>\n      <tbody>\n        <tr><td>1</td><td>Ambil sampel subgrup sesuai frekuensi Control Plan</td><td>Wajib Dipenuhi</td></tr><tr><td>2</td><td>Plot nilai rata-rata dan range pada peta kendali</td><td>Wajib Dipenuhi</td></tr><tr><td>3</td><td>Periksa aturan Nelson/Western Electric bila ada tren</td><td>Wajib Dipenuhi</td></tr><tr><td>4</td><td>Hitung ulang Cpk setelah penyetelan mesin</td><td>Wajib Dipenuhi</td></tr>\n      </tbody>\n    </table>\n    <p>Unduh atau tinjau dokumen panduan kerja PDF di bawah ini untuk melihat seluruh halaman prosedur dan formulir audit.</p>',NULL,1,1,'2026-12-09 22:16:19'),
(364923,586,182858,'Checklist Verifikasi Lapangan (DX-SPC-008)','pdf','Lembar checklist audit & verifikasi lapangan (DX-SPC-008) — 2 halaman lengkap.','http://127.0.0.1:3001/api/v1/material-workflow/published/586/file',2,1,'2026-12-09 22:16:19');
/*!40000 ALTER TABLE `course_materials` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `course_quiz_attempt_sessions`
--

DROP TABLE IF EXISTS `course_quiz_attempt_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `course_quiz_attempt_sessions` (
  `session_token` char(36) NOT NULL,
  `quiz_id` bigint(20) unsigned NOT NULL,
  `student_id` bigint(20) unsigned NOT NULL,
  `started_at` datetime NOT NULL,
  `expires_at` datetime NOT NULL,
  `status` enum('active','submitted','expired','revoked') NOT NULL DEFAULT 'active',
  `violation_count` int(10) unsigned NOT NULL DEFAULT 0,
  `violation_logs` longtext DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`session_token`),
  KEY `ix_quiz_attempt_session_student` (`quiz_id`,`student_id`,`status`,`expires_at`),
  KEY `fk_quiz_attempt_session_student` (`student_id`),
  CONSTRAINT `fk_quiz_attempt_session_quiz` FOREIGN KEY (`quiz_id`) REFERENCES `course_quizzes` (`quiz_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_quiz_attempt_session_student` FOREIGN KEY (`student_id`) REFERENCES `student_accounts` (`student_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `course_quiz_attempt_sessions`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `course_quiz_attempt_sessions` WRITE;
/*!40000 ALTER TABLE `course_quiz_attempt_sessions` DISABLE KEYS */;
/*!40000 ALTER TABLE `course_quiz_attempt_sessions` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `course_quiz_attempts`
--

DROP TABLE IF EXISTS `course_quiz_attempts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `course_quiz_attempts` (
  `attempt_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `quiz_id` bigint(20) unsigned NOT NULL,
  `student_id` bigint(20) unsigned NOT NULL,
  `score` decimal(5,2) NOT NULL,
  `correct_count` smallint(5) unsigned NOT NULL,
  `total_questions` smallint(5) unsigned NOT NULL,
  `is_auto_submit` tinyint(1) NOT NULL DEFAULT 0,
  `violation_count` int(10) unsigned NOT NULL DEFAULT 0,
  `answers` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`answers`)),
  `submitted_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`attempt_id`),
  UNIQUE KEY `uq_course_quiz_attempt_once` (`quiz_id`,`student_id`),
  KEY `ix_course_quiz_attempt_student` (`student_id`,`submitted_at`),
  KEY `idx_course_quiz_attempts_submitted_score` (`submitted_at`,`score`),
  CONSTRAINT `fk_course_quiz_attempt_quiz` FOREIGN KEY (`quiz_id`) REFERENCES `course_quizzes` (`quiz_id`),
  CONSTRAINT `fk_course_quiz_attempt_student` FOREIGN KEY (`student_id`) REFERENCES `student_accounts` (`student_id`),
  CONSTRAINT `ck_course_quiz_attempt_score` CHECK (`score` >= 0 and `score` <= 100)
) ENGINE=InnoDB AUTO_INCREMENT=172 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `course_quiz_attempts`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `course_quiz_attempts` WRITE;
/*!40000 ALTER TABLE `course_quiz_attempts` DISABLE KEYS */;
INSERT INTO `course_quiz_attempts` VALUES
(97,26,41,75.00,3,4,'{\"126\":0,\"127\":0,\"128\":0,\"129\":1}','2026-12-07 15:16:18'),
(98,32,41,75.00,3,4,'{\"156\":0,\"157\":0,\"158\":0,\"159\":1}','2026-12-07 15:16:18'),
(99,38,41,75.00,3,4,'{\"186\":0,\"187\":0,\"188\":0,\"189\":1}','2026-12-07 15:16:18'),
(100,44,41,75.00,3,4,'{\"216\":0,\"217\":0,\"218\":0,\"219\":1}','2026-12-07 15:16:18'),
(101,30,42,75.00,3,4,'{\"146\":0,\"147\":0,\"148\":0,\"149\":1}','2026-12-07 15:16:18'),
(102,34,42,75.00,3,4,'{\"166\":0,\"167\":0,\"168\":0,\"169\":1}','2026-12-07 15:16:18'),
(103,39,42,75.00,3,4,'{\"191\":0,\"192\":0,\"193\":0,\"194\":1}','2026-12-07 15:16:18'),
(104,44,42,75.00,3,4,'{\"216\":0,\"217\":0,\"218\":0,\"219\":1}','2026-12-07 15:16:18'),
(105,28,43,75.00,3,4,'{\"136\":0,\"137\":0,\"138\":0,\"139\":1}','2026-12-07 15:16:18'),
(106,32,43,75.00,3,4,'{\"156\":0,\"157\":0,\"158\":0,\"159\":1}','2026-12-07 15:16:18'),
(107,36,43,75.00,3,4,'{\"176\":0,\"177\":0,\"178\":0,\"179\":1}','2026-12-07 15:16:18'),
(108,41,43,75.00,3,4,'{\"201\":0,\"202\":0,\"203\":0,\"204\":1}','2026-12-07 15:16:18'),
(109,27,44,75.00,3,4,'{\"131\":0,\"132\":0,\"133\":0,\"134\":1}','2026-12-07 15:16:18'),
(110,34,44,75.00,3,4,'{\"166\":0,\"167\":0,\"168\":0,\"169\":1}','2026-12-07 15:16:18'),
(111,39,44,75.00,3,4,'{\"191\":0,\"192\":0,\"193\":0,\"194\":1}','2026-12-07 15:16:18'),
(112,26,45,75.00,3,4,'{\"126\":0,\"127\":0,\"128\":0,\"129\":1}','2026-12-07 15:16:18'),
(113,32,45,75.00,3,4,'{\"156\":0,\"157\":0,\"158\":0,\"159\":1}','2026-12-07 15:16:18'),
(114,37,45,75.00,3,4,'{\"181\":0,\"182\":0,\"183\":0,\"184\":1}','2026-12-07 15:16:18'),
(115,43,45,75.00,3,4,'{\"211\":0,\"212\":0,\"213\":0,\"214\":1}','2026-12-07 15:16:18'),
(116,29,46,75.00,3,4,'{\"141\":0,\"142\":0,\"143\":0,\"144\":1}','2026-12-07 15:16:18'),
(117,35,46,75.00,3,4,'{\"171\":0,\"172\":0,\"173\":0,\"174\":1}','2026-12-07 15:16:18'),
(118,40,46,75.00,3,4,'{\"196\":0,\"197\":0,\"198\":0,\"199\":1}','2026-12-07 15:16:18'),
(119,28,47,75.00,3,4,'{\"136\":0,\"137\":0,\"138\":0,\"139\":1}','2026-12-07 15:16:18'),
(120,33,47,75.00,3,4,'{\"161\":0,\"162\":0,\"163\":0,\"164\":1}','2026-12-07 15:16:18'),
(121,38,47,75.00,3,4,'{\"186\":0,\"187\":0,\"188\":0,\"189\":1}','2026-12-07 15:16:18'),
(122,43,47,75.00,3,4,'{\"211\":0,\"212\":0,\"213\":0,\"214\":1}','2026-12-07 15:16:18'),
(123,27,48,75.00,3,4,'{\"131\":0,\"132\":0,\"133\":0,\"134\":1}','2026-12-07 15:16:18'),
(124,34,48,75.00,3,4,'{\"166\":0,\"167\":0,\"168\":0,\"169\":1}','2026-12-07 15:16:18'),
(125,38,48,75.00,3,4,'{\"186\":0,\"187\":0,\"188\":0,\"189\":1}','2026-12-07 15:16:18'),
(126,44,48,75.00,3,4,'{\"216\":0,\"217\":0,\"218\":0,\"219\":1}','2026-12-07 15:16:18'),
(127,26,49,75.00,3,4,'{\"126\":0,\"127\":0,\"128\":0,\"129\":1}','2026-12-07 15:16:18'),
(128,32,49,75.00,3,4,'{\"156\":0,\"157\":0,\"158\":0,\"159\":1}','2026-12-07 15:16:18'),
(129,38,49,75.00,3,4,'{\"186\":0,\"187\":0,\"188\":0,\"189\":1}','2026-12-07 15:16:18'),
(130,44,49,75.00,3,4,'{\"216\":0,\"217\":0,\"218\":0,\"219\":1}','2026-12-07 15:16:18'),
(131,29,50,75.00,3,4,'{\"141\":0,\"142\":0,\"143\":0,\"144\":1}','2026-12-07 15:16:18'),
(132,35,50,75.00,3,4,'{\"171\":0,\"172\":0,\"173\":0,\"174\":1}','2026-12-07 15:16:18'),
(133,40,50,75.00,3,4,'{\"196\":0,\"197\":0,\"198\":0,\"199\":1}','2026-12-07 15:16:18'),
(134,28,51,75.00,3,4,'{\"136\":0,\"137\":0,\"138\":0,\"139\":1}','2026-12-07 15:16:18'),
(135,35,51,75.00,3,4,'{\"171\":0,\"172\":0,\"173\":0,\"174\":1}','2026-12-07 15:16:18'),
(136,39,51,75.00,3,4,'{\"191\":0,\"192\":0,\"193\":0,\"194\":1}','2026-12-07 15:16:18'),
(137,45,51,75.00,3,4,'{\"221\":0,\"222\":0,\"223\":0,\"224\":1}','2026-12-07 15:16:18'),
(138,27,52,75.00,3,4,'{\"131\":0,\"132\":0,\"133\":0,\"134\":1}','2026-12-07 15:16:18'),
(139,34,52,75.00,3,4,'{\"166\":0,\"167\":0,\"168\":0,\"169\":1}','2026-12-07 15:16:18'),
(140,39,52,75.00,3,4,'{\"191\":0,\"192\":0,\"193\":0,\"194\":1}','2026-12-07 15:16:18'),
(141,26,53,75.00,3,4,'{\"126\":0,\"127\":0,\"128\":0,\"129\":1}','2026-12-07 15:16:18'),
(142,30,53,75.00,3,4,'{\"146\":0,\"147\":0,\"148\":0,\"149\":1}','2026-12-07 15:16:18'),
(143,34,53,75.00,3,4,'{\"166\":0,\"167\":0,\"168\":0,\"169\":1}','2026-12-07 15:16:18'),
(144,39,53,75.00,3,4,'{\"191\":0,\"192\":0,\"193\":0,\"194\":1}','2026-12-07 15:16:18'),
(145,44,53,75.00,3,4,'{\"216\":0,\"217\":0,\"218\":0,\"219\":1}','2026-12-07 15:16:18'),
(146,30,54,75.00,3,4,'{\"146\":0,\"147\":0,\"148\":0,\"149\":1}','2026-12-07 15:16:18'),
(147,34,54,75.00,3,4,'{\"166\":0,\"167\":0,\"168\":0,\"169\":1}','2026-12-07 15:16:18'),
(148,39,54,75.00,3,4,'{\"191\":0,\"192\":0,\"193\":0,\"194\":1}','2026-12-07 15:16:18'),
(149,44,54,75.00,3,4,'{\"216\":0,\"217\":0,\"218\":0,\"219\":1}','2026-12-07 15:16:18'),
(150,28,55,75.00,3,4,'{\"136\":0,\"137\":0,\"138\":0,\"139\":1}','2026-12-07 15:16:18'),
(151,35,55,75.00,3,4,'{\"171\":0,\"172\":0,\"173\":0,\"174\":1}','2026-12-07 15:16:18'),
(152,40,55,75.00,3,4,'{\"196\":0,\"197\":0,\"198\":0,\"199\":1}','2026-12-07 15:16:18'),
(153,27,56,75.00,3,4,'{\"131\":0,\"132\":0,\"133\":0,\"134\":1}','2026-12-07 15:16:18'),
(154,34,56,75.00,3,4,'{\"166\":0,\"167\":0,\"168\":0,\"169\":1}','2026-12-07 15:16:18'),
(155,39,56,75.00,3,4,'{\"191\":0,\"192\":0,\"193\":0,\"194\":1}','2026-12-07 15:16:18'),
(156,45,56,75.00,3,4,'{\"221\":0,\"222\":0,\"223\":0,\"224\":1}','2026-12-07 15:16:18'),
(157,26,57,75.00,3,4,'{\"126\":0,\"127\":0,\"128\":0,\"129\":1}','2026-12-07 15:16:18'),
(158,32,57,75.00,3,4,'{\"156\":0,\"157\":0,\"158\":0,\"159\":1}','2026-12-07 15:16:18'),
(159,37,57,75.00,3,4,'{\"181\":0,\"182\":0,\"183\":0,\"184\":1}','2026-12-07 15:16:18'),
(160,43,57,75.00,3,4,'{\"211\":0,\"212\":0,\"213\":0,\"214\":1}','2026-12-07 15:16:18'),
(161,30,58,75.00,3,4,'{\"146\":0,\"147\":0,\"148\":0,\"149\":1}','2026-12-07 15:16:18'),
(162,36,58,75.00,3,4,'{\"176\":0,\"177\":0,\"178\":0,\"179\":1}','2026-12-07 15:16:18'),
(163,43,58,75.00,3,4,'{\"211\":0,\"212\":0,\"213\":0,\"214\":1}','2026-12-07 15:16:18'),
(164,28,59,75.00,3,4,'{\"136\":0,\"137\":0,\"138\":0,\"139\":1}','2026-12-07 15:16:18'),
(165,34,59,75.00,3,4,'{\"166\":0,\"167\":0,\"168\":0,\"169\":1}','2026-12-07 15:16:18'),
(166,39,59,75.00,3,4,'{\"191\":0,\"192\":0,\"193\":0,\"194\":1}','2026-12-07 15:16:18'),
(167,44,59,75.00,3,4,'{\"216\":0,\"217\":0,\"218\":0,\"219\":1}','2026-12-07 15:16:18'),
(168,27,60,75.00,3,4,'{\"131\":0,\"132\":0,\"133\":0,\"134\":1}','2026-12-07 15:16:18'),
(169,34,60,75.00,3,4,'{\"166\":0,\"167\":0,\"168\":0,\"169\":1}','2026-12-07 15:16:18'),
(170,38,60,75.00,3,4,'{\"186\":0,\"187\":0,\"188\":0,\"189\":1}','2026-12-07 15:16:18'),
(171,44,60,75.00,3,4,'{\"216\":0,\"217\":0,\"218\":0,\"219\":1}','2026-12-07 15:16:18');
/*!40000 ALTER TABLE `course_quiz_attempts` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `course_quiz_questions`
--

DROP TABLE IF EXISTS `course_quiz_questions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `course_quiz_questions` (
  `question_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `quiz_id` bigint(20) unsigned NOT NULL,
  `question_type` enum('pg','essay','file_upload') NOT NULL DEFAULT 'pg',
  `question_text` text NOT NULL,
  `image_path` varchar(500) DEFAULT NULL,
  `options` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`options`)),
  `correct_option` tinyint(3) unsigned NOT NULL,
  `answer_key` text DEFAULT NULL,
  `points` decimal(5,2) NOT NULL DEFAULT 1.00,
  `sort_order` int(10) unsigned NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`question_id`),
  UNIQUE KEY `uq_course_quiz_question_order` (`quiz_id`,`sort_order`),
  CONSTRAINT `fk_course_quiz_question_quiz` FOREIGN KEY (`quiz_id`) REFERENCES `course_quizzes` (`quiz_id`) ON DELETE CASCADE,
  CONSTRAINT `ck_course_quiz_correct_option` CHECK (`correct_option` <= 5),
  CONSTRAINT `ck_course_quiz_question_points` CHECK (`points` > 0 and `points` <= 100)
) ENGINE=InnoDB AUTO_INCREMENT=226 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `course_quiz_questions`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `course_quiz_questions` WRITE;
/*!40000 ALTER TABLE `course_quiz_questions` DISABLE KEYS */;
INSERT INTO `course_quiz_questions` VALUES
(126,26,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(127,26,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(128,26,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(129,26,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(130,26,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(131,27,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(132,27,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(133,27,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(134,27,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(135,27,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(136,28,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(137,28,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(138,28,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(139,28,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(140,28,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(141,29,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(142,29,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(143,29,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(144,29,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(145,29,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(146,30,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(147,30,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(148,30,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(149,30,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(150,30,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(151,31,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(152,31,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(153,31,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(154,31,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(155,31,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(156,32,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(157,32,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(158,32,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(159,32,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(160,32,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(161,33,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(162,33,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(163,33,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(164,33,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(165,33,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(166,34,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(167,34,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(168,34,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(169,34,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(170,34,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(171,35,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(172,35,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(173,35,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(174,35,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(175,35,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(176,36,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(177,36,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(178,36,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(179,36,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(180,36,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(181,37,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(182,37,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(183,37,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(184,37,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(185,37,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(186,38,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(187,38,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(188,38,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(189,38,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(190,38,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(191,39,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(192,39,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(193,39,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(194,39,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(195,39,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(196,40,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(197,40,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(198,40,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(199,40,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(200,40,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(201,41,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(202,41,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(203,41,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(204,41,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(205,41,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(206,42,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(207,42,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(208,42,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(209,42,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(210,42,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(211,43,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(212,43,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(213,43,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(214,43,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(215,43,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(216,44,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(217,44,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(218,44,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(219,44,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(220,44,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(221,45,'pg','Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?',NULL,'[\"Periksa kondisi mesin dan pastikan APD lengkap\",\"Langsung nyalakan mesin\",\"Abaikan checklist harian\",\"Gunakan alat tanpa inspeksi\"]',0,NULL,1.00,1,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(222,45,'pg','Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?',NULL,'[\"Mencegah pelepasan energi berbahaya secara tidak sengaja\",\"Mempercepat waktu produksi\",\"Menggantikan fungsi sensor\",\"Mengurangi kebutuhan dokumentasi\"]',0,NULL,1.00,2,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(223,45,'pg','Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?',NULL,'[\"Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan\",\"Lanjutkan produksi hingga akhir shift\",\"Perbaiki tanpa melapor\",\"Abaikan selama tidak mengganggu target\"]',0,NULL,1.00,3,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(224,45,'pg','Prinsip utama Built-in Quality dalam pengendalian mutu adalah:',NULL,'[\"Jangan menerima, membuat, atau mengirim defect\",\"Sortir seluruh produk hanya di gudang akhir\",\"Kurangi inspeksi saat shift malam\",\"Andalkan perbaikan ulang\"]',0,NULL,1.00,4,'2026-12-09 15:16:18','2026-12-09 15:16:18'),
(225,45,'essay','Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',NULL,'[]',0,'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',1.00,5,'2026-12-09 15:16:18','2026-12-09 15:16:18');
/*!40000 ALTER TABLE `course_quiz_questions` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `course_quizzes`
--

DROP TABLE IF EXISTS `course_quizzes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `course_quizzes` (
  `quiz_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `course_id` bigint(20) unsigned NOT NULL,
  `session_id` bigint(20) unsigned NOT NULL DEFAULT 0,
  `quiz_type` enum('post_test','module_quiz') NOT NULL DEFAULT 'post_test',
  `title` varchar(200) NOT NULL,
  `description` text DEFAULT NULL,
  `passing_score` decimal(5,2) NOT NULL DEFAULT 75.00,
  `status` enum('draft','published','inactive') NOT NULL DEFAULT 'draft',
  `created_by` varchar(50) NOT NULL,
  `updated_by` varchar(50) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `duration_seconds` int(10) unsigned NOT NULL DEFAULT 1800,
  `max_tab_violations` int(10) unsigned NOT NULL DEFAULT 3,
  PRIMARY KEY (`quiz_id`),
  UNIQUE KEY `uq_course_quiz_scope` (`course_id`,`quiz_type`,`session_id`),
  CONSTRAINT `fk_course_quiz_course` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`),
  CONSTRAINT `ck_course_quiz_passing_score` CHECK (`passing_score` >= 0 and `passing_score` <= 100)
) ENGINE=InnoDB AUTO_INCREMENT=46 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `course_quizzes`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `course_quizzes` WRITE;
/*!40000 ALTER TABLE `course_quizzes` DISABLE KEYS */;
INSERT INTO `course_quizzes` VALUES
(26,91356,0,'post_test','Post-Test: Keselamatan Kerja Manufaktur & LOTO (OSHA 1910.147)','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300001','300001','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(27,91357,0,'post_test','Post-Test: Pengendalian Kualitas & Implementasi 5S Area Kerja','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300002','300002','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(28,91358,0,'post_test','Post-Test: Lean Manufacturing & Siklus Kaizen PDCA','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300002','300002','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(29,91359,0,'post_test','Post-Test: Otomasi Industri & Safety Light Curtain (ISO 13849)','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300001','300001','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(30,91360,0,'post_test','Post-Test: Autonomous Maintenance & Total Productive Maintenance (TPM)','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300001','300001','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(31,91361,0,'post_test','Post-Test: Process FMEA (AIAG-VDA) & Mitigasi Risiko Manufaktur','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300002','300002','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(32,91362,0,'post_test','Post-Test: Poka-Yoke (Error Proofing) di Lini Perakitan','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300002','300002','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(33,91363,0,'post_test','Post-Test: Statistical Process Control (SPC) & Kapabilitas Proses (Cp/Cpk)','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300002','300002','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(34,91364,0,'post_test','Post-Test: Lean Six Sigma Yellow Belt: Metodologi DMAIC','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300002','300002','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(35,91365,0,'post_test','Post-Test: Sistem Manajemen Mutu ISO 9001:2015 & IATF 16949','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300002','300002','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(36,91366,0,'post_test','Post-Test: Pengelolaan Lingkungan ISO 14001 & Limbah B3','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300001','300001','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(37,91367,0,'post_test','Post-Test: Keselamatan Operasi Forklift & Material Handling','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300001','300001','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(38,91368,0,'post_test','Post-Test: Pengendalian Electrostatic Discharge (ESD) Area Elektronik','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300001','300001','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(39,91369,0,'post_test','Post-Test: Tanggap Darurat Kebakaran & Penggunaan APAR (Metode PASS)','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300001','300001','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(40,91370,0,'post_test','Post-Test: Ergonomi Industri & Pencegahan Cedera Otot (MSDs)','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300001','300001','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(41,91371,0,'post_test','Post-Test: Keselamatan & Kalibrasi TCP Robot Industri','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300001','300001','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(42,91372,0,'post_test','Post-Test: Dasar Metrologi, Kalibrasi Alat Ukur & MSA','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300002','300002','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(43,91373,0,'post_test','Post-Test: Penanganan Bahan Kimia Berbahaya (B3) & Pemahaman SDS/GHS','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300001','300001','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(44,91374,0,'post_test','Post-Test: Sistem Kanban, Pull Production & Manajemen Inventori','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300002','300002','2026-12-09 15:16:18','2026-12-09 15:16:18',1800),
(45,91375,0,'post_test','Post-Test: Kepemimpinan Lini Produksi, Coaching & Pelaporan Harian','Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',75.00,'published','300002','300002','2026-12-09 15:16:18','2026-12-09 15:16:18',1800);
/*!40000 ALTER TABLE `course_quizzes` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `course_sessions`
--

DROP TABLE IF EXISTS `course_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `course_sessions` (
  `session_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `source_session_id` bigint(20) DEFAULT NULL,
  `course_id` bigint(20) unsigned NOT NULL,
  `title` varchar(200) NOT NULL,
  `session_category` varchar(30) NOT NULL DEFAULT 'modul',
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `status` enum('active','inactive') NOT NULL DEFAULT 'active',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`session_id`),
  UNIQUE KEY `source_session_id` (`source_session_id`),
  KEY `fk_student_sessions_course` (`course_id`),
  CONSTRAINT `fk_student_sessions_course` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`)
) ENGINE=InnoDB AUTO_INCREMENT=221580 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `course_sessions`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `course_sessions` WRITE;
/*!40000 ALTER TABLE `course_sessions` DISABLE KEYS */;
INSERT INTO `course_sessions` VALUES
(182780,405,91364,'Pre-Test: Lean Six Sigma Yellow Belt: Metodologi DMAIC','pretest',1,'active','2026-12-09 22:16:19'),
(182781,406,91364,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182782,407,91364,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182783,408,91364,'Post-Test: Evaluasi Akhir DX-6SIG-009','posttest',4,'active','2026-12-09 22:16:19'),
(182784,437,91372,'Pre-Test: Dasar Metrologi, Kalibrasi Alat Ukur & MSA','pretest',1,'active','2026-12-09 22:16:19'),
(182785,438,91372,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182786,439,91372,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182787,440,91372,'Post-Test: Evaluasi Akhir DX-CAL-017','posttest',4,'active','2026-12-09 22:16:19'),
(182788,441,91373,'Pre-Test: Penanganan Bahan Kimia Berbahaya (B3) & Pemahaman SDS/GHS','pretest',1,'active','2026-12-09 22:16:19'),
(182789,442,91373,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182790,443,91373,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182791,444,91373,'Post-Test: Evaluasi Akhir DX-CHEM-018','posttest',4,'active','2026-12-09 22:16:19'),
(182792,429,91370,'Pre-Test: Ergonomi Industri & Pencegahan Cedera Otot (MSDs)','pretest',1,'active','2026-12-09 22:16:19'),
(182793,430,91370,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182794,431,91370,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182795,432,91370,'Post-Test: Evaluasi Akhir DX-ERG-015','posttest',4,'active','2026-12-09 22:16:19'),
(182796,421,91368,'Pre-Test: Pengendalian Electrostatic Discharge (ESD) Area Elektronik','pretest',1,'active','2026-12-09 22:16:19'),
(182797,422,91368,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182798,423,91368,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182799,424,91368,'Post-Test: Evaluasi Akhir DX-ESD-013','posttest',4,'active','2026-12-09 22:16:19'),
(182800,425,91369,'Pre-Test: Tanggap Darurat Kebakaran & Penggunaan APAR (Metode PASS)','pretest',1,'active','2026-12-09 22:16:19'),
(182801,426,91369,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182802,427,91369,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182803,428,91369,'Post-Test: Evaluasi Akhir DX-FIRE-014','posttest',4,'active','2026-12-09 22:16:19'),
(182804,393,91361,'Pre-Test: Process FMEA (AIAG-VDA) & Mitigasi Risiko Manufaktur','pretest',1,'active','2026-12-09 22:16:19'),
(182805,394,91361,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182806,395,91361,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182807,396,91361,'Post-Test: Evaluasi Akhir DX-FMEA-006','posttest',4,'active','2026-12-09 22:16:19'),
(182808,417,91367,'Pre-Test: Keselamatan Operasi Forklift & Material Handling','pretest',1,'active','2026-12-09 22:16:19'),
(182809,418,91367,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182810,419,91367,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182811,420,91367,'Post-Test: Evaluasi Akhir DX-FORK-012','posttest',4,'active','2026-12-09 22:16:19'),
(182812,413,91366,'Pre-Test: Pengelolaan Lingkungan ISO 14001 & Limbah B3','pretest',1,'active','2026-12-09 22:16:19'),
(182813,414,91366,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182814,415,91366,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182815,416,91366,'Post-Test: Evaluasi Akhir DX-ISO14-011','posttest',4,'active','2026-12-09 22:16:19'),
(182816,409,91365,'Pre-Test: Sistem Manajemen Mutu ISO 9001:2015 & IATF 16949','pretest',1,'active','2026-12-09 22:16:19'),
(182817,410,91365,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182818,411,91365,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182819,412,91365,'Post-Test: Evaluasi Akhir DX-ISO9-010','posttest',4,'active','2026-12-09 22:16:19'),
(182820,373,91356,'Pre-Test: Keselamatan Kerja Manufaktur & LOTO (OSHA 1910.147)','pretest',1,'active','2026-12-09 22:16:19'),
(182821,374,91356,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182822,375,91356,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182823,376,91356,'Post-Test: Evaluasi Akhir DX-K3-001','posttest',4,'active','2026-12-09 22:16:19'),
(182824,445,91374,'Pre-Test: Sistem Kanban, Pull Production & Manajemen Inventori','pretest',1,'active','2026-12-09 22:16:19'),
(182825,446,91374,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182826,447,91374,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182827,448,91374,'Post-Test: Evaluasi Akhir DX-KAN-019','posttest',4,'active','2026-12-09 22:16:19'),
(182828,449,91375,'Pre-Test: Kepemimpinan Lini Produksi, Coaching & Pelaporan Harian','pretest',1,'active','2026-12-09 22:16:19'),
(182829,450,91375,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182830,451,91375,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182831,452,91375,'Post-Test: Evaluasi Akhir DX-LEAD-020','posttest',4,'active','2026-12-09 22:16:19'),
(182832,381,91358,'Pre-Test: Lean Manufacturing & Siklus Kaizen PDCA','pretest',1,'active','2026-12-09 22:16:19'),
(182833,382,91358,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182834,383,91358,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182835,384,91358,'Post-Test: Evaluasi Akhir DX-LEAN-003','posttest',4,'active','2026-12-09 22:16:19'),
(182836,389,91360,'Pre-Test: Autonomous Maintenance & Total Productive Maintenance (TPM)','pretest',1,'active','2026-12-09 22:16:19'),
(182837,390,91360,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182838,391,91360,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182839,392,91360,'Post-Test: Evaluasi Akhir DX-MNT-005','posttest',4,'active','2026-12-09 22:16:19'),
(182840,385,91359,'Pre-Test: Otomasi Industri & Safety Light Curtain (ISO 13849)','pretest',1,'active','2026-12-09 22:16:19'),
(182841,386,91359,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182842,387,91359,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182843,388,91359,'Post-Test: Evaluasi Akhir DX-PLC-004','posttest',4,'active','2026-12-09 22:16:19'),
(182844,397,91362,'Pre-Test: Poka-Yoke (Error Proofing) di Lini Perakitan','pretest',1,'active','2026-12-09 22:16:19'),
(182845,398,91362,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182846,399,91362,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182847,400,91362,'Post-Test: Evaluasi Akhir DX-POKA-007','posttest',4,'active','2026-12-09 22:16:19'),
(182848,377,91357,'Pre-Test: Pengendalian Kualitas & Implementasi 5S Area Kerja','pretest',1,'active','2026-12-09 22:16:19'),
(182849,378,91357,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182850,379,91357,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182851,380,91357,'Post-Test: Evaluasi Akhir DX-QA-002','posttest',4,'active','2026-12-09 22:16:19'),
(182852,433,91371,'Pre-Test: Keselamatan & Kalibrasi TCP Robot Industri','pretest',1,'active','2026-12-09 22:16:19'),
(182853,434,91371,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182854,435,91371,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182855,436,91371,'Post-Test: Evaluasi Akhir DX-ROB-016','posttest',4,'active','2026-12-09 22:16:19'),
(182856,401,91363,'Pre-Test: Statistical Process Control (SPC) & Kapabilitas Proses (Cp/Cpk)','pretest',1,'active','2026-12-09 22:16:19'),
(182857,402,91363,'Modul 1 — Konsep Dasar & Video Instruksional','modul',2,'active','2026-12-09 22:16:19'),
(182858,403,91363,'Modul 2 — Standar Lapangan & Checklist Audit','modul',3,'active','2026-12-09 22:16:19'),
(182859,404,91363,'Post-Test: Evaluasi Akhir DX-SPC-008','posttest',4,'active','2026-12-09 22:16:19');
/*!40000 ALTER TABLE `course_sessions` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `courses`
--

DROP TABLE IF EXISTS `courses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `courses` (
  `course_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `course_code` varchar(30) NOT NULL,
  `title` varchar(200) NOT NULL,
  `description` text DEFAULT NULL,
  `category` enum('Wajib','Pilihan') NOT NULL DEFAULT 'Wajib',
  `enrollment_scope` enum('all','specific') NOT NULL DEFAULT 'all',
  `thumbnail_path` varchar(500) DEFAULT NULL,
  `status` enum('active','inactive') NOT NULL DEFAULT 'active',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`course_id`),
  UNIQUE KEY `course_code` (`course_code`)
) ENGINE=InnoDB AUTO_INCREMENT=101076 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `courses`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `courses` WRITE;
/*!40000 ALTER TABLE `courses` DISABLE KEYS */;
INSERT INTO `courses` VALUES
(91356,'DX-K3-001','Keselamatan Kerja Manufaktur & LOTO (OSHA 1910.147)','Standar wajib K3 manufaktur mencakup penggunaan APD, identifikasi sumber energi berbahaya, dan 6 langkah baku Lockout/Tagout (LOTO) sesuai OSHA 1910.147.','Wajib','all','http://127.0.0.1:3001/api/v1/courses/thumbnails/41475912-2ee5-40bc-84fd-5b6ce404675a.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91357,'DX-QA-002','Pengendalian Kualitas & Implementasi 5S Area Kerja','Pembekalan pengendalian mutu berbasis Built-in Quality dan penerapan 5 pilar 5S (Seiri, Seiton, Seiso, Seiketsu, Shitsuke) untuk menjaga lingkungan kerja bebas defect.','Wajib','all','http://127.0.0.1:3001/api/v1/courses/thumbnails/f214d159-9adb-4348-8ee0-037d7620087e.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91358,'DX-LEAN-003','Lean Manufacturing & Siklus Kaizen PDCA','Metodologi Lean Manufacturing untuk mengidentifikasi 7+1 pemborosan (Muda), pemetaan Value Stream (VSM), serta eksekusi perbaikan berkelanjutan dengan siklus PDCA.','Pilihan','all','http://127.0.0.1:3001/api/v1/courses/thumbnails/52cf46c2-87ed-45cb-8b5f-a4bf3d21d3db.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91359,'DX-PLC-004','Otomasi Industri & Safety Light Curtain (ISO 13849)','Pelatihan teknis bagi tim Engineering dan Maintenance mengenai arsitektur Safety PLC, sensor optik/induktif, sinyal dual-channel OSSD, dan verifikasi safety light curtain.','Pilihan','specific','http://127.0.0.1:3001/api/v1/courses/thumbnails/cabdf20b-e377-45d9-8cdb-a7d22922e397.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91360,'DX-MNT-005','Autonomous Maintenance & Total Productive Maintenance (TPM)','Penerapan 8 pilar TPM dengan fokus pada Autonomous Maintenance (Jishu Hozen) agar operator mampu mendeteksi keabnormalan mesin sejak dini dan mencegah unplanned breakdown.','Wajib','all','http://127.0.0.1:3001/api/v1/courses/thumbnails/4d824e99-f24b-4fc1-8c5d-43282278379e.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91361,'DX-FMEA-006','Process FMEA (AIAG-VDA) & Mitigasi Risiko Manufaktur','Analisis mode kegagalan proses (PFMEA) berbasis standar harmonisasi AIAG-VDA untuk memprioritaskan tindakan pencegahan (Prevention) sebelum cacat mencapai pelanggan.','Pilihan','specific','http://127.0.0.1:3001/api/v1/courses/thumbnails/45270819-2c7c-4a93-8924-b1c3ab7af1fc.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91362,'DX-POKA-007','Poka-Yoke (Error Proofing) di Lini Perakitan','Teknik pencegahan kesalahan manusia (human error) di lini perakitan melalui desain jig asimetris, sensor kehadiran part, dan mekanisme shutdown otomatis.','Wajib','all','http://127.0.0.1:3001/api/v1/courses/thumbnails/af801113-071d-4771-857e-cfadcd085181.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91363,'DX-SPC-008','Statistical Process Control (SPC) & Kapabilitas Proses (Cp/Cpk)','Pengendalian proses statistik menggunakan peta kendali X-bar R dan P-chart untuk membedakan variasi alami (common cause) dan variasi khusus (special cause).','Pilihan','specific','http://127.0.0.1:3001/api/v1/courses/thumbnails/f06d0365-3803-4c47-8752-9dd5b601f56d.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91364,'DX-6SIG-009','Lean Six Sigma Yellow Belt: Metodologi DMAIC','Pelatihan terstruktur pemecahan masalah kompleks berbasis data melalui 5 fase DMAIC (Define, Measure, Analyze, Improve, Control) untuk menurunkan variasi proses.','Pilihan','all','http://127.0.0.1:3001/api/v1/courses/thumbnails/80e7cd32-7cf7-430e-8e8b-878a55f218ac.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91365,'DX-ISO9-010','Sistem Manajemen Mutu ISO 9001:2015 & IATF 16949','Pemahaman standar manajemen mutu ISO 9001:2015 dan persyaratan spesifik industri otomotif IATF 16949 terkait pengendalian dokumen, traceability, dan audit internal.','Wajib','all','http://127.0.0.1:3001/api/v1/courses/thumbnails/76375b30-516d-4f9e-863e-de0a333d7ece.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91366,'DX-ISO14-011','Pengelolaan Lingkungan ISO 14001 & Limbah B3','Kepatuhan lingkungan kerja sesuai ISO 14001:2015 meliputi pemilahan limbah domestik vs B3, pencegahan tumpahan bahan kimia (spill containment), dan efisiensi energi.','Wajib','all','http://127.0.0.1:3001/api/v1/courses/thumbnails/b0531c3c-940d-4b0c-84e4-026f139a436e.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91367,'DX-FORK-012','Keselamatan Operasi Forklift & Material Handling','Pelatihan keselamatan operasional forklift dan hand pallet di area gudang dan jalur logistik pabrik untuk mencegah tabrakan, muatan terguling, dan cedera pejalan kaki.','Pilihan','specific','http://127.0.0.1:3001/api/v1/courses/thumbnails/935a0ae4-9b64-4b6d-8b37-3963e2967255.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91368,'DX-ESD-013','Pengendalian Electrostatic Discharge (ESD) Area Elektronik','Prosedur perlindungan komponen elektronik sensitif (ECU, PCB, sensor) dari kerusakan laten akibat pelepasan muatan elektrostatik sesuai standar ANSI/ESD S20.20.','Wajib','all','http://127.0.0.1:3001/api/v1/courses/thumbnails/87f83704-f351-407a-84a5-10e746c1bb02.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91369,'DX-FIRE-014','Tanggap Darurat Kebakaran & Penggunaan APAR (Metode PASS)','Kesiapsiagaan menghadapi keadaan darurat kebakaran di pabrik: klasifikasi api (A, B, C, D), pemilihan media APAR yang tepat, metode PASS, dan prosedur evakuasi.','Wajib','all','http://127.0.0.1:3001/api/v1/courses/thumbnails/8e48c3be-6472-4996-8cc4-9f7168eb5f79.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91370,'DX-ERG-015','Ergonomi Industri & Pencegahan Cedera Otot (MSDs)','Penerapan prinsip ergonomi untuk menyesuaikan stasiun kerja dengan postur tubuh operator guna mencegah gangguan otot rangka (Musculoskeletal Disorders / MSDs).','Wajib','all','http://127.0.0.1:3001/api/v1/courses/thumbnails/c6c35c49-8173-4fdf-81c8-1de32f4872a3.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91371,'DX-ROB-016','Keselamatan & Kalibrasi TCP Robot Industri','Panduan keselamatan pengoperasian sel robot industri (teach pendant, mode T1/Auto, interlock pagar) serta prosedur dasar verifikasi Tool Center Point (TCP).','Pilihan','specific','http://127.0.0.1:3001/api/v1/courses/thumbnails/86469b9d-9cf0-4d9a-8c23-18f095ab3d0d.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91372,'DX-CAL-017','Dasar Metrologi, Kalibrasi Alat Ukur & MSA','Tata cara penggunaan, pembacaan, dan pemeliharaan alat ukur presisi (Caliper, Micrometer, Dial Gauge) serta pemahaman status stiker kalibrasi dan Gage R&R.','Pilihan','specific','http://127.0.0.1:3001/api/v1/courses/thumbnails/cff8f146-bcbe-492b-86ff-45b8e4a8650c.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91373,'DX-CHEM-018','Penanganan Bahan Kimia Berbahaya (B3) & Pemahaman SDS/GHS','Pengenalan simbol bahaya GHS, cara membaca 16 bagian Safety Data Sheet (SDS), penggunaan APD kimia, serta penanganan darurat paparan bahan kimia.','Wajib','all','http://127.0.0.1:3001/api/v1/courses/thumbnails/54d5bdf4-506c-4779-8da7-98f6af0f0c38.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91374,'DX-KAN-019','Sistem Kanban, Pull Production & Manajemen Inventori','Konsep Just-in-Time (JIT) dan sistem tarik menggunakan kartu Kanban untuk mencegah penumpukan Work-in-Process (WIP) dan menjaga aliran material antar proses.','Pilihan','all','http://127.0.0.1:3001/api/v1/courses/thumbnails/8c7f6d13-d4e4-4d12-8a45-6725068c837c.webp','active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(91375,'DX-LEAD-020','Kepemimpinan Lini Produksi, Coaching & Pelaporan Harian','Pengembangan kompetensi Line Leader dan Koordinator dalam memimpin briefing pagi (Asaichi), melakukan coaching 4-langkah TWI-JI kepada operator baru, dan eskalasi cepat.','Pilihan','specific','http://127.0.0.1:3001/api/v1/courses/thumbnails/58c9248f-db3c-4e88-868a-06ca67d42b0a.webp','active','2026-12-09 15:16:18','2026-12-10 04:22:41');
/*!40000 ALTER TABLE `courses` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `login_rate_limits`
--

DROP TABLE IF EXISTS `login_rate_limits`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `login_rate_limits` (
  `ip_hash` char(64) NOT NULL,
  `attempts` smallint(5) unsigned NOT NULL DEFAULT 0,
  `window_started_at` datetime NOT NULL DEFAULT current_timestamp(),
  `locked_until` datetime DEFAULT NULL,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`ip_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `login_rate_limits`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `login_rate_limits` WRITE;
/*!40000 ALTER TABLE `login_rate_limits` DISABLE KEYS */;
INSERT INTO `login_rate_limits` VALUES
('898b66694ffd598b3f640e9ea31d723164c0ca51563bd3273eeac98884a7c76e',0,'2026-12-10 00:31:48',NULL,'2026-12-10 00:31:48');
/*!40000 ALTER TABLE `login_rate_limits` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `material_progress`
--

DROP TABLE IF EXISTS `material_progress`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `material_progress` (
  `progress_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `student_id` bigint(20) unsigned NOT NULL,
  `material_id` bigint(20) unsigned NOT NULL,
  `progress_status` enum('not_started','in_progress','completed') NOT NULL DEFAULT 'not_started',
  `completed_at` datetime DEFAULT NULL,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`progress_id`),
  UNIQUE KEY `uq_student_material` (`student_id`,`material_id`),
  KEY `fk_progress_material` (`material_id`),
  CONSTRAINT `fk_progress_material` FOREIGN KEY (`material_id`) REFERENCES `course_materials` (`material_id`),
  CONSTRAINT `fk_progress_student` FOREIGN KEY (`student_id`) REFERENCES `student_accounts` (`student_id`)
) ENGINE=InnoDB AUTO_INCREMENT=166 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `material_progress`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `material_progress` WRITE;
/*!40000 ALTER TABLE `material_progress` DISABLE KEYS */;
/*!40000 ALTER TABLE `material_progress` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `schema_migrations`
--

DROP TABLE IF EXISTS `schema_migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `schema_migrations` (
  `migration_name` varchar(255) NOT NULL,
  `applied_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`migration_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `schema_migrations`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `schema_migrations` WRITE;
/*!40000 ALTER TABLE `schema_migrations` DISABLE KEYS */;
INSERT INTO `schema_migrations` VALUES
('2026_10_25_000001_create_student_accounts_table.sql','2026-12-02 10:54:25'),
('2026_10_25_000002_create_courses_table.sql','2026-12-02 10:54:25'),
('2026_10_25_000003_create_course_enrollments_table.sql','2026-12-02 10:54:25'),
('2026_10_25_000004_create_course_sessions_table.sql','2026-12-02 10:54:25'),
('2026_10_25_000005_create_course_materials_table.sql','2026-12-02 10:54:25'),
('2026_10_25_000006_create_material_progress_table.sql','2026-12-02 10:54:25'),
('2026_10_25_000007_create_activity_logs_table.sql','2026-12-02 10:54:25'),
('2026_10_25_000008_create_login_rate_limits_table.sql','2026-12-02 10:54:25'),
('2026_10_25_000009_add_student_catalog_sync_columns.sql','2026-12-02 10:54:25'),
('2026_10_25_000010_add_course_grade_fields.sql','2026-12-02 10:54:25'),
('2026_10_25_000011_add_quiz_score_to_course_enrollments_table.sql','2026-12-02 10:54:25'),
('2026_10_25_000012_create_course_quizzes_table.sql','2026-12-02 10:54:25'),
('2026_10_25_000013_create_course_quiz_questions_table.sql','2026-12-02 10:54:25'),
('2026_10_25_000014_create_course_quiz_attempts_table.sql','2026-12-02 10:54:25'),
('2026_10_25_000015_add_is_active_to_course_materials_table.sql','2026-12-02 10:54:25'),
('2026_10_25_000016_add_account_type_to_student_accounts_table.sql','2026-12-02 10:54:25'),
('2026_10_25_000017_create_course_enrollment_requests_table.sql','2026-12-02 10:54:25'),
('2026_11_12_000018_add_analytics_reporting_indexes.sql','2026-12-02 10:54:26'),
('2026_11_13_000019_create_quiz_attempt_sessions.sql','2026-12-02 10:54:26'),
('2026_12_08_000020_add_course_centric_and_quiz_images.sql','2026-12-08 20:30:07'),
('2026_12_09_000021_add_module_quizzes_and_question_types.sql','2026-12-09 21:04:53'),
('2026_12_09_000022_add_avatar_path_to_student_accounts.sql','2026-12-09 21:13:59'),
('2026_12_09_000023_add_session_category_to_course_sessions.sql','2026-12-09 21:55:36');
/*!40000 ALTER TABLE `schema_migrations` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `student_accounts`
--

DROP TABLE IF EXISTS `student_accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `student_accounts` (
  `student_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `npk` varchar(50) NOT NULL,
  `fullname` varchar(150) NOT NULL,
  `email` varchar(254) NOT NULL,
  `account_type` enum('student','teacher_shadow') NOT NULL DEFAULT 'student',
  `password_hash` varchar(255) NOT NULL,
  `department` varchar(150) DEFAULT NULL,
  `position_name` varchar(100) DEFAULT NULL,
  `phone_number` varchar(30) DEFAULT NULL,
  `birth_date` date DEFAULT NULL,
  `birth_place` varchar(120) DEFAULT NULL,
  `plant` varchar(80) DEFAULT NULL,
  `avatar_path` varchar(500) DEFAULT NULL,
  `status` enum('active','inactive') NOT NULL DEFAULT 'active',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`student_id`),
  UNIQUE KEY `npk` (`npk`),
  UNIQUE KEY `email` (`email`),
  KEY `idx_student_accounts_type_status` (`account_type`,`status`,`student_id`)
) ENGINE=InnoDB AUTO_INCREMENT=61 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `student_accounts`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `student_accounts` WRITE;
/*!40000 ALTER TABLE `student_accounts` DISABLE KEYS */;
INSERT INTO `student_accounts` VALUES
(41,'400001','Dina Rahmawati','dina.rahmawati@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Produksi','Operator','0812-8400-0001',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(42,'400002','Bima Prasetyo','bima.prasetyo@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Quality Assurance','QC Inspector','0812-8400-0002',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(43,'400003','Sari Wulandari','sari.wulandari@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Engineering','Process Engineer','0812-8400-0003',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(44,'400004','Rizky Ramadhan','rizky.ramadhan@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Produksi','Operator','0812-8400-0004',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(45,'400005','Nadia Putri','nadia.putri@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Logistik','Warehouse Staff','0812-8400-0005',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(46,'400006','Ilham Saputra','ilham.saputra@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Engineering','Automation Technician','0812-8400-0006',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(47,'400007','Putri Maharani','putri.maharani@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Quality Assurance','QA Analyst','0812-8400-0007',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(48,'400008','Arif Hidayat','arif.hidayat@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Produksi','Line Leader','0812-8400-0008','/auth/avatars/ecff1981-43c0-4629-b49f-bd22b53fdac1.webp','active','2026-12-09 15:16:18','2026-12-10 08:37:45'),
(49,'400009','Lina Marlina','lina.marlina@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Production Planning','PPIC Staff','0812-8400-0009',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(50,'400010','Yoga Mahendra','yoga.mahendra@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Maintenance','Maintenance Technician','0812-8400-0010',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(51,'400011','Dewi Lestari','dewi.lestari@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','HSE & Safety','Safety Officer','0812-8400-0011',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(52,'400012','Rian Kurniawan','rian.kurniawan@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Produksi','Operator','0812-8400-0012',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(53,'400013','Mira Permata','mira.permata@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Engineering','Industrial Engineer','0812-8400-0013',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(54,'400014','Doni Setiawan','doni.setiawan@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Quality Assurance','QC Inspector','0812-8400-0014',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(55,'400015','Ayu Puspita','ayu.puspita@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Produksi','Operator','0812-8400-0015',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(56,'400016','Eka Nugroho','eka.nugroho@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','HRD & Training','Training Coordinator','0812-8400-0016',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(57,'400017','Tono Susanto','tono.susanto@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Logistik','Material Handler','0812-8400-0017',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(58,'400018','Wulan Sari','wulan.sari@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Production Planning','Planner','0812-8400-0018',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(59,'400019','Bayu Aditya','bayu.aditya@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Maintenance','Electrical Technician','0812-8400-0019',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18'),
(60,'400020','Intan Kusuma','intan.kusuma@denso-lms.co.id','student','$2y$12$hJc0TkLsA4.lOl4le8cB8u2N2f1l01Ntj24XS4Enrn1omWHpcS2AK','Produksi','Line Leader','0812-8400-0020',NULL,'active','2026-12-09 15:16:18','2026-12-09 15:16:18');
/*!40000 ALTER TABLE `student_accounts` ENABLE KEYS */;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Dumping routines for database 'dls_student'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*M!100616 SET NOTE_VERBOSITY=@OLD_NOTE_VERBOSITY */;

-- Dump completed on 2026-12-10 17:19:53
