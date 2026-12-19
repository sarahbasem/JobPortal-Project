-- =============================================================================
-- JOB PORTAL & RECRUITMENT SYSTEM - COMPLETE DATABASE IMPLEMENTATION
-- Source: Complete Database Specification v2.0 (29 October 2026)
-- Target: MySQL 8.0.16 or later (CHECK constraints are enforced from 8.0.16)
--
-- Contents
--   1. Database and session settings
--   2. 63 tables in dependency order (7 levels), with keys, UNIQUE, CHECK,
--      foreign keys with ON DELETE rules, and the Appendix F indexes
--   3. Helper functions, 28 cross-table rules (Appendix C) and status
--      lifecycles (Appendix D) as triggers, plus service procedures
--   4. Views
--   5. Seed data (Appendix E)
--
-- Notes
--   * Partial UNIQUE rules: Offers (one PENDING per application),
--     User_Subscriptions (one ACTIVE per user and audience) and Cities
--     (NULL-safe region) use STORED generated helper columns named uq_*;
--     they are not logical attributes. Resumes (one default) and
--     Company_Locations (one headquarters) use triggers, because MySQL does
--     not allow a generated column over a column with ON DELETE CASCADE.
--   * Applications.last_updated_at, Job_Preferences.updated_at and
--     Users.updated_at refresh automatically (ON UPDATE CURRENT_TIMESTAMP).
--   * Change an application status with sp_change_application_status and
--     submit one with sp_submit_application so history and answers stay
--     consistent (C13, C16).
--   * To rebuild from scratch, uncomment the DROP line below. It deletes data.
-- =============================================================================

DROP DATABASE IF EXISTS job_portal;
CREATE DATABASE job_portal DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE job_portal;

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
SET SESSION collation_connection = 'utf8mb4_unicode_ci';
SET SESSION explicit_defaults_for_timestamp = 1;



-- =============================================================================
-- 2. TABLES
-- =============================================================================

-- ---- dependency level 0 ----------------------------------------------

-- #1 Users (module 1: Users and Access Control)
CREATE TABLE `Users` (
  `user_id` INT NOT NULL AUTO_INCREMENT,
  `first_name` VARCHAR(100) NOT NULL,
  `last_name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(30) NULL,
  `account_status` VARCHAR(25) NOT NULL DEFAULT 'PENDING_VERIFICATION',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `last_login_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uq_Users_email` (`email`),
  CONSTRAINT `ck_Users_account_status` CHECK (account_status IN ('PENDING_VERIFICATION','ACTIVE','SUSPENDED','DEACTIVATED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#1, module 1, strong';

-- #2 Roles (module 1: Users and Access Control)
CREATE TABLE `Roles` (
  `role_id` INT NOT NULL AUTO_INCREMENT,
  `role_name` VARCHAR(50) NOT NULL,
  `description` VARCHAR(255) NULL,
  PRIMARY KEY (`role_id`),
  UNIQUE KEY `uq_Roles_role_name` (`role_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#2, module 1, strong';

-- #3 Permissions (module 1: Users and Access Control)
CREATE TABLE `Permissions` (
  `permission_id` INT NOT NULL AUTO_INCREMENT,
  `permission_code` VARCHAR(100) NOT NULL,
  `permission_name` VARCHAR(150) NOT NULL,
  `description` VARCHAR(255) NULL,
  PRIMARY KEY (`permission_id`),
  UNIQUE KEY `uq_Permissions_permission_code` (`permission_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#3, module 1, strong';

-- #15 Industries (module 3: Companies and Recruiters)
CREATE TABLE `Industries` (
  `industry_id` INT NOT NULL AUTO_INCREMENT,
  `industry_name` VARCHAR(150) NOT NULL,
  `description` VARCHAR(500) NULL,
  PRIMARY KEY (`industry_id`),
  UNIQUE KEY `uq_Industries_industry_name` (`industry_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#15, module 3, strong';

-- #21 Agencies (module 3: Companies and Recruiters)
CREATE TABLE `Agencies` (
  `agency_id` INT NOT NULL AUTO_INCREMENT,
  `agency_name` VARCHAR(200) NOT NULL,
  `registration_number` VARCHAR(100) NULL,
  `website_url` VARCHAR(500) NULL,
  `contact_email` VARCHAR(255) NOT NULL,
  `contact_phone` VARCHAR(30) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`agency_id`),
  UNIQUE KEY `uq_Agencies_registration_number` (`registration_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#21, module 3, strong';

-- #23 Job_Categories (module 4: Job Postings and Requirements)
CREATE TABLE `Job_Categories` (
  `category_id` INT NOT NULL AUTO_INCREMENT,
  `category_name` VARCHAR(150) NOT NULL,
  `description` VARCHAR(500) NULL,
  `parent_category_id` INT NULL,
  PRIMARY KEY (`category_id`),
  UNIQUE KEY `uq_Job_Categories_category_name` (`category_name`),
  KEY `ix_Job_Categories_parent_category_id` (`parent_category_id`),
  CONSTRAINT `fk_Job_Categories_parent_category_id` FOREIGN KEY (`parent_category_id`) REFERENCES `Job_Categories` (`category_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#23, module 4, strong';

-- #24 Job_Types (module 4: Job Postings and Requirements)
CREATE TABLE `Job_Types` (
  `job_type_id` INT NOT NULL AUTO_INCREMENT,
  `type_name` VARCHAR(50) NOT NULL,
  `description` VARCHAR(500) NULL,
  PRIMARY KEY (`job_type_id`),
  UNIQUE KEY `uq_Job_Types_type_name` (`type_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#24, module 4, strong';

-- #25 Experience_Levels (module 4: Job Postings and Requirements)
CREATE TABLE `Experience_Levels` (
  `experience_level_id` INT NOT NULL AUTO_INCREMENT,
  `level_name` VARCHAR(50) NOT NULL,
  `minimum_years` SMALLINT NULL,
  `maximum_years` SMALLINT NULL,
  `description` VARCHAR(500) NULL,
  PRIMARY KEY (`experience_level_id`),
  UNIQUE KEY `uq_Experience_Levels_level_name` (`level_name`),
  CONSTRAINT `ck_Experience_Levels_rule1` CHECK (minimum_years IS NULL OR minimum_years >= 0),
  CONSTRAINT `ck_Experience_Levels_rule2` CHECK (minimum_years IS NULL OR maximum_years IS NULL OR maximum_years >= minimum_years)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#25, module 4, strong';

-- #28 Skill_Categories (module 4: Job Postings and Requirements)
CREATE TABLE `Skill_Categories` (
  `skill_category_id` INT NOT NULL AUTO_INCREMENT,
  `category_name` VARCHAR(100) NOT NULL,
  `description` VARCHAR(500) NULL,
  PRIMARY KEY (`skill_category_id`),
  UNIQUE KEY `uq_Skill_Categories_category_name` (`category_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#28, module 4, strong';

-- #33 Benefits (module 4: Job Postings and Requirements)
CREATE TABLE `Benefits` (
  `benefit_id` INT NOT NULL AUTO_INCREMENT,
  `benefit_name` VARCHAR(150) NOT NULL,
  `description` VARCHAR(500) NULL,
  PRIMARY KEY (`benefit_id`),
  UNIQUE KEY `uq_Benefits_benefit_name` (`benefit_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#33, module 4, strong';

-- #37 Application_Statuses (module 5: Applications and Candidate Screening)
CREATE TABLE `Application_Statuses` (
  `status_id` INT NOT NULL AUTO_INCREMENT,
  `status_name` VARCHAR(50) NOT NULL,
  `description` VARCHAR(255) NULL,
  `is_terminal` BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (`status_id`),
  UNIQUE KEY `uq_Application_Statuses_status_name` (`status_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#37, module 5, strong';

-- #42 Interview_Types (module 6: Interviews and Hiring Decisions)
CREATE TABLE `Interview_Types` (
  `interview_type_id` INT NOT NULL AUTO_INCREMENT,
  `type_name` VARCHAR(50) NOT NULL,
  `description` VARCHAR(255) NULL,
  PRIMARY KEY (`interview_type_id`),
  UNIQUE KEY `uq_Interview_Types_type_name` (`type_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#42, module 6, strong';

-- #50 Notification_Templates (module 8: Notifications)
CREATE TABLE `Notification_Templates` (
  `template_id` INT NOT NULL AUTO_INCREMENT,
  `template_code` VARCHAR(100) NOT NULL,
  `channel` VARCHAR(10) NOT NULL,
  `subject_template` VARCHAR(255) NULL,
  `body_template` TEXT NOT NULL,
  `is_active` BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (`template_id`),
  UNIQUE KEY `uq_Notification_Templates_template_code_channel` (`template_code`,`channel`),
  CONSTRAINT `ck_Notification_Templates_channel` CHECK (channel IN ('IN_APP','EMAIL','SMS','PUSH'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#50, module 8, strong';

-- #52 Countries (module 10: Geographic Reference Data)
CREATE TABLE `Countries` (
  `country_id` INT NOT NULL AUTO_INCREMENT,
  `country_name` VARCHAR(100) NOT NULL,
  `iso_code` CHAR(2) NOT NULL,
  PRIMARY KEY (`country_id`),
  UNIQUE KEY `uq_Countries_country_name` (`country_name`),
  UNIQUE KEY `uq_Countries_iso_code` (`iso_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#52, module 10, strong';

-- #54 Languages (module 11: Languages and Currencies)
CREATE TABLE `Languages` (
  `language_id` INT NOT NULL AUTO_INCREMENT,
  `language_name` VARCHAR(100) NOT NULL,
  `iso_code` VARCHAR(3) NOT NULL,
  PRIMARY KEY (`language_id`),
  UNIQUE KEY `uq_Languages_language_name` (`language_name`),
  UNIQUE KEY `uq_Languages_iso_code` (`iso_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#54, module 11, strong';

-- #55 Currencies (module 11: Languages and Currencies)
CREATE TABLE `Currencies` (
  `currency_id` INT NOT NULL AUTO_INCREMENT,
  `currency_code` CHAR(3) NOT NULL,
  `currency_name` VARCHAR(100) NOT NULL,
  `currency_symbol` VARCHAR(10) NULL,
  PRIMARY KEY (`currency_id`),
  UNIQUE KEY `uq_Currencies_currency_code` (`currency_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#55, module 11, strong';

-- ---- dependency level 1 ----------------------------------------------

-- #4 User_Roles (module 1: Users and Access Control)
CREATE TABLE `User_Roles` (
  `user_role_id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `role_id` INT NOT NULL,
  `assigned_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_role_id`),
  UNIQUE KEY `uq_User_Roles_user_id_role_id` (`user_id`,`role_id`),
  KEY `ix_User_Roles_role_id` (`role_id`),
  CONSTRAINT `fk_User_Roles_user_id` FOREIGN KEY (`user_id`) REFERENCES `Users` (`user_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_User_Roles_role_id` FOREIGN KEY (`role_id`) REFERENCES `Roles` (`role_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#4, module 1, associative';

-- #5 Role_Permissions (module 1: Users and Access Control)
CREATE TABLE `Role_Permissions` (
  `role_permission_id` INT NOT NULL AUTO_INCREMENT,
  `role_id` INT NOT NULL,
  `permission_id` INT NOT NULL,
  PRIMARY KEY (`role_permission_id`),
  UNIQUE KEY `uq_Role_Permissions_role_id_permission_id` (`role_id`,`permission_id`),
  KEY `ix_Role_Permissions_permission_id` (`permission_id`),
  CONSTRAINT `fk_Role_Permissions_role_id` FOREIGN KEY (`role_id`) REFERENCES `Roles` (`role_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Role_Permissions_permission_id` FOREIGN KEY (`permission_id`) REFERENCES `Permissions` (`permission_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#5, module 1, associative';

-- #6 User_Sessions (module 1: Users and Access Control)
CREATE TABLE `User_Sessions` (
  `session_id` BIGINT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `session_token_hash` VARCHAR(255) NOT NULL,
  `login_time` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `logout_time` TIMESTAMP NULL DEFAULT NULL,
  `ip_address` VARCHAR(45) NULL,
  `device_info` VARCHAR(255) NULL,
  `session_status` VARCHAR(15) NOT NULL DEFAULT 'ACTIVE',
  PRIMARY KEY (`session_id`),
  UNIQUE KEY `uq_User_Sessions_session_token_hash` (`session_token_hash`),
  KEY `ix_User_Sessions_user_id` (`user_id`),
  CONSTRAINT `fk_User_Sessions_user_id` FOREIGN KEY (`user_id`) REFERENCES `Users` (`user_id`) ON DELETE CASCADE,
  CONSTRAINT `ck_User_Sessions_session_status` CHECK (session_status IN ('ACTIVE','LOGGED_OUT','EXPIRED','REVOKED')),
  CONSTRAINT `ck_User_Sessions_rule1` CHECK (logout_time IS NULL OR logout_time >= login_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#6, module 1, strong';

-- #7 Job_Seekers (module 2: Job Seeker Profiles)
CREATE TABLE `Job_Seekers` (
  `seeker_id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `date_of_birth` DATE NULL,
  `current_job_title` VARCHAR(150) NULL,
  `years_of_experience` DECIMAL(4,1) NULL,
  `professional_summary` TEXT NULL,
  `profile_visibility` VARCHAR(20) NOT NULL DEFAULT 'RECRUITERS_ONLY',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`seeker_id`),
  UNIQUE KEY `uq_Job_Seekers_user_id` (`user_id`),
  CONSTRAINT `fk_Job_Seekers_user_id` FOREIGN KEY (`user_id`) REFERENCES `Users` (`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Job_Seekers_profile_visibility` CHECK (profile_visibility IN ('PUBLIC','RECRUITERS_ONLY','PRIVATE')),
  CONSTRAINT `ck_Job_Seekers_rule1` CHECK (years_of_experience IS NULL OR years_of_experience >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#7, module 2, 1:1 extension';

-- #16 Companies (module 3: Companies and Recruiters)
CREATE TABLE `Companies` (
  `company_id` INT NOT NULL AUTO_INCREMENT,
  `industry_id` INT NOT NULL,
  `company_name` VARCHAR(200) NOT NULL,
  `registration_number` VARCHAR(100) NULL,
  `description` TEXT NULL,
  `website_url` VARCHAR(500) NULL,
  `company_size` VARCHAR(10) NULL,
  `founded_year` SMALLINT NULL,
  `verification_status` VARCHAR(15) NOT NULL DEFAULT 'UNVERIFIED',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`company_id`),
  UNIQUE KEY `uq_Companies_registration_number` (`registration_number`),
  KEY `ix_Companies_industry_id` (`industry_id`),
  CONSTRAINT `fk_Companies_industry_id` FOREIGN KEY (`industry_id`) REFERENCES `Industries` (`industry_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Companies_company_size` CHECK (company_size IN ('1-10','11-50','51-200','201-500','501-1000','1001+')),
  CONSTRAINT `ck_Companies_verification_status` CHECK (verification_status IN ('UNVERIFIED','PENDING','VERIFIED','REJECTED')),
  CONSTRAINT `ck_Companies_rule1` CHECK (founded_year IS NULL OR founded_year >= 1800)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#16, module 3, strong';

-- #20 Recruiters (module 3: Companies and Recruiters)
CREATE TABLE `Recruiters` (
  `recruiter_id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `recruiter_type` VARCHAR(15) NOT NULL,
  `professional_title` VARCHAR(150) NULL,
  `years_of_experience` DECIMAL(4,1) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`recruiter_id`),
  UNIQUE KEY `uq_Recruiters_user_id` (`user_id`),
  CONSTRAINT `fk_Recruiters_user_id` FOREIGN KEY (`user_id`) REFERENCES `Users` (`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Recruiters_recruiter_type` CHECK (recruiter_type IN ('INTERNAL','AGENCY','FREELANCE')),
  CONSTRAINT `ck_Recruiters_rule1` CHECK (years_of_experience IS NULL OR years_of_experience >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#20, module 3, 1:1 extension';

-- #27 Skills (module 4: Job Postings and Requirements)
CREATE TABLE `Skills` (
  `skill_id` INT NOT NULL AUTO_INCREMENT,
  `skill_category_id` INT NULL,
  `skill_name` VARCHAR(150) NOT NULL,
  `description` VARCHAR(500) NULL,
  PRIMARY KEY (`skill_id`),
  UNIQUE KEY `uq_Skills_skill_name` (`skill_name`),
  KEY `ix_Skills_skill_category_id` (`skill_category_id`),
  CONSTRAINT `fk_Skills_skill_category_id` FOREIGN KEY (`skill_category_id`) REFERENCES `Skill_Categories` (`skill_category_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#27, module 4, strong';

-- #49 Notifications (module 8: Notifications)
CREATE TABLE `Notifications` (
  `notification_id` BIGINT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `template_id` INT NULL,
  `notification_title` VARCHAR(200) NOT NULL,
  `notification_body` TEXT NOT NULL,
  `notification_type` VARCHAR(20) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `read_at` TIMESTAMP NULL DEFAULT NULL,
  `delivery_status` VARCHAR(10) NOT NULL DEFAULT 'PENDING',
  PRIMARY KEY (`notification_id`),
  KEY `ix_Notifications_user_id_read_at` (`user_id`,`read_at`),
  KEY `ix_Notifications_template_id` (`template_id`),
  CONSTRAINT `fk_Notifications_user_id` FOREIGN KEY (`user_id`) REFERENCES `Users` (`user_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Notifications_template_id` FOREIGN KEY (`template_id`) REFERENCES `Notification_Templates` (`template_id`) ON DELETE SET NULL,
  CONSTRAINT `ck_Notifications_notification_type` CHECK (notification_type IN ('APPLICATION','INTERVIEW','OFFER','SUBSCRIPTION','SUPPORT','SYSTEM')),
  CONSTRAINT `ck_Notifications_delivery_status` CHECK (delivery_status IN ('PENDING','SENT','FAILED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#49, module 8, strong';

-- #53 Cities (module 10: Geographic Reference Data)
CREATE TABLE `Cities` (
  `city_id` INT NOT NULL AUTO_INCREMENT,
  `country_id` INT NOT NULL,
  `city_name` VARCHAR(100) NOT NULL,
  `region_name` VARCHAR(100) NULL,
  `uq_region_key` VARCHAR(100) GENERATED ALWAYS AS (COALESCE(region_name, '')) STORED,
  PRIMARY KEY (`city_id`),
  UNIQUE KEY `uq_Cities_country_id_city_name_uq_region_key` (`country_id`,`city_name`,`uq_region_key`),
  CONSTRAINT `fk_Cities_country_id` FOREIGN KEY (`country_id`) REFERENCES `Countries` (`country_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#53, module 10, weak';

-- #58 Subscription_Plans (module 13: Subscriptions and Payments)
CREATE TABLE `Subscription_Plans` (
  `plan_id` INT NOT NULL AUTO_INCREMENT,
  `plan_code` VARCHAR(50) NOT NULL,
  `plan_name` VARCHAR(100) NOT NULL,
  `target_audience` VARCHAR(20) NOT NULL,
  `price` DECIMAL(12,2) NOT NULL,
  `currency_id` INT NOT NULL,
  `billing_cycle` VARCHAR(20) NOT NULL,
  `max_active_jobs` INT NULL,
  `description` TEXT NULL,
  `is_active` BOOLEAN NOT NULL DEFAULT TRUE,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`plan_id`),
  UNIQUE KEY `uq_Subscription_Plans_plan_code` (`plan_code`),
  UNIQUE KEY `uq_Subscription_Plans_plan_id_target_audience` (`plan_id`,`target_audience`),
  KEY `ix_Subscription_Plans_currency_id` (`currency_id`),
  CONSTRAINT `fk_Subscription_Plans_currency_id` FOREIGN KEY (`currency_id`) REFERENCES `Currencies` (`currency_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Subscription_Plans_target_audience` CHECK (target_audience IN ('JOB_SEEKER','EMPLOYER')),
  CONSTRAINT `ck_Subscription_Plans_billing_cycle` CHECK (billing_cycle IN ('MONTHLY','QUARTERLY','YEARLY')),
  CONSTRAINT `ck_Subscription_Plans_rule1` CHECK (price >= 0),
  CONSTRAINT `ck_Subscription_Plans_rule2` CHECK (max_active_jobs IS NULL OR max_active_jobs > 0),
  CONSTRAINT `ck_Subscription_Plans_rule3` CHECK (target_audience <> 'JOB_SEEKER' OR max_active_jobs IS NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#58, module 13, strong';

-- #60 Payments (module 13: Subscriptions and Payments)
CREATE TABLE `Payments` (
  `payment_id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `amount` DECIMAL(12,2) NOT NULL,
  `currency_id` INT NOT NULL,
  `payment_method` VARCHAR(20) NOT NULL,
  `payment_status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  `provider_name` VARCHAR(50) NOT NULL,
  `provider_reference` VARCHAR(100) NULL,
  `paid_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`payment_id`),
  UNIQUE KEY `uq_Payments_provider_name_provider_reference` (`provider_name`,`provider_reference`),
  KEY `ix_Payments_user_id_created_at` (`user_id`,`created_at`),
  KEY `ix_Payments_currency_id` (`currency_id`),
  CONSTRAINT `fk_Payments_user_id` FOREIGN KEY (`user_id`) REFERENCES `Users` (`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Payments_currency_id` FOREIGN KEY (`currency_id`) REFERENCES `Currencies` (`currency_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Payments_payment_method` CHECK (payment_method IN ('CARD','BANK_TRANSFER','WALLET','OTHER')),
  CONSTRAINT `ck_Payments_payment_status` CHECK (payment_status IN ('PENDING','SUCCEEDED','FAILED','REFUNDED')),
  CONSTRAINT `ck_Payments_rule1` CHECK (amount > 0),
  CONSTRAINT `ck_Payments_rule2` CHECK (payment_status NOT IN ('SUCCEEDED', 'REFUNDED') OR paid_at IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#60, module 13, strong';

-- ---- dependency level 2 ----------------------------------------------

-- #8 Educations (module 2: Job Seeker Profiles)
CREATE TABLE `Educations` (
  `education_id` INT NOT NULL AUTO_INCREMENT,
  `seeker_id` INT NOT NULL,
  `institution_name` VARCHAR(200) NOT NULL,
  `degree` VARCHAR(150) NOT NULL,
  `field_of_study` VARCHAR(150) NULL,
  `start_date` DATE NOT NULL,
  `end_date` DATE NULL,
  `grade` VARCHAR(50) NULL,
  `description` TEXT NULL,
  PRIMARY KEY (`education_id`),
  UNIQUE KEY `uq_Educations_seeker_id_institution_name_degree_start_date` (`seeker_id`,`institution_name`,`degree`,`start_date`),
  CONSTRAINT `fk_Educations_seeker_id` FOREIGN KEY (`seeker_id`) REFERENCES `Job_Seekers` (`seeker_id`) ON DELETE CASCADE,
  CONSTRAINT `ck_Educations_rule1` CHECK (end_date IS NULL OR end_date >= start_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#8, module 2, weak';

-- #9 Work_Experiences (module 2: Job Seeker Profiles)
CREATE TABLE `Work_Experiences` (
  `experience_id` INT NOT NULL AUTO_INCREMENT,
  `seeker_id` INT NOT NULL,
  `employer_name` VARCHAR(200) NOT NULL,
  `job_title` VARCHAR(150) NOT NULL,
  `employment_type` VARCHAR(15) NOT NULL,
  `start_date` DATE NOT NULL,
  `end_date` DATE NULL,
  `is_current` BOOLEAN NOT NULL DEFAULT FALSE,
  `responsibilities` TEXT NULL,
  `achievements` TEXT NULL,
  PRIMARY KEY (`experience_id`),
  UNIQUE KEY `uq_Work_Experiences_seeker_id_employer_name_job_title_start_date` (`seeker_id`,`employer_name`,`job_title`,`start_date`),
  CONSTRAINT `fk_Work_Experiences_seeker_id` FOREIGN KEY (`seeker_id`) REFERENCES `Job_Seekers` (`seeker_id`) ON DELETE CASCADE,
  CONSTRAINT `ck_Work_Experiences_employment_type` CHECK (employment_type IN ('FULL_TIME','PART_TIME','CONTRACT','INTERNSHIP','VOLUNTEER','FREELANCE')),
  CONSTRAINT `ck_Work_Experiences_rule1` CHECK ((is_current = TRUE AND end_date IS NULL) OR (is_current = FALSE AND end_date IS NOT NULL)),
  CONSTRAINT `ck_Work_Experiences_rule2` CHECK (end_date IS NULL OR end_date >= start_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#9, module 2, weak';

-- #10 Resumes (module 2: Job Seeker Profiles)
CREATE TABLE `Resumes` (
  `resume_id` INT NOT NULL AUTO_INCREMENT,
  `seeker_id` INT NOT NULL,
  `file_name` VARCHAR(255) NOT NULL,
  `file_url` VARCHAR(500) NOT NULL,
  `file_type` VARCHAR(10) NOT NULL,
  `uploaded_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `is_default` BOOLEAN NOT NULL DEFAULT FALSE,
  `version_number` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`resume_id`),
  UNIQUE KEY `uq_Resumes_seeker_id_version_number` (`seeker_id`,`version_number`),
  CONSTRAINT `fk_Resumes_seeker_id` FOREIGN KEY (`seeker_id`) REFERENCES `Job_Seekers` (`seeker_id`) ON DELETE CASCADE,
  CONSTRAINT `ck_Resumes_file_type` CHECK (file_type IN ('PDF','DOC','DOCX')),
  CONSTRAINT `ck_Resumes_rule1` CHECK (version_number >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#10, module 2, weak';

-- #11 Seeker_Skills (module 2: Job Seeker Profiles)
CREATE TABLE `Seeker_Skills` (
  `seeker_skill_id` INT NOT NULL AUTO_INCREMENT,
  `seeker_id` INT NOT NULL,
  `skill_id` INT NOT NULL,
  `proficiency_level` VARCHAR(15) NULL,
  `years_used` DECIMAL(4,1) NULL,
  `added_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`seeker_skill_id`),
  UNIQUE KEY `uq_Seeker_Skills_seeker_id_skill_id` (`seeker_id`,`skill_id`),
  KEY `ix_Seeker_Skills_skill_id` (`skill_id`),
  CONSTRAINT `fk_Seeker_Skills_seeker_id` FOREIGN KEY (`seeker_id`) REFERENCES `Job_Seekers` (`seeker_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Seeker_Skills_skill_id` FOREIGN KEY (`skill_id`) REFERENCES `Skills` (`skill_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Seeker_Skills_proficiency_level` CHECK (proficiency_level IN ('BEGINNER','INTERMEDIATE','ADVANCED','EXPERT')),
  CONSTRAINT `ck_Seeker_Skills_rule1` CHECK (years_used IS NULL OR years_used >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#11, module 2, associative';

-- #12 Certifications (module 2: Job Seeker Profiles)
CREATE TABLE `Certifications` (
  `certification_id` INT NOT NULL AUTO_INCREMENT,
  `seeker_id` INT NOT NULL,
  `certification_name` VARCHAR(200) NOT NULL,
  `issuing_organization` VARCHAR(200) NOT NULL,
  `issue_date` DATE NOT NULL,
  `expiry_date` DATE NULL,
  `credential_id` VARCHAR(100) NULL,
  `credential_url` VARCHAR(500) NULL,
  PRIMARY KEY (`certification_id`),
  UNIQUE KEY `uq_Certifications_seeker_id_certification_name_issuing_d4e55bde` (`seeker_id`,`certification_name`,`issuing_organization`,`issue_date`),
  CONSTRAINT `fk_Certifications_seeker_id` FOREIGN KEY (`seeker_id`) REFERENCES `Job_Seekers` (`seeker_id`) ON DELETE CASCADE,
  CONSTRAINT `ck_Certifications_rule1` CHECK (expiry_date IS NULL OR expiry_date >= issue_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#12, module 2, weak';

-- #13 Seeker_Languages (module 2: Job Seeker Profiles)
CREATE TABLE `Seeker_Languages` (
  `seeker_language_id` INT NOT NULL AUTO_INCREMENT,
  `seeker_id` INT NOT NULL,
  `language_id` INT NOT NULL,
  `proficiency_level` VARCHAR(15) NOT NULL,
  `is_native` BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (`seeker_language_id`),
  UNIQUE KEY `uq_Seeker_Languages_seeker_id_language_id` (`seeker_id`,`language_id`),
  KEY `ix_Seeker_Languages_language_id` (`language_id`),
  CONSTRAINT `fk_Seeker_Languages_seeker_id` FOREIGN KEY (`seeker_id`) REFERENCES `Job_Seekers` (`seeker_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Seeker_Languages_language_id` FOREIGN KEY (`language_id`) REFERENCES `Languages` (`language_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Seeker_Languages_proficiency_level` CHECK (proficiency_level IN ('BASIC','INTERMEDIATE','ADVANCED','FLUENT')),
  CONSTRAINT `ck_Seeker_Languages_rule1` CHECK (is_native = FALSE OR proficiency_level = 'FLUENT')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#13, module 2, associative';

-- #14 Job_Preferences (module 2: Job Seeker Profiles)
CREATE TABLE `Job_Preferences` (
  `preference_id` INT NOT NULL AUTO_INCREMENT,
  `seeker_id` INT NOT NULL,
  `preferred_job_type_id` INT NULL,
  `preferred_category_id` INT NULL,
  `preferred_min_salary` DECIMAL(12,2) NULL,
  `preferred_max_salary` DECIMAL(12,2) NULL,
  `currency_id` INT NULL,
  `work_mode` VARCHAR(10) NULL,
  `willing_to_relocate` BOOLEAN NOT NULL DEFAULT FALSE,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`preference_id`),
  UNIQUE KEY `uq_Job_Preferences_seeker_id` (`seeker_id`),
  KEY `ix_Job_Preferences_preferred_job_type_id` (`preferred_job_type_id`),
  KEY `ix_Job_Preferences_preferred_category_id` (`preferred_category_id`),
  KEY `ix_Job_Preferences_currency_id` (`currency_id`),
  CONSTRAINT `fk_Job_Preferences_seeker_id` FOREIGN KEY (`seeker_id`) REFERENCES `Job_Seekers` (`seeker_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Job_Preferences_preferred_job_type_id` FOREIGN KEY (`preferred_job_type_id`) REFERENCES `Job_Types` (`job_type_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Job_Preferences_preferred_category_id` FOREIGN KEY (`preferred_category_id`) REFERENCES `Job_Categories` (`category_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Job_Preferences_currency_id` FOREIGN KEY (`currency_id`) REFERENCES `Currencies` (`currency_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Job_Preferences_work_mode` CHECK (work_mode IN ('ONSITE','REMOTE','HYBRID')),
  CONSTRAINT `ck_Job_Preferences_rule1` CHECK (preferred_min_salary IS NULL OR preferred_min_salary >= 0),
  CONSTRAINT `ck_Job_Preferences_rule2` CHECK (preferred_min_salary IS NULL OR preferred_max_salary IS NULL OR preferred_min_salary <= preferred_max_salary),
  CONSTRAINT `ck_Job_Preferences_rule3` CHECK ((preferred_min_salary IS NULL AND preferred_max_salary IS NULL) OR currency_id IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#14, module 2, 1:1 extension';

-- #17 Company_Locations (module 3: Companies and Recruiters)
CREATE TABLE `Company_Locations` (
  `company_location_id` INT NOT NULL AUTO_INCREMENT,
  `company_id` INT NOT NULL,
  `city_id` INT NOT NULL,
  `address_line` VARCHAR(255) NOT NULL,
  `postal_code` VARCHAR(20) NULL,
  `is_headquarters` BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (`company_location_id`),
  UNIQUE KEY `uq_Company_Locations_company_id_city_id_address_line` (`company_id`,`city_id`,`address_line`),
  KEY `ix_Company_Locations_city_id` (`city_id`),
  CONSTRAINT `fk_Company_Locations_company_id` FOREIGN KEY (`company_id`) REFERENCES `Companies` (`company_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Company_Locations_city_id` FOREIGN KEY (`city_id`) REFERENCES `Cities` (`city_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#17, module 3, weak';

-- #19 Departments (module 3: Companies and Recruiters)
CREATE TABLE `Departments` (
  `department_id` INT NOT NULL AUTO_INCREMENT,
  `company_id` INT NOT NULL,
  `department_name` VARCHAR(150) NOT NULL,
  `description` VARCHAR(500) NULL,
  PRIMARY KEY (`department_id`),
  UNIQUE KEY `uq_Departments_company_id_department_name` (`company_id`,`department_name`),
  CONSTRAINT `fk_Departments_company_id` FOREIGN KEY (`company_id`) REFERENCES `Companies` (`company_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#19, module 3, weak';

-- #22 Recruiter_Clients (module 3: Companies and Recruiters)
CREATE TABLE `Recruiter_Clients` (
  `recruiter_client_id` INT NOT NULL AUTO_INCREMENT,
  `recruiter_id` INT NOT NULL,
  `company_id` INT NOT NULL,
  `agency_id` INT NULL,
  `start_date` DATE NOT NULL,
  `end_date` DATE NULL,
  `relationship_status` VARCHAR(15) NOT NULL DEFAULT 'ACTIVE',
  PRIMARY KEY (`recruiter_client_id`),
  UNIQUE KEY `uq_Recruiter_Clients_recruiter_id_company_id_start_date` (`recruiter_id`,`company_id`,`start_date`),
  KEY `ix_Recruiter_Clients_company_id` (`company_id`),
  KEY `ix_Recruiter_Clients_agency_id` (`agency_id`),
  CONSTRAINT `fk_Recruiter_Clients_recruiter_id` FOREIGN KEY (`recruiter_id`) REFERENCES `Recruiters` (`recruiter_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Recruiter_Clients_company_id` FOREIGN KEY (`company_id`) REFERENCES `Companies` (`company_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Recruiter_Clients_agency_id` FOREIGN KEY (`agency_id`) REFERENCES `Agencies` (`agency_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Recruiter_Clients_relationship_status` CHECK (relationship_status IN ('ACTIVE','ENDED','SUSPENDED')),
  CONSTRAINT `ck_Recruiter_Clients_rule1` CHECK (end_date IS NULL OR end_date >= start_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#22, module 3, associative';

-- #26 Job_Postings (module 4: Job Postings and Requirements)
CREATE TABLE `Job_Postings` (
  `job_id` INT NOT NULL AUTO_INCREMENT,
  `company_id` INT NOT NULL,
  `posted_by_user_id` INT NOT NULL,
  `category_id` INT NOT NULL,
  `job_type_id` INT NOT NULL,
  `experience_level_id` INT NULL,
  `job_title` VARCHAR(200) NOT NULL,
  `job_description` TEXT NOT NULL,
  `minimum_salary` DECIMAL(12,2) NULL,
  `maximum_salary` DECIMAL(12,2) NULL,
  `currency_id` INT NULL,
  `work_mode` VARCHAR(10) NOT NULL,
  `minimum_experience_years` SMALLINT NULL,
  `maximum_experience_years` SMALLINT NULL,
  `number_of_openings` SMALLINT NOT NULL DEFAULT 1,
  `publication_status` VARCHAR(15) NOT NULL DEFAULT 'DRAFT',
  `posted_at` TIMESTAMP NULL DEFAULT NULL,
  `application_deadline` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`job_id`),
  KEY `ix_Job_Postings_publication_status_posted_at` (`publication_status`,`posted_at`),
  KEY `ix_Job_Postings_category_id_publication_status` (`category_id`,`publication_status`),
  KEY `ix_Job_Postings_application_deadline` (`application_deadline`),
  KEY `ix_Job_Postings_company_id` (`company_id`),
  KEY `ix_Job_Postings_posted_by_user_id` (`posted_by_user_id`),
  KEY `ix_Job_Postings_job_type_id` (`job_type_id`),
  KEY `ix_Job_Postings_experience_level_id` (`experience_level_id`),
  KEY `ix_Job_Postings_currency_id` (`currency_id`),
  CONSTRAINT `fk_Job_Postings_company_id` FOREIGN KEY (`company_id`) REFERENCES `Companies` (`company_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Job_Postings_posted_by_user_id` FOREIGN KEY (`posted_by_user_id`) REFERENCES `Users` (`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Job_Postings_category_id` FOREIGN KEY (`category_id`) REFERENCES `Job_Categories` (`category_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Job_Postings_job_type_id` FOREIGN KEY (`job_type_id`) REFERENCES `Job_Types` (`job_type_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Job_Postings_experience_level_id` FOREIGN KEY (`experience_level_id`) REFERENCES `Experience_Levels` (`experience_level_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Job_Postings_currency_id` FOREIGN KEY (`currency_id`) REFERENCES `Currencies` (`currency_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Job_Postings_work_mode` CHECK (work_mode IN ('ONSITE','REMOTE','HYBRID')),
  CONSTRAINT `ck_Job_Postings_publication_status` CHECK (publication_status IN ('DRAFT','PUBLISHED','CLOSED','ARCHIVED')),
  CONSTRAINT `ck_Job_Postings_rule1` CHECK (minimum_salary IS NULL OR minimum_salary >= 0),
  CONSTRAINT `ck_Job_Postings_rule2` CHECK (minimum_salary IS NULL OR maximum_salary IS NULL OR minimum_salary <= maximum_salary),
  CONSTRAINT `ck_Job_Postings_rule3` CHECK ((minimum_salary IS NULL AND maximum_salary IS NULL) OR currency_id IS NOT NULL),
  CONSTRAINT `ck_Job_Postings_rule4` CHECK (minimum_experience_years IS NULL OR maximum_experience_years IS NULL OR minimum_experience_years <= maximum_experience_years),
  CONSTRAINT `ck_Job_Postings_rule5` CHECK (number_of_openings >= 1),
  CONSTRAINT `ck_Job_Postings_rule6` CHECK (publication_status <> 'PUBLISHED' OR posted_at IS NOT NULL),
  CONSTRAINT `ck_Job_Postings_rule7` CHECK (application_deadline IS NULL OR posted_at IS NULL OR application_deadline >= posted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#26, module 4, strong';

-- #29 Skill_Synonyms (module 4: Job Postings and Requirements)
CREATE TABLE `Skill_Synonyms` (
  `synonym_id` INT NOT NULL AUTO_INCREMENT,
  `skill_id` INT NOT NULL,
  `synonym_name` VARCHAR(150) NOT NULL,
  PRIMARY KEY (`synonym_id`),
  UNIQUE KEY `uq_Skill_Synonyms_synonym_name` (`synonym_name`),
  KEY `ix_Skill_Synonyms_skill_id` (`skill_id`),
  CONSTRAINT `fk_Skill_Synonyms_skill_id` FOREIGN KEY (`skill_id`) REFERENCES `Skills` (`skill_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#29, module 4, strong';

-- #59 User_Subscriptions (module 13: Subscriptions and Payments)
CREATE TABLE `User_Subscriptions` (
  `subscription_id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `plan_id` INT NOT NULL,
  `target_audience` VARCHAR(20) NOT NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  `start_date` DATE NOT NULL,
  `end_date` DATE NOT NULL,
  `auto_renew` BOOLEAN NOT NULL DEFAULT FALSE,
  `cancelled_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `uq_active_user_audience` VARCHAR(40) GENERATED ALWAYS AS (CASE WHEN status = 'ACTIVE' THEN CONCAT(user_id, '-', target_audience) ELSE NULL END) STORED,
  PRIMARY KEY (`subscription_id`),
  UNIQUE KEY `uq_User_Subscriptions_uq_active_user_audience` (`uq_active_user_audience`),
  KEY `ix_User_Subscriptions_user_id` (`user_id`),
  KEY `ix_User_Subscriptions_plan_id_target_audience` (`plan_id`,`target_audience`),
  CONSTRAINT `fk_User_Subscriptions_user_id` FOREIGN KEY (`user_id`) REFERENCES `Users` (`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_User_Subscriptions_plan_id_target_audience` FOREIGN KEY (`plan_id`,`target_audience`) REFERENCES `Subscription_Plans` (`plan_id`,`target_audience`) ON DELETE RESTRICT,
  CONSTRAINT `ck_User_Subscriptions_target_audience` CHECK (target_audience IN ('JOB_SEEKER','EMPLOYER')),
  CONSTRAINT `ck_User_Subscriptions_status` CHECK (status IN ('PENDING','ACTIVE','PAST_DUE','CANCELLED','EXPIRED')),
  CONSTRAINT `ck_User_Subscriptions_rule1` CHECK (end_date > start_date),
  CONSTRAINT `ck_User_Subscriptions_rule2` CHECK (status <> 'CANCELLED' OR cancelled_at IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#59, module 13, associative';

-- #62 Support_Tickets (module 14: Support)
CREATE TABLE `Support_Tickets` (
  `ticket_id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `assigned_to_user_id` INT NULL,
  `payment_id` INT NULL,
  `category` VARCHAR(20) NOT NULL,
  `subject` VARCHAR(200) NOT NULL,
  `priority` VARCHAR(10) NOT NULL DEFAULT 'MEDIUM',
  `ticket_status` VARCHAR(20) NOT NULL DEFAULT 'OPEN',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `resolved_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`ticket_id`),
  KEY `ix_Support_Tickets_ticket_status_priority` (`ticket_status`,`priority`),
  KEY `ix_Support_Tickets_user_id` (`user_id`),
  KEY `ix_Support_Tickets_assigned_to_user_id` (`assigned_to_user_id`),
  KEY `ix_Support_Tickets_payment_id` (`payment_id`),
  CONSTRAINT `fk_Support_Tickets_user_id` FOREIGN KEY (`user_id`) REFERENCES `Users` (`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Support_Tickets_assigned_to_user_id` FOREIGN KEY (`assigned_to_user_id`) REFERENCES `Users` (`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Support_Tickets_payment_id` FOREIGN KEY (`payment_id`) REFERENCES `Payments` (`payment_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Support_Tickets_category` CHECK (category IN ('ACCOUNT','BILLING','TECHNICAL','OTHER')),
  CONSTRAINT `ck_Support_Tickets_priority` CHECK (priority IN ('LOW','MEDIUM','HIGH','URGENT')),
  CONSTRAINT `ck_Support_Tickets_ticket_status` CHECK (ticket_status IN ('OPEN','IN_PROGRESS','WAITING_USER','RESOLVED','CLOSED')),
  CONSTRAINT `ck_Support_Tickets_rule1` CHECK (payment_id IS NULL OR category = 'BILLING'),
  CONSTRAINT `ck_Support_Tickets_rule2` CHECK ((ticket_status IN ('RESOLVED', 'CLOSED')) = (resolved_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#62, module 14, strong';

-- ---- dependency level 3 ----------------------------------------------

-- #18 Company_Members (module 3: Companies and Recruiters)
CREATE TABLE `Company_Members` (
  `company_member_id` INT NOT NULL AUTO_INCREMENT,
  `company_id` INT NOT NULL,
  `user_id` INT NOT NULL,
  `department_id` INT NULL,
  `job_title` VARCHAR(150) NULL,
  `membership_status` VARCHAR(15) NOT NULL DEFAULT 'INVITED',
  `joined_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`company_member_id`),
  UNIQUE KEY `uq_Company_Members_company_id_user_id` (`company_id`,`user_id`),
  KEY `ix_Company_Members_user_id` (`user_id`),
  KEY `ix_Company_Members_department_id` (`department_id`),
  CONSTRAINT `fk_Company_Members_company_id` FOREIGN KEY (`company_id`) REFERENCES `Companies` (`company_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Company_Members_user_id` FOREIGN KEY (`user_id`) REFERENCES `Users` (`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Company_Members_department_id` FOREIGN KEY (`department_id`) REFERENCES `Departments` (`department_id`) ON DELETE SET NULL,
  CONSTRAINT `ck_Company_Members_membership_status` CHECK (membership_status IN ('INVITED','ACTIVE','SUSPENDED','REMOVED')),
  CONSTRAINT `ck_Company_Members_rule1` CHECK (membership_status <> 'ACTIVE' OR joined_at IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#18, module 3, associative';

-- #30 Job_Skills (module 4: Job Postings and Requirements)
CREATE TABLE `Job_Skills` (
  `job_skill_id` INT NOT NULL AUTO_INCREMENT,
  `job_id` INT NOT NULL,
  `skill_id` INT NOT NULL,
  `is_required` BOOLEAN NOT NULL DEFAULT TRUE,
  `minimum_proficiency` VARCHAR(15) NULL,
  `importance_weight` SMALLINT NOT NULL DEFAULT 1,
  PRIMARY KEY (`job_skill_id`),
  UNIQUE KEY `uq_Job_Skills_job_id_skill_id` (`job_id`,`skill_id`),
  KEY `ix_Job_Skills_skill_id` (`skill_id`),
  CONSTRAINT `fk_Job_Skills_job_id` FOREIGN KEY (`job_id`) REFERENCES `Job_Postings` (`job_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Job_Skills_skill_id` FOREIGN KEY (`skill_id`) REFERENCES `Skills` (`skill_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Job_Skills_minimum_proficiency` CHECK (minimum_proficiency IN ('BEGINNER','INTERMEDIATE','ADVANCED','EXPERT')),
  CONSTRAINT `ck_Job_Skills_rule1` CHECK (importance_weight BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#30, module 4, associative';

-- #31 Job_Requirements (module 4: Job Postings and Requirements)
CREATE TABLE `Job_Requirements` (
  `requirement_id` INT NOT NULL AUTO_INCREMENT,
  `job_id` INT NOT NULL,
  `requirement_text` VARCHAR(500) NOT NULL,
  `requirement_type` VARCHAR(20) NOT NULL,
  `is_mandatory` BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (`requirement_id`),
  UNIQUE KEY `uq_Job_Requirements_job_id_requirement_text` (`job_id`,`requirement_text`),
  CONSTRAINT `fk_Job_Requirements_job_id` FOREIGN KEY (`job_id`) REFERENCES `Job_Postings` (`job_id`) ON DELETE CASCADE,
  CONSTRAINT `ck_Job_Requirements_requirement_type` CHECK (requirement_type IN ('EDUCATION','EXPERIENCE','CERTIFICATION','LEGAL','OTHER'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#31, module 4, weak';

-- #32 Job_Locations (module 4: Job Postings and Requirements)
CREATE TABLE `Job_Locations` (
  `job_location_id` INT NOT NULL AUTO_INCREMENT,
  `job_id` INT NOT NULL,
  `city_id` INT NOT NULL,
  `company_location_id` INT NULL,
  `location_type` VARCHAR(10) NOT NULL,
  `address_text` VARCHAR(255) NULL,
  PRIMARY KEY (`job_location_id`),
  KEY `ix_Job_Locations_job_id` (`job_id`),
  KEY `ix_Job_Locations_city_id` (`city_id`),
  KEY `ix_Job_Locations_company_location_id` (`company_location_id`),
  CONSTRAINT `fk_Job_Locations_job_id` FOREIGN KEY (`job_id`) REFERENCES `Job_Postings` (`job_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Job_Locations_city_id` FOREIGN KEY (`city_id`) REFERENCES `Cities` (`city_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Job_Locations_company_location_id` FOREIGN KEY (`company_location_id`) REFERENCES `Company_Locations` (`company_location_id`) ON DELETE SET NULL,
  CONSTRAINT `ck_Job_Locations_location_type` CHECK (location_type IN ('ONSITE','REMOTE','HYBRID'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#32, module 4, strong';

-- #34 Job_Benefits (module 4: Job Postings and Requirements)
CREATE TABLE `Job_Benefits` (
  `job_benefit_id` INT NOT NULL AUTO_INCREMENT,
  `job_id` INT NOT NULL,
  `benefit_id` INT NOT NULL,
  `benefit_details` VARCHAR(500) NULL,
  PRIMARY KEY (`job_benefit_id`),
  UNIQUE KEY `uq_Job_Benefits_job_id_benefit_id` (`job_id`,`benefit_id`),
  KEY `ix_Job_Benefits_benefit_id` (`benefit_id`),
  CONSTRAINT `fk_Job_Benefits_job_id` FOREIGN KEY (`job_id`) REFERENCES `Job_Postings` (`job_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Job_Benefits_benefit_id` FOREIGN KEY (`benefit_id`) REFERENCES `Benefits` (`benefit_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#34, module 4, associative';

-- #35 Job_Questions (module 4: Job Postings and Requirements)
CREATE TABLE `Job_Questions` (
  `question_id` INT NOT NULL AUTO_INCREMENT,
  `job_id` INT NOT NULL,
  `question_text` VARCHAR(1000) NOT NULL,
  `question_type` VARCHAR(10) NOT NULL,
  `is_required` BOOLEAN NOT NULL DEFAULT TRUE,
  `display_order` SMALLINT NOT NULL,
  PRIMARY KEY (`question_id`),
  UNIQUE KEY `uq_Job_Questions_job_id_display_order` (`job_id`,`display_order`),
  CONSTRAINT `fk_Job_Questions_job_id` FOREIGN KEY (`job_id`) REFERENCES `Job_Postings` (`job_id`) ON DELETE CASCADE,
  CONSTRAINT `ck_Job_Questions_question_type` CHECK (question_type IN ('TEXT','YES_NO','NUMBER')),
  CONSTRAINT `ck_Job_Questions_rule1` CHECK (display_order >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#35, module 4, weak';

-- #36 Applications (module 5: Applications and Candidate Screening)
CREATE TABLE `Applications` (
  `application_id` INT NOT NULL AUTO_INCREMENT,
  `seeker_id` INT NOT NULL,
  `job_id` INT NOT NULL,
  `resume_id` INT NULL,
  `current_status_id` INT NOT NULL,
  `applied_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `cover_letter` TEXT NULL,
  `last_updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`application_id`),
  UNIQUE KEY `uq_Applications_seeker_id_job_id` (`seeker_id`,`job_id`),
  KEY `ix_Applications_job_id_current_status_id` (`job_id`,`current_status_id`),
  KEY `ix_Applications_resume_id` (`resume_id`),
  KEY `ix_Applications_current_status_id` (`current_status_id`),
  CONSTRAINT `fk_Applications_seeker_id` FOREIGN KEY (`seeker_id`) REFERENCES `Job_Seekers` (`seeker_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Applications_job_id` FOREIGN KEY (`job_id`) REFERENCES `Job_Postings` (`job_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Applications_resume_id` FOREIGN KEY (`resume_id`) REFERENCES `Resumes` (`resume_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Applications_current_status_id` FOREIGN KEY (`current_status_id`) REFERENCES `Application_Statuses` (`status_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#36, module 5, associative';

-- #47 Match_Scores (module 7: Job Matching and Saved Jobs)
CREATE TABLE `Match_Scores` (
  `match_score_id` BIGINT NOT NULL AUTO_INCREMENT,
  `seeker_id` INT NOT NULL,
  `job_id` INT NOT NULL,
  `skills_score` DECIMAL(5,2) NOT NULL,
  `experience_score` DECIMAL(5,2) NOT NULL,
  `location_score` DECIMAL(5,2) NOT NULL,
  `overall_score` DECIMAL(5,2) NOT NULL,
  `calculated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `algorithm_version` VARCHAR(20) NOT NULL,
  PRIMARY KEY (`match_score_id`),
  UNIQUE KEY `uq_Match_Scores_seeker_id_job_id` (`seeker_id`,`job_id`),
  KEY `ix_Match_Scores_seeker_id_overall_score` (`seeker_id`,`overall_score`),
  KEY `ix_Match_Scores_job_id` (`job_id`),
  CONSTRAINT `fk_Match_Scores_seeker_id` FOREIGN KEY (`seeker_id`) REFERENCES `Job_Seekers` (`seeker_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Match_Scores_job_id` FOREIGN KEY (`job_id`) REFERENCES `Job_Postings` (`job_id`) ON DELETE CASCADE,
  CONSTRAINT `ck_Match_Scores_rule1` CHECK (skills_score BETWEEN 0 AND 100),
  CONSTRAINT `ck_Match_Scores_rule2` CHECK (experience_score BETWEEN 0 AND 100),
  CONSTRAINT `ck_Match_Scores_rule3` CHECK (location_score BETWEEN 0 AND 100),
  CONSTRAINT `ck_Match_Scores_rule4` CHECK (overall_score BETWEEN 0 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#47, module 7, associative';

-- #48 Saved_Jobs (module 7: Job Matching and Saved Jobs)
CREATE TABLE `Saved_Jobs` (
  `saved_job_id` INT NOT NULL AUTO_INCREMENT,
  `seeker_id` INT NOT NULL,
  `job_id` INT NOT NULL,
  `saved_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`saved_job_id`),
  UNIQUE KEY `uq_Saved_Jobs_seeker_id_job_id` (`seeker_id`,`job_id`),
  KEY `ix_Saved_Jobs_job_id` (`job_id`),
  CONSTRAINT `fk_Saved_Jobs_seeker_id` FOREIGN KEY (`seeker_id`) REFERENCES `Job_Seekers` (`seeker_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Saved_Jobs_job_id` FOREIGN KEY (`job_id`) REFERENCES `Job_Postings` (`job_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#48, module 7, associative';

-- #51 Job_Views (module 9: Analytics)
CREATE TABLE `Job_Views` (
  `job_view_id` BIGINT NOT NULL AUTO_INCREMENT,
  `job_id` INT NOT NULL,
  `user_id` INT NULL,
  `viewed_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `session_reference` VARCHAR(100) NULL,
  PRIMARY KEY (`job_view_id`),
  KEY `ix_Job_Views_job_id_viewed_at` (`job_id`,`viewed_at`),
  KEY `ix_Job_Views_user_id` (`user_id`),
  CONSTRAINT `fk_Job_Views_job_id` FOREIGN KEY (`job_id`) REFERENCES `Job_Postings` (`job_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Job_Views_user_id` FOREIGN KEY (`user_id`) REFERENCES `Users` (`user_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#51, module 9, strong';

-- #56 Internship_Details (module 12: Internships and Volunteering)
CREATE TABLE `Internship_Details` (
  `internship_detail_id` INT NOT NULL AUTO_INCREMENT,
  `job_id` INT NOT NULL,
  `duration_weeks` SMALLINT NOT NULL,
  `is_paid` BOOLEAN NOT NULL,
  `monthly_stipend` DECIMAL(12,2) NULL,
  `stipend_currency_id` INT NULL,
  `academic_credit_available` BOOLEAN NOT NULL DEFAULT FALSE,
  `requires_university_enrollment` BOOLEAN NOT NULL DEFAULT FALSE,
  `may_convert_to_full_time` BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (`internship_detail_id`),
  UNIQUE KEY `uq_Internship_Details_job_id` (`job_id`),
  KEY `ix_Internship_Details_stipend_currency_id` (`stipend_currency_id`),
  CONSTRAINT `fk_Internship_Details_job_id` FOREIGN KEY (`job_id`) REFERENCES `Job_Postings` (`job_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Internship_Details_stipend_currency_id` FOREIGN KEY (`stipend_currency_id`) REFERENCES `Currencies` (`currency_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Internship_Details_rule1` CHECK (duration_weeks > 0),
  CONSTRAINT `ck_Internship_Details_rule2` CHECK ((is_paid = TRUE AND monthly_stipend > 0 AND stipend_currency_id IS NOT NULL) OR (is_paid = FALSE AND monthly_stipend IS NULL AND stipend_currency_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#56, module 12, 1:1 extension';

-- #57 Volunteer_Details (module 12: Internships and Volunteering)
CREATE TABLE `Volunteer_Details` (
  `volunteer_detail_id` INT NOT NULL AUTO_INCREMENT,
  `job_id` INT NOT NULL,
  `cause_area` VARCHAR(150) NOT NULL,
  `hours_per_week` SMALLINT NOT NULL,
  `duration_weeks` SMALLINT NOT NULL,
  `expenses_covered` BOOLEAN NOT NULL DEFAULT FALSE,
  `provides_certificate` BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (`volunteer_detail_id`),
  UNIQUE KEY `uq_Volunteer_Details_job_id` (`job_id`),
  CONSTRAINT `fk_Volunteer_Details_job_id` FOREIGN KEY (`job_id`) REFERENCES `Job_Postings` (`job_id`) ON DELETE CASCADE,
  CONSTRAINT `ck_Volunteer_Details_rule1` CHECK (hours_per_week BETWEEN 1 AND 80),
  CONSTRAINT `ck_Volunteer_Details_rule2` CHECK (duration_weeks > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#57, module 12, 1:1 extension';

-- #61 Subscription_Payments (module 13: Subscriptions and Payments)
CREATE TABLE `Subscription_Payments` (
  `subscription_payment_id` INT NOT NULL AUTO_INCREMENT,
  `subscription_id` INT NOT NULL,
  `payment_id` INT NOT NULL,
  `billing_period_start` DATE NOT NULL,
  `billing_period_end` DATE NOT NULL,
  PRIMARY KEY (`subscription_payment_id`),
  UNIQUE KEY `uq_Subscription_Payments_payment_id` (`payment_id`),
  UNIQUE KEY `uq_Subscription_Payments_subscription_id_billing_period_start` (`subscription_id`,`billing_period_start`),
  CONSTRAINT `fk_Subscription_Payments_subscription_id` FOREIGN KEY (`subscription_id`) REFERENCES `User_Subscriptions` (`subscription_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Subscription_Payments_payment_id` FOREIGN KEY (`payment_id`) REFERENCES `Payments` (`payment_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Subscription_Payments_rule1` CHECK (billing_period_end > billing_period_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#61, module 13, associative';

-- #63 Support_Ticket_Messages (module 14: Support)
CREATE TABLE `Support_Ticket_Messages` (
  `message_id` INT NOT NULL AUTO_INCREMENT,
  `ticket_id` INT NOT NULL,
  `sender_user_id` INT NOT NULL,
  `message_body` TEXT NOT NULL,
  `is_internal_note` BOOLEAN NOT NULL DEFAULT FALSE,
  `sent_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`message_id`),
  KEY `ix_Support_Ticket_Messages_ticket_id` (`ticket_id`),
  KEY `ix_Support_Ticket_Messages_sender_user_id` (`sender_user_id`),
  CONSTRAINT `fk_Support_Ticket_Messages_ticket_id` FOREIGN KEY (`ticket_id`) REFERENCES `Support_Tickets` (`ticket_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Support_Ticket_Messages_sender_user_id` FOREIGN KEY (`sender_user_id`) REFERENCES `Users` (`user_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#63, module 14, strong';

-- ---- dependency level 4 ----------------------------------------------

-- #38 Application_Status_History (module 5: Applications and Candidate Screening)
CREATE TABLE `Application_Status_History` (
  `history_id` BIGINT NOT NULL AUTO_INCREMENT,
  `application_id` INT NOT NULL,
  `status_id` INT NOT NULL,
  `changed_by_user_id` INT NOT NULL,
  `changed_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `change_note` VARCHAR(500) NULL,
  PRIMARY KEY (`history_id`),
  KEY `ix_Application_Status_History_application_id_changed_at` (`application_id`,`changed_at`),
  KEY `ix_Application_Status_History_status_id` (`status_id`),
  KEY `ix_Application_Status_History_changed_by_user_id` (`changed_by_user_id`),
  CONSTRAINT `fk_Application_Status_History_application_id` FOREIGN KEY (`application_id`) REFERENCES `Applications` (`application_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Application_Status_History_status_id` FOREIGN KEY (`status_id`) REFERENCES `Application_Statuses` (`status_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Application_Status_History_changed_by_user_id` FOREIGN KEY (`changed_by_user_id`) REFERENCES `Users` (`user_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#38, module 5, strong';

-- #39 Application_Documents (module 5: Applications and Candidate Screening)
CREATE TABLE `Application_Documents` (
  `application_document_id` INT NOT NULL AUTO_INCREMENT,
  `application_id` INT NOT NULL,
  `document_type` VARCHAR(20) NOT NULL,
  `file_name` VARCHAR(255) NOT NULL,
  `file_url` VARCHAR(500) NOT NULL,
  `uploaded_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`application_document_id`),
  KEY `ix_Application_Documents_application_id` (`application_id`),
  CONSTRAINT `fk_Application_Documents_application_id` FOREIGN KEY (`application_id`) REFERENCES `Applications` (`application_id`) ON DELETE CASCADE,
  CONSTRAINT `ck_Application_Documents_document_type` CHECK (document_type IN ('COVER_LETTER','CERTIFICATE','PORTFOLIO','ID_DOCUMENT','OTHER'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#39, module 5, strong';

-- #40 Shortlists (module 5: Applications and Candidate Screening)
CREATE TABLE `Shortlists` (
  `shortlist_id` INT NOT NULL AUTO_INCREMENT,
  `application_id` INT NOT NULL,
  `created_by_user_id` INT NOT NULL,
  `shortlisted_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `shortlist_note` VARCHAR(500) NULL,
  PRIMARY KEY (`shortlist_id`),
  UNIQUE KEY `uq_Shortlists_application_id` (`application_id`),
  KEY `ix_Shortlists_created_by_user_id` (`created_by_user_id`),
  CONSTRAINT `fk_Shortlists_application_id` FOREIGN KEY (`application_id`) REFERENCES `Applications` (`application_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Shortlists_created_by_user_id` FOREIGN KEY (`created_by_user_id`) REFERENCES `Users` (`user_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#40, module 5, 1:1 extension';

-- #41 Application_Answers (module 5: Applications and Candidate Screening)
CREATE TABLE `Application_Answers` (
  `answer_id` INT NOT NULL AUTO_INCREMENT,
  `application_id` INT NOT NULL,
  `question_id` INT NOT NULL,
  `answer_text` TEXT NOT NULL,
  `answered_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`answer_id`),
  UNIQUE KEY `uq_Application_Answers_application_id_question_id` (`application_id`,`question_id`),
  KEY `ix_Application_Answers_question_id` (`question_id`),
  CONSTRAINT `fk_Application_Answers_application_id` FOREIGN KEY (`application_id`) REFERENCES `Applications` (`application_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Application_Answers_question_id` FOREIGN KEY (`question_id`) REFERENCES `Job_Questions` (`question_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#41, module 5, associative';

-- #43 Interviews (module 6: Interviews and Hiring Decisions)
CREATE TABLE `Interviews` (
  `interview_id` INT NOT NULL AUTO_INCREMENT,
  `application_id` INT NOT NULL,
  `interview_type_id` INT NOT NULL,
  `scheduled_start` TIMESTAMP NOT NULL,
  `scheduled_end` TIMESTAMP NOT NULL,
  `interview_mode` VARCHAR(15) NOT NULL,
  `location_text` VARCHAR(255) NULL,
  `meeting_url` VARCHAR(500) NULL,
  `interview_status` VARCHAR(15) NOT NULL DEFAULT 'SCHEDULED',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`interview_id`),
  KEY `ix_Interviews_scheduled_start` (`scheduled_start`),
  KEY `ix_Interviews_application_id` (`application_id`),
  KEY `ix_Interviews_interview_type_id` (`interview_type_id`),
  CONSTRAINT `fk_Interviews_application_id` FOREIGN KEY (`application_id`) REFERENCES `Applications` (`application_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Interviews_interview_type_id` FOREIGN KEY (`interview_type_id`) REFERENCES `Interview_Types` (`interview_type_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Interviews_interview_mode` CHECK (interview_mode IN ('IN_PERSON','VIDEO','PHONE')),
  CONSTRAINT `ck_Interviews_interview_status` CHECK (interview_status IN ('SCHEDULED','COMPLETED','CANCELLED','NO_SHOW')),
  CONSTRAINT `ck_Interviews_rule1` CHECK (scheduled_end > scheduled_start),
  CONSTRAINT `ck_Interviews_rule2` CHECK (interview_mode <> 'IN_PERSON' OR location_text IS NOT NULL),
  CONSTRAINT `ck_Interviews_rule3` CHECK (interview_mode <> 'VIDEO' OR meeting_url IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#43, module 6, strong';

-- #46 Offers (module 6: Interviews and Hiring Decisions)
CREATE TABLE `Offers` (
  `offer_id` INT NOT NULL AUTO_INCREMENT,
  `application_id` INT NOT NULL,
  `issued_by_user_id` INT NOT NULL,
  `offered_salary` DECIMAL(12,2) NULL,
  `currency_id` INT NULL,
  `employment_type` VARCHAR(15) NOT NULL,
  `offer_date` DATE NOT NULL,
  `expiry_date` DATE NULL,
  `offer_status` VARCHAR(15) NOT NULL DEFAULT 'PENDING',
  `accepted_at` TIMESTAMP NULL DEFAULT NULL,
  `terms_summary` TEXT NULL,
  `uq_pending_application` INT GENERATED ALWAYS AS (CASE WHEN offer_status = 'PENDING' THEN application_id ELSE NULL END) STORED,
  PRIMARY KEY (`offer_id`),
  UNIQUE KEY `uq_Offers_uq_pending_application` (`uq_pending_application`),
  KEY `ix_Offers_application_id` (`application_id`),
  KEY `ix_Offers_issued_by_user_id` (`issued_by_user_id`),
  KEY `ix_Offers_currency_id` (`currency_id`),
  CONSTRAINT `fk_Offers_application_id` FOREIGN KEY (`application_id`) REFERENCES `Applications` (`application_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Offers_issued_by_user_id` FOREIGN KEY (`issued_by_user_id`) REFERENCES `Users` (`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_Offers_currency_id` FOREIGN KEY (`currency_id`) REFERENCES `Currencies` (`currency_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Offers_employment_type` CHECK (employment_type IN ('FULL_TIME','PART_TIME','CONTRACT','INTERNSHIP','VOLUNTEER','FREELANCE')),
  CONSTRAINT `ck_Offers_offer_status` CHECK (offer_status IN ('PENDING','ACCEPTED','DECLINED','EXPIRED','WITHDRAWN')),
  CONSTRAINT `ck_Offers_rule1` CHECK (offered_salary IS NULL OR offered_salary > 0),
  CONSTRAINT `ck_Offers_rule2` CHECK ((offered_salary IS NULL) = (currency_id IS NULL)),
  CONSTRAINT `ck_Offers_rule3` CHECK (expiry_date IS NULL OR expiry_date >= offer_date),
  CONSTRAINT `ck_Offers_rule4` CHECK ((offer_status = 'ACCEPTED') = (accepted_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#46, module 6, strong';

-- ---- dependency level 5 ----------------------------------------------

-- #44 Interview_Panelists (module 6: Interviews and Hiring Decisions)
CREATE TABLE `Interview_Panelists` (
  `interview_panelist_id` INT NOT NULL AUTO_INCREMENT,
  `interview_id` INT NOT NULL,
  `user_id` INT NOT NULL,
  `panelist_role` VARCHAR(15) NOT NULL DEFAULT 'PANELIST',
  `invitation_status` VARCHAR(15) NOT NULL DEFAULT 'PENDING',
  PRIMARY KEY (`interview_panelist_id`),
  UNIQUE KEY `uq_Interview_Panelists_interview_id_user_id` (`interview_id`,`user_id`),
  KEY `ix_Interview_Panelists_user_id` (`user_id`),
  CONSTRAINT `fk_Interview_Panelists_interview_id` FOREIGN KEY (`interview_id`) REFERENCES `Interviews` (`interview_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_Interview_Panelists_user_id` FOREIGN KEY (`user_id`) REFERENCES `Users` (`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `ck_Interview_Panelists_panelist_role` CHECK (panelist_role IN ('LEAD','PANELIST','OBSERVER')),
  CONSTRAINT `ck_Interview_Panelists_invitation_status` CHECK (invitation_status IN ('PENDING','ACCEPTED','DECLINED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#44, module 6, associative';

-- ---- dependency level 6 ----------------------------------------------

-- #45 Interview_Feedback (module 6: Interviews and Hiring Decisions)
CREATE TABLE `Interview_Feedback` (
  `feedback_id` INT NOT NULL AUTO_INCREMENT,
  `interview_panelist_id` INT NOT NULL,
  `technical_score` SMALLINT NULL,
  `communication_score` SMALLINT NULL,
  `overall_score` SMALLINT NOT NULL,
  `recommendation` VARCHAR(20) NOT NULL,
  `comments` TEXT NULL,
  `submitted_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`feedback_id`),
  UNIQUE KEY `uq_Interview_Feedback_interview_panelist_id` (`interview_panelist_id`),
  CONSTRAINT `fk_Interview_Feedback_interview_panelist_id` FOREIGN KEY (`interview_panelist_id`) REFERENCES `Interview_Panelists` (`interview_panelist_id`) ON DELETE CASCADE,
  CONSTRAINT `ck_Interview_Feedback_recommendation` CHECK (recommendation IN ('STRONG_HIRE','HIRE','NO_HIRE','STRONG_NO_HIRE')),
  CONSTRAINT `ck_Interview_Feedback_rule1` CHECK (technical_score IS NULL OR technical_score BETWEEN 1 AND 5),
  CONSTRAINT `ck_Interview_Feedback_rule2` CHECK (communication_score IS NULL OR communication_score BETWEEN 1 AND 5),
  CONSTRAINT `ck_Interview_Feedback_rule3` CHECK (overall_score BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='#45, module 6, 1:1 extension';


-- =============================================================================
-- 3-4. ROUTINES, TRIGGERS, PROCEDURES AND VIEWS
-- =============================================================================

DELIMITER $$

-- =============================================================================
-- 1. HELPER ROUTINES
--    sp_assert raises error 45000 only when the condition is FALSE (0).
--    NULL means "referenced row does not exist"; the foreign key reports that.
-- =============================================================================

CREATE PROCEDURE sp_assert(IN p_ok TINYINT, IN p_msg VARCHAR(255))
BEGIN
  IF p_ok = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = p_msg;
  END IF;
END$$

CREATE FUNCTION fn_has_role(p_user_id INT, p_role_name VARCHAR(50))
RETURNS TINYINT READS SQL DATA
BEGIN
  RETURN EXISTS (SELECT 1 FROM User_Roles ur
                   JOIN Roles r ON r.role_id = ur.role_id
                  WHERE ur.user_id = p_user_id AND r.role_name = p_role_name);
END$$

-- Active company member, or recruiter with an ACTIVE Recruiter_Clients row
-- whose date range covers today (publisher rule C6 and rules C14, C18, C19).
CREATE FUNCTION fn_can_act_for_company(p_user_id INT, p_company_id INT)
RETURNS TINYINT READS SQL DATA
BEGIN
  RETURN EXISTS (SELECT 1 FROM Company_Members cm
                  WHERE cm.user_id = p_user_id AND cm.company_id = p_company_id
                    AND cm.membership_status = 'ACTIVE')
      OR EXISTS (SELECT 1 FROM Recruiters r
                   JOIN Recruiter_Clients rc ON rc.recruiter_id = r.recruiter_id
                  WHERE r.user_id = p_user_id AND rc.company_id = p_company_id
                    AND rc.relationship_status = 'ACTIVE'
                    AND rc.start_date <= CURDATE()
                    AND (rc.end_date IS NULL OR rc.end_date >= CURDATE()));
END$$

CREATE FUNCTION fn_job_company(p_job_id INT)
RETURNS INT READS SQL DATA
BEGIN
  RETURN (SELECT company_id FROM Job_Postings WHERE job_id = p_job_id);
END$$

CREATE FUNCTION fn_job_type_by_id(p_job_type_id INT)
RETURNS VARCHAR(50) READS SQL DATA
BEGIN
  RETURN (SELECT type_name FROM Job_Types WHERE job_type_id = p_job_type_id);
END$$

CREATE FUNCTION fn_job_type(p_job_id INT)
RETURNS VARCHAR(50) READS SQL DATA
BEGIN
  RETURN (SELECT jt.type_name FROM Job_Postings j
            JOIN Job_Types jt ON jt.job_type_id = j.job_type_id
           WHERE j.job_id = p_job_id);
END$$

CREATE FUNCTION fn_job_open(p_job_id INT)
RETURNS TINYINT READS SQL DATA
BEGIN
  RETURN EXISTS (SELECT 1 FROM Job_Postings
                  WHERE job_id = p_job_id AND publication_status = 'PUBLISHED'
                    AND (application_deadline IS NULL OR application_deadline >= NOW()));
END$$

CREATE FUNCTION fn_app_company(p_application_id INT)
RETURNS INT READS SQL DATA
BEGIN
  RETURN (SELECT j.company_id FROM Applications a
            JOIN Job_Postings j ON j.job_id = a.job_id
           WHERE a.application_id = p_application_id);
END$$

CREATE FUNCTION fn_app_job(p_application_id INT)
RETURNS INT READS SQL DATA
BEGIN
  RETURN (SELECT job_id FROM Applications WHERE application_id = p_application_id);
END$$

CREATE FUNCTION fn_app_seeker_user(p_application_id INT)
RETURNS INT READS SQL DATA
BEGIN
  RETURN (SELECT js.user_id FROM Applications a
            JOIN Job_Seekers js ON js.seeker_id = a.seeker_id
           WHERE a.application_id = p_application_id);
END$$

CREATE FUNCTION fn_app_is_terminal(p_application_id INT)
RETURNS TINYINT READS SQL DATA
BEGIN
  RETURN (SELECT s.is_terminal FROM Applications a
            JOIN Application_Statuses s ON s.status_id = a.current_status_id
           WHERE a.application_id = p_application_id);
END$$

CREATE FUNCTION fn_latest_status(p_application_id INT)
RETURNS INT READS SQL DATA
BEGIN
  RETURN (SELECT status_id FROM Application_Status_History
           WHERE application_id = p_application_id
           ORDER BY history_id DESC LIMIT 1);
END$$

CREATE FUNCTION fn_status_name(p_status_id INT)
RETURNS VARCHAR(50) READS SQL DATA
BEGIN
  RETURN (SELECT status_name FROM Application_Statuses WHERE status_id = p_status_id);
END$$

CREATE FUNCTION fn_resume_owner(p_resume_id INT)
RETURNS INT READS SQL DATA
BEGIN
  RETURN (SELECT seeker_id FROM Resumes WHERE resume_id = p_resume_id);
END$$

CREATE FUNCTION fn_dept_company(p_department_id INT)
RETURNS INT READS SQL DATA
BEGIN
  RETURN (SELECT company_id FROM Departments WHERE department_id = p_department_id);
END$$

CREATE FUNCTION fn_recruiter_type(p_recruiter_id INT)
RETURNS VARCHAR(15) READS SQL DATA
BEGIN
  RETURN (SELECT recruiter_type FROM Recruiters WHERE recruiter_id = p_recruiter_id);
END$$

CREATE FUNCTION fn_question_job(p_question_id INT)
RETURNS INT READS SQL DATA
BEGIN
  RETURN (SELECT job_id FROM Job_Questions WHERE question_id = p_question_id);
END$$

CREATE FUNCTION fn_interview_company(p_interview_id INT)
RETURNS INT READS SQL DATA
BEGIN
  RETURN (SELECT j.company_id FROM Interviews i
            JOIN Applications a ON a.application_id = i.application_id
            JOIN Job_Postings j ON j.job_id = a.job_id
           WHERE i.interview_id = p_interview_id);
END$$

CREATE FUNCTION fn_payment_user(p_payment_id INT)
RETURNS INT READS SQL DATA
BEGIN
  RETURN (SELECT user_id FROM Payments WHERE payment_id = p_payment_id);
END$$

CREATE FUNCTION fn_subscription_user(p_subscription_id INT)
RETURNS INT READS SQL DATA
BEGIN
  RETURN (SELECT user_id FROM User_Subscriptions WHERE subscription_id = p_subscription_id);
END$$

CREATE FUNCTION fn_ticket_owner(p_ticket_id INT)
RETURNS INT READS SQL DATA
BEGIN
  RETURN (SELECT user_id FROM Support_Tickets WHERE ticket_id = p_ticket_id);
END$$

-- C22: JOB_SEEKER needs a Job_Seekers profile; EMPLOYER needs a
-- Company_Members or Recruiters record.
CREATE FUNCTION fn_user_matches_audience(p_user_id INT, p_audience VARCHAR(20))
RETURNS TINYINT READS SQL DATA
BEGIN
  IF p_audience = 'JOB_SEEKER' THEN
    RETURN EXISTS (SELECT 1 FROM Job_Seekers WHERE user_id = p_user_id);
  END IF;
  RETURN EXISTS (SELECT 1 FROM Company_Members WHERE user_id = p_user_id)
      OR EXISTS (SELECT 1 FROM Recruiters WHERE user_id = p_user_id);
END$$

-- C23: the employer's ACTIVE plan limits how many PUBLISHED postings the user
-- may have. NULL limit (or no active employer plan) means unlimited.
CREATE FUNCTION fn_publish_quota_ok(p_user_id INT, p_exclude_job_id INT)
RETURNS TINYINT READS SQL DATA
BEGIN
  DECLARE v_max INT DEFAULT NULL;
  SELECT p.max_active_jobs INTO v_max
    FROM User_Subscriptions s
    JOIN Subscription_Plans p ON p.plan_id = s.plan_id
   WHERE s.user_id = p_user_id AND s.target_audience = 'EMPLOYER' AND s.status = 'ACTIVE'
   LIMIT 1;
  IF v_max IS NULL THEN
    RETURN 1;
  END IF;
  RETURN (SELECT COUNT(*) FROM Job_Postings
           WHERE posted_by_user_id = p_user_id AND publication_status = 'PUBLISHED'
             AND job_id <> p_exclude_job_id) < v_max;
END$$

-- Appendix D status lifecycles. Same state is always allowed (no change).
CREATE FUNCTION fn_valid_transition(p_kind VARCHAR(10), p_old VARCHAR(30), p_new VARCHAR(30))
RETURNS TINYINT DETERMINISTIC
BEGIN
  RETURN (p_old = p_new)
      OR (CONCAT(p_kind, ':', p_old, '>', p_new) IN (
           'APP:Submitted>Under Review',  'APP:Submitted>Withdrawn',
           'APP:Under Review>Shortlisted','APP:Under Review>Rejected', 'APP:Under Review>Withdrawn',
           'APP:Shortlisted>Interview',   'APP:Shortlisted>Rejected',  'APP:Shortlisted>Withdrawn',
           'APP:Interview>Offered',       'APP:Interview>Rejected',    'APP:Interview>Withdrawn',
           'APP:Offered>Hired',           'APP:Offered>Rejected',      'APP:Offered>Withdrawn',
           'JOB:DRAFT>PUBLISHED', 'JOB:DRAFT>ARCHIVED', 'JOB:PUBLISHED>CLOSED',
           'JOB:PUBLISHED>ARCHIVED', 'JOB:CLOSED>PUBLISHED', 'JOB:CLOSED>ARCHIVED',
           'MEM:INVITED>ACTIVE', 'MEM:INVITED>REMOVED', 'MEM:ACTIVE>SUSPENDED',
           'MEM:ACTIVE>REMOVED', 'MEM:SUSPENDED>ACTIVE', 'MEM:SUSPENDED>REMOVED',
           'INT:SCHEDULED>COMPLETED', 'INT:SCHEDULED>CANCELLED', 'INT:SCHEDULED>NO_SHOW',
           'OFF:PENDING>ACCEPTED', 'OFF:PENDING>DECLINED', 'OFF:PENDING>EXPIRED', 'OFF:PENDING>WITHDRAWN',
           'SUB:PENDING>ACTIVE', 'SUB:PENDING>CANCELLED', 'SUB:ACTIVE>PAST_DUE',
           'SUB:ACTIVE>CANCELLED', 'SUB:ACTIVE>EXPIRED', 'SUB:PAST_DUE>ACTIVE',
           'SUB:PAST_DUE>CANCELLED', 'SUB:PAST_DUE>EXPIRED',
           'PAY:PENDING>SUCCEEDED', 'PAY:PENDING>FAILED', 'PAY:SUCCEEDED>REFUNDED',
           'TKT:OPEN>IN_PROGRESS', 'TKT:OPEN>CLOSED', 'TKT:IN_PROGRESS>WAITING_USER',
           'TKT:IN_PROGRESS>RESOLVED', 'TKT:WAITING_USER>IN_PROGRESS',
           'TKT:WAITING_USER>RESOLVED', 'TKT:WAITING_USER>CLOSED',
           'TKT:RESOLVED>CLOSED', 'TKT:RESOLVED>IN_PROGRESS'));
END$$

-- =============================================================================
-- 2. TRIGGERS (Appendix C cross-table rules, Appendix D lifecycles)
-- =============================================================================

-- Users: e-mail is stored in lower case (uniqueness is case-insensitive).
CREATE TRIGGER trg_Users_bi BEFORE INSERT ON Users FOR EACH ROW
  SET NEW.email = LOWER(TRIM(NEW.email))$$
CREATE TRIGGER trg_Users_bu BEFORE UPDATE ON Users FOR EACH ROW
  SET NEW.email = LOWER(TRIM(NEW.email))$$

-- C1 / C3: profile creation assigns the matching role.
CREATE TRIGGER trg_Job_Seekers_ai AFTER INSERT ON Job_Seekers FOR EACH ROW
  INSERT IGNORE INTO User_Roles (user_id, role_id)
  SELECT NEW.user_id, role_id FROM Roles WHERE role_name = 'Job Seeker'$$

CREATE TRIGGER trg_Recruiters_ai AFTER INSERT ON Recruiters FOR EACH ROW
  INSERT IGNORE INTO User_Roles (user_id, role_id)
  SELECT NEW.user_id, role_id FROM Roles WHERE role_name = 'Recruiter'$$

-- At most one default resume per seeker (partial UNIQUE).
CREATE TRIGGER trg_Resumes_bi BEFORE INSERT ON Resumes FOR EACH ROW
BEGIN
  IF NEW.is_default = 1 AND EXISTS (SELECT 1 FROM Resumes
                                     WHERE seeker_id = NEW.seeker_id AND is_default = 1) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A seeker can have at most one default resume';
  END IF;
END$$

CREATE TRIGGER trg_Resumes_bu BEFORE UPDATE ON Resumes FOR EACH ROW
BEGIN
  IF NEW.is_default = 1 AND EXISTS (SELECT 1 FROM Resumes
                                     WHERE seeker_id = NEW.seeker_id AND is_default = 1
                                       AND resume_id <> NEW.resume_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A seeker can have at most one default resume';
  END IF;
END$$

-- At most one headquarters per company (partial UNIQUE).
CREATE TRIGGER trg_Company_Locations_bi BEFORE INSERT ON Company_Locations FOR EACH ROW
BEGIN
  IF NEW.is_headquarters = 1 AND EXISTS (SELECT 1 FROM Company_Locations
                                          WHERE company_id = NEW.company_id AND is_headquarters = 1) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A company can have at most one headquarters';
  END IF;
END$$

CREATE TRIGGER trg_Company_Locations_bu BEFORE UPDATE ON Company_Locations FOR EACH ROW
BEGIN
  IF NEW.is_headquarters = 1 AND EXISTS (SELECT 1 FROM Company_Locations
                                          WHERE company_id = NEW.company_id AND is_headquarters = 1
                                            AND company_location_id <> NEW.company_location_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A company can have at most one headquarters';
  END IF;
END$$

-- C2: department must belong to the same company. D: membership lifecycle.
CREATE TRIGGER trg_Company_Members_bi BEFORE INSERT ON Company_Members FOR EACH ROW
  CALL sp_assert(NEW.department_id IS NULL OR fn_dept_company(NEW.department_id) = NEW.company_id,
                 'C2: department_id must belong to the same company')$$

CREATE TRIGGER trg_Company_Members_bu BEFORE UPDATE ON Company_Members FOR EACH ROW
BEGIN
  CALL sp_assert(NEW.department_id IS NULL OR fn_dept_company(NEW.department_id) = NEW.company_id,
                 'C2: department_id must belong to the same company');
  CALL sp_assert(fn_valid_transition('MEM', OLD.membership_status, NEW.membership_status),
                 'D: invalid membership_status transition');
END$$

-- C4: AGENCY recruiters need an agency, other recruiters must not have one.
CREATE TRIGGER trg_Recruiter_Clients_bi BEFORE INSERT ON Recruiter_Clients FOR EACH ROW
  CALL sp_assert((fn_recruiter_type(NEW.recruiter_id) = 'AGENCY') = (NEW.agency_id IS NOT NULL),
                 'C4: agency_id is required for AGENCY recruiters and must be NULL otherwise')$$

CREATE TRIGGER trg_Recruiter_Clients_bu BEFORE UPDATE ON Recruiter_Clients FOR EACH ROW
  CALL sp_assert((fn_recruiter_type(NEW.recruiter_id) = 'AGENCY') = (NEW.agency_id IS NOT NULL),
                 'C4: agency_id is required for AGENCY recruiters and must be NULL otherwise')$$

-- C5: no cycles in the category hierarchy (a category cannot be its own parent).
-- A CHECK cannot be used for the self-parent test because category_id is AUTO_INCREMENT.
CREATE TRIGGER trg_Job_Categories_bi BEFORE INSERT ON Job_Categories FOR EACH ROW
BEGIN
  IF NEW.category_id IS NOT NULL AND NEW.category_id <> 0
     AND NEW.parent_category_id = NEW.category_id THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'C5: a category cannot be its own parent';
  END IF;
END$$

CREATE TRIGGER trg_Job_Categories_bu BEFORE UPDATE ON Job_Categories FOR EACH ROW
BEGIN
  DECLARE v_cur INT;
  DECLARE v_depth INT DEFAULT 0;
  SET v_cur = NEW.parent_category_id;
  WHILE v_cur IS NOT NULL AND v_depth < 100 DO
    IF v_cur = NEW.category_id THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'C5: the category parent chain must not contain cycles';
    END IF;
    SELECT parent_category_id INTO v_cur FROM Job_Categories WHERE category_id = v_cur;
    SET v_depth = v_depth + 1;
  END WHILE;
END$$

-- C6, C7, C23 and the publication lifecycle.
CREATE TRIGGER trg_Job_Postings_bi BEFORE INSERT ON Job_Postings FOR EACH ROW
BEGIN
  DECLARE v_type VARCHAR(50);
  SET v_type = fn_job_type_by_id(NEW.job_type_id);
  CALL sp_assert(fn_can_act_for_company(NEW.posted_by_user_id, NEW.company_id),
                 'C6: posted_by_user_id must be an active company member or an authorised recruiter of the company');
  CALL sp_assert(v_type NOT IN ('Internship', 'Volunteering')
                 OR (NEW.minimum_salary IS NULL AND NEW.maximum_salary IS NULL AND NEW.currency_id IS NULL),
                 'C7: Internship and Volunteering jobs carry no salary or currency (pay lives in Internship_Details)');
  IF NEW.publication_status = 'PUBLISHED' THEN
    IF NEW.posted_at IS NULL THEN
      SET NEW.posted_at = NOW();
    END IF;
    CALL sp_assert(fn_publish_quota_ok(NEW.posted_by_user_id, 0),
                   'C23: the active subscription plan does not allow more published jobs');
  END IF;
END$$

CREATE TRIGGER trg_Job_Postings_bu BEFORE UPDATE ON Job_Postings FOR EACH ROW
BEGIN
  DECLARE v_type VARCHAR(50);
  SET v_type = fn_job_type_by_id(NEW.job_type_id);
  IF NEW.posted_by_user_id <> OLD.posted_by_user_id OR NEW.company_id <> OLD.company_id THEN
    CALL sp_assert(fn_can_act_for_company(NEW.posted_by_user_id, NEW.company_id),
                   'C6: posted_by_user_id must be an active company member or an authorised recruiter of the company');
  END IF;
  CALL sp_assert(fn_valid_transition('JOB', OLD.publication_status, NEW.publication_status),
                 'D: invalid publication_status transition');
  CALL sp_assert(v_type NOT IN ('Internship', 'Volunteering')
                 OR (NEW.minimum_salary IS NULL AND NEW.maximum_salary IS NULL AND NEW.currency_id IS NULL),
                 'C7: Internship and Volunteering jobs carry no salary or currency (pay lives in Internship_Details)');
  IF NEW.job_type_id <> OLD.job_type_id THEN
    IF v_type <> 'Internship' AND EXISTS (SELECT 1 FROM Internship_Details WHERE job_id = NEW.job_id) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'C8: job has Internship_Details, so its type must stay Internship';
    END IF;
    IF v_type <> 'Volunteering' AND EXISTS (SELECT 1 FROM Volunteer_Details WHERE job_id = NEW.job_id) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'C8: job has Volunteer_Details, so its type must stay Volunteering';
    END IF;
  END IF;
  IF NEW.publication_status = 'PUBLISHED' THEN
    IF NEW.posted_at IS NULL THEN
      SET NEW.posted_at = NOW();
    END IF;
    IF OLD.publication_status <> 'PUBLISHED' THEN
      CALL sp_assert(fn_publish_quota_ok(NEW.posted_by_user_id, NEW.job_id),
                     'C23: the active subscription plan does not allow more published jobs');
    END IF;
  END IF;
END$$

-- C9: a synonym must not equal a canonical skill name.
CREATE TRIGGER trg_Skill_Synonyms_bi BEFORE INSERT ON Skill_Synonyms FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM Skills WHERE skill_name = NEW.synonym_name) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'C9: a synonym must not equal an existing skill name';
  END IF;
END$$

CREATE TRIGGER trg_Skill_Synonyms_bu BEFORE UPDATE ON Skill_Synonyms FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM Skills WHERE skill_name = NEW.synonym_name) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'C9: a synonym must not equal an existing skill name';
  END IF;
END$$

-- C10: company_location must belong to the job's company and match city_id.
CREATE TRIGGER trg_Job_Locations_bi BEFORE INSERT ON Job_Locations FOR EACH ROW
BEGIN
  IF NEW.company_location_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM Company_Locations cl
        WHERE cl.company_location_id = NEW.company_location_id
          AND cl.company_id = fn_job_company(NEW.job_id)
          AND cl.city_id = NEW.city_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'C10: company_location_id must belong to the job company and its city must equal city_id';
  END IF;
END$$

CREATE TRIGGER trg_Job_Locations_bu BEFORE UPDATE ON Job_Locations FOR EACH ROW
BEGIN
  IF NEW.company_location_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM Company_Locations cl
        WHERE cl.company_location_id = NEW.company_location_id
          AND cl.company_id = fn_job_company(NEW.job_id)
          AND cl.city_id = NEW.city_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'C10: company_location_id must belong to the job company and its city must equal city_id';
  END IF;
END$$

-- C11, C12 on creation; the initial history row is written by the AFTER trigger (C13).
CREATE TRIGGER trg_Applications_bi BEFORE INSERT ON Applications FOR EACH ROW
BEGIN
  CALL sp_assert(NEW.resume_id IS NULL OR fn_resume_owner(NEW.resume_id) = NEW.seeker_id,
                 'C11: resume_id must belong to the same seeker');
  CALL sp_assert(fn_job_open(NEW.job_id),
                 'C12: the job must be PUBLISHED and its application deadline must not have passed');
END$$

CREATE TRIGGER trg_Applications_ai AFTER INSERT ON Applications FOR EACH ROW
  INSERT INTO Application_Status_History (application_id, status_id, changed_by_user_id, change_note)
  SELECT NEW.application_id, NEW.current_status_id, js.user_id, 'Application submitted'
    FROM Job_Seekers js WHERE js.seeker_id = NEW.seeker_id$$

-- C13: current_status_id may only change to the latest history status.
CREATE TRIGGER trg_Applications_bu BEFORE UPDATE ON Applications FOR EACH ROW
BEGIN
  IF NEW.resume_id IS NOT NULL
     AND (NOT (NEW.resume_id <=> OLD.resume_id) OR NEW.seeker_id <> OLD.seeker_id) THEN
    CALL sp_assert(fn_resume_owner(NEW.resume_id) = NEW.seeker_id,
                   'C11: resume_id must belong to the same seeker');
  END IF;
  IF NEW.current_status_id <> OLD.current_status_id THEN
    CALL sp_assert(fn_latest_status(NEW.application_id) = NEW.current_status_id,
                   'C13: current_status_id must equal the latest Application_Status_History row (use sp_change_application_status)');
  END IF;
END$$

-- Application_Status_History: append-only, valid transitions only.
CREATE TRIGGER trg_Application_Status_History_bi BEFORE INSERT ON Application_Status_History FOR EACH ROW
BEGIN
  DECLARE v_prev INT;
  SET v_prev = fn_latest_status(NEW.application_id);
  IF v_prev IS NOT NULL THEN
    CALL sp_assert(fn_valid_transition('APP', fn_status_name(v_prev), fn_status_name(NEW.status_id)),
                   'D: invalid application status transition');
  END IF;
END$$

CREATE TRIGGER trg_Application_Status_History_bu BEFORE UPDATE ON Application_Status_History FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Application_Status_History is append-only'$$

CREATE TRIGGER trg_Application_Status_History_bd BEFORE DELETE ON Application_Status_History FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Application_Status_History is append-only'$$

-- C14: shortlist author must act for the job's company.
CREATE TRIGGER trg_Shortlists_bi BEFORE INSERT ON Shortlists FOR EACH ROW
  CALL sp_assert(fn_can_act_for_company(NEW.created_by_user_id, fn_app_company(NEW.application_id)),
                 'C14: created_by_user_id must be a company member or linked recruiter of the job company')$$

CREATE TRIGGER trg_Shortlists_bu BEFORE UPDATE ON Shortlists FOR EACH ROW
  CALL sp_assert(fn_can_act_for_company(NEW.created_by_user_id, fn_app_company(NEW.application_id)),
                 'C14: created_by_user_id must be a company member or linked recruiter of the job company')$$

-- C15: the answered question must belong to the application's job.
CREATE TRIGGER trg_Application_Answers_bi BEFORE INSERT ON Application_Answers FOR EACH ROW
  CALL sp_assert(fn_question_job(NEW.question_id) = fn_app_job(NEW.application_id),
                 'C15: question_id must belong to the job of the application')$$

CREATE TRIGGER trg_Application_Answers_bu BEFORE UPDATE ON Application_Answers FOR EACH ROW
  CALL sp_assert(fn_question_job(NEW.question_id) = fn_app_job(NEW.application_id),
                 'C15: question_id must belong to the job of the application')$$

-- C17 and the interview lifecycle.
CREATE TRIGGER trg_Interviews_bi BEFORE INSERT ON Interviews FOR EACH ROW
  CALL sp_assert(fn_app_is_terminal(NEW.application_id) = 0,
                 'C17: an interview cannot be scheduled for an application in a terminal status')$$

CREATE TRIGGER trg_Interviews_bu BEFORE UPDATE ON Interviews FOR EACH ROW
BEGIN
  IF NEW.application_id <> OLD.application_id THEN
    CALL sp_assert(fn_app_is_terminal(NEW.application_id) = 0,
                   'C17: an interview cannot be scheduled for an application in a terminal status');
  END IF;
  CALL sp_assert(fn_valid_transition('INT', OLD.interview_status, NEW.interview_status),
                 'D: invalid interview_status transition');
END$$

-- C18: panelist must act for the job's company.
CREATE TRIGGER trg_Interview_Panelists_bi BEFORE INSERT ON Interview_Panelists FOR EACH ROW
  CALL sp_assert(fn_can_act_for_company(NEW.user_id, fn_interview_company(NEW.interview_id)),
                 'C18: the panelist must be a company member or linked recruiter of the job company')$$

CREATE TRIGGER trg_Interview_Panelists_bu BEFORE UPDATE ON Interview_Panelists FOR EACH ROW
  CALL sp_assert(fn_can_act_for_company(NEW.user_id, fn_interview_company(NEW.interview_id)),
                 'C18: the panelist must be a company member or linked recruiter of the job company')$$

-- C19, accepted_at bookkeeping and the offer lifecycle.
CREATE TRIGGER trg_Offers_bi BEFORE INSERT ON Offers FOR EACH ROW
BEGIN
  CALL sp_assert(fn_can_act_for_company(NEW.issued_by_user_id, fn_app_company(NEW.application_id)),
                 'C19: issued_by_user_id must be a company member or linked recruiter of the job company');
  IF NEW.offer_status = 'ACCEPTED' AND NEW.accepted_at IS NULL THEN
    SET NEW.accepted_at = NOW();
  END IF;
END$$

CREATE TRIGGER trg_Offers_bu BEFORE UPDATE ON Offers FOR EACH ROW
BEGIN
  CALL sp_assert(fn_can_act_for_company(NEW.issued_by_user_id, fn_app_company(NEW.application_id)),
                 'C19: issued_by_user_id must be a company member or linked recruiter of the job company');
  CALL sp_assert(fn_valid_transition('OFF', OLD.offer_status, NEW.offer_status),
                 'D: invalid offer_status transition');
  IF NEW.offer_status = 'ACCEPTED' AND NEW.accepted_at IS NULL THEN
    SET NEW.accepted_at = NOW();
  END IF;
END$$

-- C20 / C21: detail tables only for the matching job type.
CREATE TRIGGER trg_Internship_Details_bi BEFORE INSERT ON Internship_Details FOR EACH ROW
  CALL sp_assert(fn_job_type(NEW.job_id) = 'Internship',
                 'C20: the referenced job must have job type Internship')$$

CREATE TRIGGER trg_Internship_Details_bu BEFORE UPDATE ON Internship_Details FOR EACH ROW
  CALL sp_assert(fn_job_type(NEW.job_id) = 'Internship',
                 'C20: the referenced job must have job type Internship')$$

CREATE TRIGGER trg_Volunteer_Details_bi BEFORE INSERT ON Volunteer_Details FOR EACH ROW
  CALL sp_assert(fn_job_type(NEW.job_id) = 'Volunteering',
                 'C21: the referenced job must have job type Volunteering')$$

CREATE TRIGGER trg_Volunteer_Details_bu BEFORE UPDATE ON Volunteer_Details FOR EACH ROW
  CALL sp_assert(fn_job_type(NEW.job_id) = 'Volunteering',
                 'C21: the referenced job must have job type Volunteering')$$

-- C22 and the subscription lifecycle.
CREATE TRIGGER trg_User_Subscriptions_bi BEFORE INSERT ON User_Subscriptions FOR EACH ROW
BEGIN
  CALL sp_assert(fn_user_matches_audience(NEW.user_id, NEW.target_audience),
                 'C22: the user has no profile matching the plan audience');
  IF NEW.status = 'CANCELLED' AND NEW.cancelled_at IS NULL THEN
    SET NEW.cancelled_at = NOW();
  END IF;
END$$

CREATE TRIGGER trg_User_Subscriptions_bu BEFORE UPDATE ON User_Subscriptions FOR EACH ROW
BEGIN
  IF NEW.user_id <> OLD.user_id OR NEW.target_audience <> OLD.target_audience THEN
    CALL sp_assert(fn_user_matches_audience(NEW.user_id, NEW.target_audience),
                   'C22: the user has no profile matching the plan audience');
  END IF;
  CALL sp_assert(fn_valid_transition('SUB', OLD.status, NEW.status),
                 'D: invalid subscription status transition');
  IF NEW.status = 'CANCELLED' AND NEW.cancelled_at IS NULL THEN
    SET NEW.cancelled_at = NOW();
  END IF;
END$$

-- Payments: paid_at bookkeeping and lifecycle.
CREATE TRIGGER trg_Payments_bi BEFORE INSERT ON Payments FOR EACH ROW
BEGIN
  IF NEW.payment_status IN ('SUCCEEDED', 'REFUNDED') AND NEW.paid_at IS NULL THEN
    SET NEW.paid_at = NOW();
  END IF;
END$$

CREATE TRIGGER trg_Payments_bu BEFORE UPDATE ON Payments FOR EACH ROW
BEGIN
  CALL sp_assert(fn_valid_transition('PAY', OLD.payment_status, NEW.payment_status),
                 'D: invalid payment_status transition');
  IF NEW.payment_status IN ('SUCCEEDED', 'REFUNDED') AND NEW.paid_at IS NULL THEN
    SET NEW.paid_at = NOW();
  END IF;
END$$

-- C24: the payment must belong to the subscription's user.
CREATE TRIGGER trg_Subscription_Payments_bi BEFORE INSERT ON Subscription_Payments FOR EACH ROW
  CALL sp_assert(fn_payment_user(NEW.payment_id) = fn_subscription_user(NEW.subscription_id),
                 'C24: the payment user must equal the subscription user')$$

CREATE TRIGGER trg_Subscription_Payments_bu BEFORE UPDATE ON Subscription_Payments FOR EACH ROW
  CALL sp_assert(fn_payment_user(NEW.payment_id) = fn_subscription_user(NEW.subscription_id),
                 'C24: the payment user must equal the subscription user')$$

-- C25, C26, resolved_at bookkeeping and the ticket lifecycle.
CREATE TRIGGER trg_Support_Tickets_bi BEFORE INSERT ON Support_Tickets FOR EACH ROW
BEGIN
  CALL sp_assert(NEW.payment_id IS NULL OR fn_payment_user(NEW.payment_id) = NEW.user_id,
                 'C25: payment_id must belong to the ticket user');
  CALL sp_assert(NEW.assigned_to_user_id IS NULL OR fn_has_role(NEW.assigned_to_user_id, 'Support Agent'),
                 'C26: assigned_to_user_id must hold the Support Agent role');
  IF NEW.ticket_status IN ('RESOLVED', 'CLOSED') THEN
    IF NEW.resolved_at IS NULL THEN
      SET NEW.resolved_at = NOW();
    END IF;
  ELSE
    SET NEW.resolved_at = NULL;
  END IF;
END$$

CREATE TRIGGER trg_Support_Tickets_bu BEFORE UPDATE ON Support_Tickets FOR EACH ROW
BEGIN
  CALL sp_assert(NEW.payment_id IS NULL OR fn_payment_user(NEW.payment_id) = NEW.user_id,
                 'C25: payment_id must belong to the ticket user');
  CALL sp_assert(NEW.assigned_to_user_id IS NULL OR fn_has_role(NEW.assigned_to_user_id, 'Support Agent'),
                 'C26: assigned_to_user_id must hold the Support Agent role');
  CALL sp_assert(fn_valid_transition('TKT', OLD.ticket_status, NEW.ticket_status),
                 'D: invalid ticket_status transition');
  IF NEW.ticket_status IN ('RESOLVED', 'CLOSED') THEN
    IF NEW.resolved_at IS NULL THEN
      SET NEW.resolved_at = NOW();
    END IF;
  ELSE
    SET NEW.resolved_at = NULL;
  END IF;
END$$

-- C27 / C28: who may write in a ticket and who may write internal notes.
CREATE TRIGGER trg_Support_Ticket_Messages_bi BEFORE INSERT ON Support_Ticket_Messages FOR EACH ROW
BEGIN
  CALL sp_assert(NEW.sender_user_id = fn_ticket_owner(NEW.ticket_id)
                 OR fn_has_role(NEW.sender_user_id, 'Support Agent'),
                 'C27: the sender must be the ticket owner or a Support Agent');
  CALL sp_assert(NEW.is_internal_note = 0 OR fn_has_role(NEW.sender_user_id, 'Support Agent'),
                 'C28: only Support Agents may write internal notes');
END$$

CREATE TRIGGER trg_Support_Ticket_Messages_bu BEFORE UPDATE ON Support_Ticket_Messages FOR EACH ROW
BEGIN
  CALL sp_assert(NEW.sender_user_id = fn_ticket_owner(NEW.ticket_id)
                 OR fn_has_role(NEW.sender_user_id, 'Support Agent'),
                 'C27: the sender must be the ticket owner or a Support Agent');
  CALL sp_assert(NEW.is_internal_note = 0 OR fn_has_role(NEW.sender_user_id, 'Support Agent'),
                 'C28: only Support Agents may write internal notes');
END$$

-- =============================================================================
-- 3. STORED PROCEDURES (service-layer operations)
-- =============================================================================

-- C12 + C13 + C16: submit an application with its screening answers atomically.
-- p_answers is a JSON array: [{"question_id": 1, "answer": "text"}, ...]
-- Note: START TRANSACTION commits any transaction already open in the session.
CREATE PROCEDURE sp_submit_application(
  IN  p_seeker_id INT, IN p_job_id INT, IN p_resume_id INT,
  IN  p_cover_letter TEXT, IN p_answers JSON,
  OUT p_application_id INT)
BEGIN
  DECLARE v_status_id INT;
  DECLARE v_missing INT DEFAULT 0;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SELECT status_id INTO v_status_id FROM Application_Statuses WHERE status_name = 'Submitted';

  START TRANSACTION;
  INSERT INTO Applications (seeker_id, job_id, resume_id, current_status_id, cover_letter)
  VALUES (p_seeker_id, p_job_id, p_resume_id, v_status_id, p_cover_letter);

  SELECT application_id INTO p_application_id
    FROM Applications WHERE seeker_id = p_seeker_id AND job_id = p_job_id;

  IF p_answers IS NOT NULL THEN
    INSERT INTO Application_Answers (application_id, question_id, answer_text)
    SELECT p_application_id, jt.question_id, jt.answer_text
      FROM JSON_TABLE(p_answers, '$[*]' COLUMNS (
             question_id INT  PATH '$.question_id',
             answer_text TEXT PATH '$.answer')) AS jt;
  END IF;

  SELECT COUNT(*) INTO v_missing
    FROM Job_Questions q
   WHERE q.job_id = p_job_id AND q.is_required = 1
     AND NOT EXISTS (SELECT 1 FROM Application_Answers a
                      WHERE a.application_id = p_application_id AND a.question_id = q.question_id);
  IF v_missing > 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'C16: every required screening question must be answered';
  END IF;
  COMMIT;
END$$

-- C13 + Appendix D: change an application status (history row + current status).
-- Allowed callers: a company member / linked recruiter, or the applicant (Withdrawn only).
CREATE PROCEDURE sp_change_application_status(
  IN p_application_id INT, IN p_status_name VARCHAR(50),
  IN p_user_id INT, IN p_note VARCHAR(500))
BEGIN
  DECLARE v_status_id INT DEFAULT NULL;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SELECT status_id INTO v_status_id FROM Application_Statuses WHERE status_name = p_status_name;
  IF v_status_id IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Unknown application status name';
  END IF;
  IF NOT (fn_can_act_for_company(p_user_id, fn_app_company(p_application_id))
          OR (p_status_name = 'Withdrawn' AND fn_app_seeker_user(p_application_id) = p_user_id)) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This user may not change the status of this application';
  END IF;

  START TRANSACTION;
  INSERT INTO Application_Status_History (application_id, status_id, changed_by_user_id, change_note)
  VALUES (p_application_id, v_status_id, p_user_id, p_note);
  UPDATE Applications SET current_status_id = v_status_id WHERE application_id = p_application_id;
  COMMIT;
END$$

-- Housekeeping: close published jobs whose application deadline has passed.
-- Schedule it (cron, or CREATE EVENT) to run for example every hour.
CREATE PROCEDURE sp_close_expired_jobs()
BEGIN
  UPDATE Job_Postings
     SET publication_status = 'CLOSED'
   WHERE publication_status = 'PUBLISHED'
     AND application_deadline IS NOT NULL
     AND application_deadline < NOW();
END$$

DELIMITER ;

-- =============================================================================
-- 4. VIEWS
-- =============================================================================

CREATE VIEW v_active_jobs AS
SELECT j.job_id, j.job_title, c.company_name, jc.category_name, jt.type_name,
       j.work_mode, j.minimum_salary, j.maximum_salary, cur.currency_code,
       j.number_of_openings, j.posted_at, j.application_deadline
  FROM Job_Postings j
  JOIN Companies c        ON c.company_id   = j.company_id
  JOIN Job_Categories jc  ON jc.category_id = j.category_id
  JOIN Job_Types jt       ON jt.job_type_id = j.job_type_id
  LEFT JOIN Currencies cur ON cur.currency_id = j.currency_id
 WHERE j.publication_status = 'PUBLISHED'
   AND (j.application_deadline IS NULL OR j.application_deadline >= NOW());

CREATE VIEW v_application_pipeline AS
SELECT a.job_id, s.status_name, COUNT(*) AS applications
  FROM Applications a
  JOIN Application_Statuses s ON s.status_id = a.current_status_id
 GROUP BY a.job_id, s.status_name;

CREATE VIEW v_job_conversion AS
SELECT j.job_id, j.job_title,
       (SELECT COUNT(*) FROM Job_Views v WHERE v.job_id = j.job_id)     AS views,
       (SELECT COUNT(*) FROM Applications a WHERE a.job_id = j.job_id)  AS applications
  FROM Job_Postings j;

-- C28: ticket owners must read messages through this view (internal notes hidden).
CREATE VIEW v_ticket_messages_public AS
SELECT message_id, ticket_id, sender_user_id, message_body, sent_at
  FROM Support_Ticket_Messages
 WHERE is_internal_note = 0;



-- ---- Gold / Analytics Views ----
-- 1. Gold View: Per-job hiring funnel, views, conversion rate, and match quality
CREATE OR REPLACE VIEW v_gold_employer_job_performance AS
SELECT
  j.job_id,
  j.company_id,
  c.company_name,
  j.job_title,
  jc.category_name,
  jt.type_name AS job_type,
  j.work_mode,
  j.publication_status,
  j.posted_at,
  j.application_deadline,
  j.number_of_openings,
  COALESCE(vc.views, 0) AS total_views,
  COALESCE(vc.applications, 0) AS total_applications,
  COALESCE(SUM(CASE WHEN s.status_name = 'Submitted'    THEN 1 ELSE 0 END), 0) AS submitted_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Under Review' THEN 1 ELSE 0 END), 0) AS under_review_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Shortlisted'  THEN 1 ELSE 0 END), 0) AS shortlisted_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Interview'    THEN 1 ELSE 0 END), 0) AS interview_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Offered'      THEN 1 ELSE 0 END), 0) AS offered_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Hired'        THEN 1 ELSE 0 END), 0) AS hired_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Rejected'     THEN 1 ELSE 0 END), 0) AS rejected_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Withdrawn'    THEN 1 ELSE 0 END), 0) AS withdrawn_count,
  ROUND(COALESCE(vc.applications, 0) * 100.0 / NULLIF(COALESCE(vc.views, 0), 0), 2) AS view_to_apply_rate_pct,
  ROUND(AVG(ms.overall_score), 1) AS avg_match_score
FROM Job_Postings j
JOIN Companies c        ON c.company_id = j.company_id
JOIN Job_Categories jc  ON jc.category_id = j.category_id
JOIN Job_Types jt       ON jt.job_type_id = j.job_type_id
LEFT JOIN v_job_conversion vc ON vc.job_id = j.job_id
LEFT JOIN Applications a      ON a.job_id = j.job_id
LEFT JOIN Application_Statuses s ON s.status_id = a.current_status_id
LEFT JOIN Match_Scores ms     ON ms.seeker_id = a.seeker_id AND ms.job_id = a.job_id
GROUP BY
  j.job_id, j.company_id, c.company_name, j.job_title,
  jc.category_name, jt.type_name, j.work_mode, j.publication_status,
  j.posted_at, j.application_deadline, j.number_of_openings,
  vc.views, vc.applications;

-- 2. Gold View: Company-level executive hiring summary
CREATE OR REPLACE VIEW v_gold_company_hiring_summary AS
SELECT
  c.company_id,
  c.company_name,
  i.industry_name,
  c.verification_status,
  COUNT(jp.job_id) AS total_jobs,
  COALESCE(SUM(CASE WHEN jp.publication_status = 'PUBLISHED' THEN 1 ELSE 0 END), 0) AS published_jobs,
  COALESCE(SUM(CASE WHEN jp.publication_status = 'DRAFT'     THEN 1 ELSE 0 END), 0) AS draft_jobs,
  COALESCE(SUM(CASE WHEN jp.publication_status = 'CLOSED'    THEN 1 ELSE 0 END), 0) AS closed_jobs,
  COALESCE(SUM(jp.total_views), 0) AS total_views,
  COALESCE(SUM(jp.total_applications), 0) AS total_applications,
  COALESCE(SUM(jp.shortlisted_count), 0) AS shortlisted_count,
  COALESCE(SUM(jp.interview_count), 0) AS interview_count,
  COALESCE(SUM(jp.offered_count), 0) AS offered_count,
  COALESCE(SUM(jp.hired_count), 0) AS hired_count,
  ROUND(
    COALESCE(SUM(jp.total_applications), 0) * 100.0
    / NULLIF(COALESCE(SUM(jp.total_views), 0), 0),
    2
  ) AS overall_conversion_rate_pct,
  (SELECT COUNT(*)
     FROM Interviews iv
     JOIN Applications a ON a.application_id = iv.application_id
     JOIN Job_Postings j ON j.job_id = a.job_id
    WHERE j.company_id = c.company_id) AS total_interviews_scheduled,
  (SELECT COUNT(*)
     FROM Offers o
     JOIN Applications a ON a.application_id = o.application_id
     JOIN Job_Postings j ON j.job_id = a.job_id
    WHERE j.company_id = c.company_id) AS total_offers_issued,
  (SELECT ROUND(
            SUM(CASE WHEN o.offer_status = 'ACCEPTED' THEN 1 ELSE 0 END) * 100.0
            / NULLIF(COUNT(*), 0),
            2)
     FROM Offers o
     JOIN Applications a ON a.application_id = o.application_id
     JOIN Job_Postings j ON j.job_id = a.job_id
    WHERE j.company_id = c.company_id) AS offer_acceptance_rate_pct
FROM Companies c
JOIN Industries i ON i.industry_id = c.industry_id
LEFT JOIN v_gold_employer_job_performance jp ON jp.company_id = c.company_id
GROUP BY c.company_id, c.company_name, i.industry_name, c.verification_status;

-- 3. Gold View: Job market demand & salary benchmarks by category
CREATE OR REPLACE VIEW v_gold_category_demand AS
SELECT
  jc.category_id,
  jc.category_name,
  p.category_name AS parent_category_name,
  (SELECT COUNT(*)
     FROM v_active_jobs aj
     JOIN Job_Postings j2 ON j2.job_id = aj.job_id
    WHERE j2.category_id = jc.category_id) AS open_jobs,
  COUNT(j.job_id) AS total_jobs,
  COALESCE(SUM(CASE WHEN j.publication_status = 'PUBLISHED'
                     AND (j.application_deadline IS NULL OR j.application_deadline >= NOW())
                    THEN j.number_of_openings ELSE 0 END), 0) AS open_positions,
  (SELECT COUNT(*)
     FROM Applications a
     JOIN Job_Postings j3 ON j3.job_id = a.job_id
    WHERE j3.category_id = jc.category_id) AS total_applications,
  ROUND(AVG(j.minimum_salary), 2) AS avg_min_salary,
  ROUND(AVG(j.maximum_salary), 2) AS avg_max_salary
FROM Job_Categories jc
LEFT JOIN Job_Categories p ON p.category_id = jc.parent_category_id
LEFT JOIN Job_Postings j   ON j.category_id = jc.category_id
GROUP BY jc.category_id, jc.category_name, p.category_name;

-- 4. Gold View: Skill demand (open jobs) vs. seeker supply
CREATE OR REPLACE VIEW v_gold_skill_demand AS
SELECT
  s.skill_id,
  s.skill_name,
  sc.category_name AS skill_category,
  (SELECT COUNT(DISTINCT js.job_id)
     FROM Job_Skills js
     JOIN v_active_jobs aj ON aj.job_id = js.job_id
    WHERE js.skill_id = s.skill_id) AS open_job_count,
  (SELECT COUNT(DISTINCT js.job_id)
     FROM Job_Skills js
     JOIN v_active_jobs aj ON aj.job_id = js.job_id
    WHERE js.skill_id = s.skill_id AND js.is_required = 1) AS required_job_count,
  (SELECT COUNT(DISTINCT ss.seeker_id)
     FROM Seeker_Skills ss
    WHERE ss.skill_id = s.skill_id) AS seeker_count,
  ROUND(
    (SELECT COUNT(DISTINCT ss.seeker_id) FROM Seeker_Skills ss WHERE ss.skill_id = s.skill_id)
    / NULLIF(
        (SELECT COUNT(DISTINCT js.job_id)
           FROM Job_Skills js
           JOIN v_active_jobs aj ON aj.job_id = js.job_id
          WHERE js.skill_id = s.skill_id),
        0
      ),
    2
  ) AS supply_to_demand_ratio
FROM Skills s
LEFT JOIN Skill_Categories sc ON sc.skill_category_id = s.skill_category_id;

-- 5. Gold View: Per-seeker application funnel, match quality & engagement
CREATE OR REPLACE VIEW v_gold_seeker_activity AS
SELECT
  js.seeker_id,
  js.user_id,
  CONCAT(u.first_name, ' ', u.last_name) AS full_name,
  u.email,
  js.current_job_title,
  js.years_of_experience,
  COUNT(a.application_id) AS total_applications,
  COALESCE(SUM(CASE WHEN s.is_terminal = 0 THEN 1 ELSE 0 END), 0) AS active_applications,
  COALESCE(SUM(CASE WHEN s.status_name = 'Shortlisted' THEN 1 ELSE 0 END), 0) AS shortlisted_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Interview'   THEN 1 ELSE 0 END), 0) AS interview_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Offered'     THEN 1 ELSE 0 END), 0) AS offered_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Hired'       THEN 1 ELSE 0 END), 0) AS hired_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Rejected'    THEN 1 ELSE 0 END), 0) AS rejected_count,
  COALESCE(SUM(CASE WHEN s.status_name = 'Withdrawn'   THEN 1 ELSE 0 END), 0) AS withdrawn_count,
  (SELECT COUNT(*) FROM Saved_Jobs sj WHERE sj.seeker_id = js.seeker_id) AS saved_jobs_count,
  ROUND(AVG(ms.overall_score), 1) AS avg_match_score,
  (SELECT COUNT(*) FROM Notifications n WHERE n.user_id = js.user_id AND n.read_at IS NULL) AS unread_notifications
FROM Job_Seekers js
JOIN Users u ON u.user_id = js.user_id
LEFT JOIN Applications a         ON a.seeker_id = js.seeker_id
LEFT JOIN Application_Statuses s ON s.status_id = a.current_status_id
LEFT JOIN Match_Scores ms        ON ms.seeker_id = a.seeker_id AND ms.job_id = a.job_id
GROUP BY
  js.seeker_id, js.user_id, u.first_name, u.last_name,
  u.email, js.current_job_title, js.years_of_experience;

-- 6. Gold View: Single-row platform-wide executive KPI snapshot
CREATE OR REPLACE VIEW v_gold_platform_overview AS
SELECT
  (SELECT COUNT(*) FROM Users WHERE account_status = 'ACTIVE') AS active_users,
  (SELECT COUNT(*) FROM Job_Seekers) AS total_seekers,
  (SELECT COUNT(*) FROM Companies WHERE verification_status = 'VERIFIED') AS verified_companies,
  (SELECT COUNT(*) FROM Companies) AS total_companies,
  (SELECT COUNT(*) FROM v_active_jobs) AS open_jobs,
  (SELECT COUNT(*) FROM Job_Postings) AS total_jobs,
  (SELECT COUNT(*) FROM Applications) AS total_applications,
  (SELECT COUNT(*) FROM Interviews) AS total_interviews,
  (SELECT COUNT(*) FROM Offers) AS total_offers,
  (SELECT COUNT(*) FROM Applications a
     JOIN Application_Statuses s ON s.status_id = a.current_status_id
    WHERE s.status_name = 'Hired') AS total_hired,
  (SELECT COUNT(*) FROM Job_Views) AS total_job_views,
  (SELECT COUNT(*) FROM Payments WHERE payment_status = 'SUCCEEDED') AS succeeded_payments_count,
  (SELECT COUNT(*) FROM Support_Tickets WHERE ticket_status IN ('OPEN', 'IN_PROGRESS', 'WAITING_USER')) AS open_support_tickets;

-- =============================================================================
-- 5. SEED DATA
-- =============================================================================

-- Roles (Appendix E)
INSERT INTO Roles (role_name, description) VALUES
  ('Admin',         'System administrator with full access'),
  ('Job Seeker',    'Candidate looking for work'),
  ('Recruiter',     'Internal, agency or freelance recruiter'),
  ('HR Manager',    'Company HR manager'),
  ('Support Agent', 'Handles support tickets');

-- Permissions (suggested codes from Appendix E)
INSERT INTO Permissions (permission_code, permission_name, description) VALUES
  ('USER_MANAGE',          'Manage users',             'Create, suspend and deactivate user accounts'),
  ('ROLE_MANAGE',          'Manage roles',             'Assign roles and permissions'),
  ('COMPANY_MANAGE',       'Manage companies',         'Edit company profile, members and departments'),
  ('JOB_PUBLISH',          'Publish jobs',             'Create and publish job postings'),
  ('APPLICATION_REVIEW',   'Review applications',      'View, shortlist and change application status'),
  ('INTERVIEW_MANAGE',     'Manage interviews',        'Schedule interviews and manage panelists'),
  ('OFFER_ISSUE',          'Issue offers',             'Create and withdraw offers'),
  ('TICKET_VIEW_ALL',      'View all tickets',         'See every support ticket'),
  ('TICKET_ASSIGN',        'Assign tickets',           'Assign tickets to support agents'),
  ('TICKET_REPLY',         'Reply to tickets',         'Answer users in a ticket'),
  ('TICKET_INTERNAL_NOTE', 'Write internal notes',     'Add agent-only notes to a ticket'),
  ('PAYMENT_VIEW',         'View payments',            'See payment records'),
  ('PAYMENT_REFUND',       'Refund payments',          'Mark a payment as refunded');

-- Role to permission mapping (suggested; confirm with the project team)
INSERT INTO Role_Permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id FROM Roles r CROSS JOIN Permissions p WHERE r.role_name = 'Admin';

INSERT INTO Role_Permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id FROM Roles r JOIN Permissions p
 WHERE r.role_name = 'HR Manager'
   AND p.permission_code IN ('COMPANY_MANAGE','JOB_PUBLISH','APPLICATION_REVIEW','INTERVIEW_MANAGE','OFFER_ISSUE');

INSERT INTO Role_Permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id FROM Roles r JOIN Permissions p
 WHERE r.role_name = 'Recruiter'
   AND p.permission_code IN ('JOB_PUBLISH','APPLICATION_REVIEW','INTERVIEW_MANAGE','OFFER_ISSUE');

INSERT INTO Role_Permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id FROM Roles r JOIN Permissions p
 WHERE r.role_name = 'Support Agent'
   AND (p.permission_code LIKE 'TICKET\_%' OR p.permission_code LIKE 'PAYMENT\_%');

-- Application statuses (Hired, Rejected, Withdrawn are terminal)
INSERT INTO Application_Statuses (status_name, description, is_terminal) VALUES
  ('Submitted',    'Application received',                  0),
  ('Under Review', 'Being reviewed by the employer',        0),
  ('Shortlisted',  'Shortlisted for the next stage',        0),
  ('Interview',    'Interview stage',                       0),
  ('Offered',      'An offer has been made',                0),
  ('Rejected',     'Application rejected',                  1),
  ('Withdrawn',    'Withdrawn by the candidate',            1),
  ('Hired',        'Candidate hired',                       1);

INSERT INTO Job_Types (type_name, description) VALUES
  ('Full-time',    'Full-time employment'),
  ('Part-time',    'Part-time employment'),
  ('Contract',     'Fixed-term contract'),
  ('Internship',   'Internship (terms in Internship_Details)'),
  ('Volunteering', 'Volunteer role (terms in Volunteer_Details)');

INSERT INTO Interview_Types (type_name, description) VALUES
  ('HR',         'Human resources screening'),
  ('Technical',  'Technical assessment'),
  ('Behavioral', 'Behavioral interview'),
  ('Final',      'Final decision interview');

-- Small ISO samples; load the full ISO 4217 / 3166-1 / 639 lists as needed.
INSERT INTO Currencies (currency_code, currency_name, currency_symbol) VALUES
  ('EGP', 'Egyptian Pound',        'E£'),
  ('USD', 'US Dollar',             '$'),
  ('EUR', 'Euro',                  '€'),
  ('GBP', 'Pound Sterling',        '£'),
  ('SAR', 'Saudi Riyal',           'SAR'),
  ('AED', 'UAE Dirham',            'AED'),
  ('KWD', 'Kuwaiti Dinar',         'KWD'),
  ('QAR', 'Qatari Riyal',          'QAR');

INSERT INTO Countries (country_name, iso_code) VALUES
  ('Egypt', 'EG'), ('Saudi Arabia', 'SA'), ('United Arab Emirates', 'AE'),
  ('Kuwait', 'KW'), ('Qatar', 'QA'), ('Jordan', 'JO'),
  ('United States', 'US'), ('United Kingdom', 'GB'), ('Germany', 'DE'),
  ('France', 'FR'), ('Canada', 'CA');

INSERT INTO Languages (language_name, iso_code) VALUES
  ('Arabic', 'ara'), ('English', 'eng'), ('French', 'fra'), ('German', 'deu'),
  ('Spanish', 'spa'), ('Italian', 'ita'), ('Turkish', 'tur'), ('Russian', 'rus'),
  ('Chinese', 'zho'), ('Hindi', 'hin');

INSERT INTO Cities (country_id, city_name, region_name)
SELECT c.country_id, v.city_name, v.region_name
  FROM (SELECT 'EG' AS iso, 'Cairo'      AS city_name, 'Cairo'      AS region_name
        UNION ALL SELECT 'EG', 'Giza',       'Giza'
        UNION ALL SELECT 'EG', 'Alexandria', 'Alexandria'
        UNION ALL SELECT 'SA', 'Riyadh',     'Riyadh Region'
        UNION ALL SELECT 'AE', 'Dubai',      'Dubai'
        UNION ALL SELECT 'GB', 'London',     'England'
        UNION ALL SELECT 'US', 'New York',   'New York') v
  JOIN Countries c ON c.iso_code = v.iso;

-- =============================================================================
-- 6. GENERATED SAMPLE DATA (ALL 63 TABLES POPULATED, 1,200+ TOTAL ROWS)
--    Respects all 28 cross-table trigger rules (C1-C28), Appendix D lifecycles,
--    CHECK constraints, UNIQUE / partial UNIQUE constraints, and FK rules.
-- =============================================================================

-- Additional Cities (IDs 8..20)
INSERT INTO `Cities` (`country_id`, `city_name`, `region_name`) VALUES
  (1, 'Mansoura', 'Dakahlia'),
  (1, 'New Cairo', 'Cairo'),
  (2, 'Jeddah', 'Makkah'),
  (2, 'Dammam', 'Eastern Province'),
  (3, 'Abu Dhabi', 'Abu Dhabi'),
  (4, 'Kuwait City', 'Al Asimah'),
  (5, 'Doha', 'Doha'),
  (6, 'Amman', 'Amman'),
  (7, 'San Francisco', 'California'),
  (8, 'Manchester', 'England'),
  (9, 'Berlin', 'Berlin'),
  (10, 'Paris', 'Ile-de-France'),
  (11, 'Toronto', 'Ontario');

-- Industries (12)
INSERT INTO `Industries` (`industry_name`, `description`) VALUES
  ('Information Technology', 'Software engineering, cloud infrastructure, and enterprise IT services'),
  ('Financial Services & FinTech', 'Banking, digital payments, investment management, and insurance'),
  ('Healthcare & Biotechnology', 'Hospitals, pharmaceuticals, medical devices, and health tech'),
  ('E-Commerce & Retail', 'Online marketplaces, omnichannel retail, and consumer goods'),
  ('Telecommunications', 'Mobile networks, fiber broadband, and satellite communications'),
  ('Energy & Renewables', 'Oil, gas, solar, wind, and clean energy engineering'),
  ('Construction & Real Estate', 'Civil infrastructure, commercial development, and property management'),
  ('Education & EdTech', 'Universities, K-12 institutions, and digital learning platforms'),
  ('Logistics & Supply Chain', 'Freight forwarding, maritime shipping, and last-mile delivery'),
  ('Media, Marketing & Advertising', 'Digital agencies, broadcasting, publishing, and brand strategy'),
  ('Manufacturing & Automotive', 'Industrial production, electronics assembly, and automotive systems'),
  ('Non-Profit & Social Impact', 'Charitable organizations, civic initiatives, and environmental NGOs');

-- Agencies (6)
INSERT INTO `Agencies` (`agency_name`, `registration_number`, `website_url`, `contact_email`, `contact_phone`) VALUES
  ('Nile Talent Partners', 'EG-AG-2021-001', 'https://niletalent.example.com', 'contact@niletalent.example.com', '+20-2-27351001'),
  ('Gulf Executive Search', 'AE-AG-2019-042', 'https://gulfexec.example.com', 'hiring@gulfexec.example.com', '+971-4-3219800'),
  ('Red Sea Staffing Solutions', 'SA-AG-2020-118', 'https://redseastaffing.example.com', 'info@redseastaffing.example.com', '+966-11-4567200'),
  ('Alexandria Tech Recruiters', 'EG-AG-2022-077', 'https://alextechrec.example.com', 'team@alextechrec.example.com', '+20-3-5448900'),
  ('EuroBridge Talent Group', 'GB-AG-2018-305', 'https://eurobridge.example.com', 'hello@eurobridge.example.com', '+44-20-79460921'),
  ('Crescent Careers Agency', 'JO-AG-2023-019', 'https://crescentcareers.example.com', 'recruit@crescentcareers.example.com', '+962-6-5512340');

-- Job_Categories (6 parent + 12 child = 18)
INSERT INTO `Job_Categories` (`category_name`, `description`, `parent_category_id`) VALUES
  ('Software & Engineering', 'Software development, systems architecture, and quality engineering', NULL),
  ('Data & Artificial Intelligence', 'Data science, analytics, machine learning, and BI', NULL),
  ('Business & Finance', 'Accounting, financial analysis, strategy, and operations', NULL),
  ('Marketing & Sales', 'Digital marketing, brand management, and B2B/B2C sales', NULL),
  ('Design & Product', 'UX/UI design, product management, and creative direction', NULL),
  ('Human Resources & Community', 'People operations, talent acquisition, and community outreach', NULL);
INSERT INTO `Job_Categories` (`category_name`, `description`, `parent_category_id`) VALUES
  ('Backend Engineering', 'Server-side APIs, microservices, and distributed databases', 1),
  ('Frontend Engineering', 'Web applications, responsive UI, and modern JS frameworks', 1),
  ('DevOps & Cloud Engineering', 'CI/CD pipelines, Kubernetes, Terraform, and cloud reliability', 1),
  ('Mobile Development', 'iOS, Android, Flutter, and React Native engineering', 1),
  ('Data Engineering', 'ETL pipelines, data lakes, and analytics infrastructure', 2),
  ('Machine Learning & AI', 'Predictive modeling, NLP, computer vision, and MLOps', 2),
  ('Financial Analysis', 'FP&A, corporate valuation, budgeting, and risk modeling', 3),
  ('Supply Chain & Operations', 'Procurement, inventory optimization, and logistics planning', 3),
  ('Digital & Growth Marketing', 'SEO, paid acquisition, CRM, and conversion optimization', 4),
  ('Enterprise Sales', 'Account management, consultative selling, and partnerships', 4),
  ('UI/UX & Product Design', 'User research, prototyping, and design systems', 5),
  ('Community & Volunteer Programs', 'Civic outreach, non-profit coordination, and youth mentorship', 6);

-- Experience_Levels (6)
INSERT INTO `Experience_Levels` (`level_name`, `minimum_years`, `maximum_years`, `description`) VALUES
  ('Student / Intern', 0, 1, 'Currently enrolled students or recent interns'),
  ('Entry Level', 0, 2, 'Fresh graduates and early-career professionals'),
  ('Mid Level', 2, 5, 'Independent contributors with solid domain experience'),
  ('Senior Level', 5, 10, 'Experienced specialists leading technical or business initiatives'),
  ('Lead / Principal', 8, 15, 'Staff engineers, team leads, and subject-matter authorities'),
  ('Executive / Director', 12, NULL, 'Department heads, VPs, and C-suite leadership');

-- Skill_Categories (8)
INSERT INTO `Skill_Categories` (`category_name`, `description`) VALUES
  ('Programming Languages', 'General-purpose and systems programming languages'),
  ('Web & Mobile Frameworks', 'Frontend, backend, and cross-platform frameworks'),
  ('Databases & Storage', 'Relational, NoSQL, caching, and search engines'),
  ('Cloud & DevOps', 'Cloud platforms, containers, CI/CD, and observability'),
  ('Data & Machine Learning', 'Analytics, statistical modeling, and AI frameworks'),
  ('Design & Product Tools', 'UI/UX design, prototyping, and product analytics tools'),
  ('Business & Finance', 'Financial modeling, ERP, agile delivery, and strategy'),
  ('Soft & Leadership Skills', 'Communication, leadership, and cross-functional collaboration');

-- Skills (35)
INSERT INTO `Skills` (`skill_category_id`, `skill_name`, `description`) VALUES
  (1, 'Python', 'High-level programming language for backend, scripting, and AI'),
  (1, 'JavaScript', 'Core web programming language for frontend and Node.js'),
  (1, 'TypeScript', 'Statically typed superset of JavaScript'),
  (1, 'Java', 'Object-oriented enterprise backend language'),
  (1, 'C#', 'Modern language for .NET backend and cloud applications'),
  (1, 'Go', 'Compiled concurrent language for cloud services'),
  (1, 'SQL', 'Structured Query Language for relational databases'),
  (2, 'React', 'Component-based JavaScript library for web UIs'),
  (2, 'Angular', 'Enterprise TypeScript web application framework'),
  (2, 'Node.js', 'Server-side JavaScript runtime environment'),
  (2, 'Django', 'Batteries-included Python web framework'),
  (2, 'Spring Boot', 'Java framework for production-grade microservices'),
  (2, 'Flutter', 'Cross-platform UI toolkit for mobile and web'),
  (3, 'MySQL', 'Open-source relational database management system'),
  (3, 'PostgreSQL', 'Advanced open-source object-relational database'),
  (3, 'MongoDB', 'Document-oriented NoSQL database'),
  (3, 'Redis', 'In-memory key-value data store and message broker'),
  (4, 'Microsoft Azure', 'Cloud computing platform for hosting, AI, and DevOps'),
  (4, 'Amazon Web Services', 'Cloud infrastructure and managed services platform'),
  (4, 'Docker', 'Containerization platform for packaging applications'),
  (4, 'Kubernetes', 'Container orchestration system for automated scaling'),
  (4, 'Terraform', 'Infrastructure as Code provisioning tool'),
  (4, 'Linux Administration', 'System administration and shell scripting on Linux'),
  (5, 'Pandas', 'Python library for tabular data manipulation'),
  (5, 'PyTorch', 'Deep learning framework for research and production'),
  (5, 'Power BI', 'Business intelligence and interactive visualization suite'),
  (5, 'Apache Spark', 'Distributed analytics engine for large-scale data processing'),
  (6, 'Figma', 'Collaborative interface design and prototyping platform'),
  (6, 'User Research', 'Qualitative interviews, usability testing, and persona mapping'),
  (7, 'Financial Modeling', 'Three-statement modeling, DCF, and scenario analysis'),
  (7, 'Agile Scrum', 'Iterative delivery framework and sprint facilitation'),
  (7, 'Digital Marketing Strategy', 'Full-funnel customer acquisition and retention planning'),
  (7, 'B2B Enterprise Sales', 'Consultative deal structuring and pipeline management'),
  (8, 'Stakeholder Management', 'Aligning cross-functional teams and executive sponsors'),
  (8, 'Technical Leadership', 'Mentoring engineers and guiding architectural decisions');

-- Skill_Synonyms (20)
INSERT INTO `Skill_Synonyms` (`skill_id`, `synonym_name`) VALUES
  (1, 'Python 3'),
  (2, 'JS'),
  (2, 'ECMAScript'),
  (3, 'TS'),
  (5, 'CSharp'),
  (6, 'Golang'),
  (8, 'ReactJS'),
  (8, 'React.js'),
  (10, 'NodeJS'),
  (12, 'Spring Framework'),
  (14, 'MySQL 8'),
  (15, 'Postgres'),
  (18, 'Azure Cloud'),
  (19, 'AWS'),
  (21, 'K8s'),
  (22, 'HashiCorp Terraform'),
  (26, 'Microsoft Power BI'),
  (27, 'PySpark'),
  (31, 'Scrum Master'),
  (32, 'Growth Marketing');

-- Benefits (12)
INSERT INTO `Benefits` (`benefit_name`, `description`) VALUES
  ('Medical Insurance', 'Comprehensive private health insurance for employees and dependents'),
  ('Remote Work Allowance', 'Monthly stipend for home office equipment and high-speed internet'),
  ('Annual Performance Bonus', 'Merit-based yearly cash bonus tied to company and individual goals'),
  ('Flexible Working Hours', 'Core collaboration hours with flexible start and finish times'),
  ('Learning & Certification Budget', 'Annual allowance for courses, conferences, and professional exams'),
  ('Paid Annual Leave', '21 to 30 days of paid vacation plus public holidays'),
  ('Social Insurance & Pension', 'Full statutory social security and retirement savings contribution'),
  ('Transportation Allowance', 'Monthly commuting stipend or company-provided shuttle service'),
  ('Stock Options / Equity', 'Employee equity participation plan with standard vesting schedule'),
  ('Parental Leave', 'Paid maternity and paternity leave supporting working parents'),
  ('Gym & Wellness Membership', 'Subsidized fitness club access and mental wellness programs'),
  ('Relocation Assistance', 'Visa sponsorship, flights, and settling-in allowance for relocations');

-- Notification_Templates (12)
INSERT INTO `Notification_Templates` (`template_code`, `channel`, `subject_template`, `body_template`, `is_active`) VALUES
  ('APP_SUBMITTED', 'IN_APP', 'Application Received', 'Your application for {{job_title}} at {{company_name}} has been received.', 1),
  ('APP_SUBMITTED', 'EMAIL', 'We received your application for {{job_title}}', 'Hello {{first_name}}, thank you for applying to {{job_title}} at {{company_name}}.', 1),
  ('APP_SHORTLISTED', 'IN_APP', 'You have been shortlisted!', 'Congratulations! {{company_name}} shortlisted you for {{job_title}}.', 1),
  ('APP_SHORTLISTED', 'EMAIL', 'Shortlisted: {{job_title}} at {{company_name}}', 'Hi {{first_name}}, the hiring team would like to move forward with your application.', 1),
  ('INT_SCHEDULED', 'IN_APP', 'Interview Scheduled', 'Your {{interview_type}} interview for {{job_title}} is set for {{scheduled_start}}.', 1),
  ('INT_SCHEDULED', 'EMAIL', 'Interview Invitation: {{job_title}}', 'Dear {{first_name}}, please confirm your attendance for your upcoming interview.', 1),
  ('OFFER_ISSUED', 'IN_APP', 'New Job Offer Received', '{{company_name}} has extended an offer for {{job_title}}. Review your terms now.', 1),
  ('OFFER_ISSUED', 'EMAIL', 'Official Job Offer from {{company_name}}', 'Congratulations {{first_name}}! Please review and respond to your offer before {{expiry_date}}.', 1),
  ('SUB_ACTIVATED', 'EMAIL', 'Subscription Activated', 'Your {{plan_name}} subscription is now active until {{end_date}}.', 1),
  ('TICKET_REPLY', 'IN_APP', 'New Reply on Support Ticket #{{ticket_id}}', 'A support agent replied to your ticket: {{subject}}.', 1),
  ('TICKET_RESOLVED', 'EMAIL', 'Support Ticket #{{ticket_id}} Resolved', 'Your support request ''{{subject}}'' has been marked as resolved.', 1),
  ('SYS_WELCOME', 'PUSH', 'Welcome to Job Portal', 'Complete your profile to unlock personalized job match scores.', 1);

-- Subscription_Plans (8)
INSERT INTO `Subscription_Plans` (`plan_code`, `plan_name`, `target_audience`, `price`, `currency_id`, `billing_cycle`, `max_active_jobs`, `description`, `is_active`) VALUES
  ('SEEKER_FREE', 'Seeker Starter', 'JOB_SEEKER', 0.0, 1, 'MONTHLY', NULL, 'Standard job search, profile, and resume uploads', 1),
  ('SEEKER_PRO_M', 'Seeker Pro Monthly', 'JOB_SEEKER', 250.0, 1, 'MONTHLY', NULL, 'Priority profile visibility, AI match insights, and unlimited saved jobs', 1),
  ('SEEKER_PRO_Q', 'Seeker Pro Quarterly', 'JOB_SEEKER', 650.0, 1, 'QUARTERLY', NULL, 'Quarterly career boost with featured applications', 1),
  ('SEEKER_GLOBAL_Y', 'Seeker Global Yearly', 'JOB_SEEKER', 99.0, 2, 'YEARLY', NULL, 'Annual global career package with resume review credits', 1),
  ('EMP_BASIC_M', 'Employer Basic', 'EMPLOYER', 2500.0, 1, 'MONTHLY', 5, 'Up to 5 active published job postings per month', 1),
  ('EMP_GROWTH_M', 'Employer Growth', 'EMPLOYER', 6000.0, 1, 'MONTHLY', 20, 'Up to 20 active published job postings with shortlist tools', 1),
  ('EMP_SCALE_Q', 'Employer Scale Quarterly', 'EMPLOYER', 450.0, 2, 'QUARTERLY', 50, 'Up to 50 active postings and multi-panelist interview scheduling', 1),
  ('EMP_ENT_Y', 'Employer Enterprise Yearly', 'EMPLOYER', 1800.0, 2, 'YEARLY', NULL, 'Unlimited active job postings and dedicated account support', 1);

-- Users (60)
INSERT INTO `Users` (`first_name`, `last_name`, `email`, `password_hash`, `phone`, `account_status`, `created_at`, `last_login_at`) VALUES
  ('Karim', 'El-Sayed', 'karim.elsayed@jobportal.example.com', '$2b$12$f6c9de70bd28a7e6553bd5e15d283bd49ea05ab04f5b095bbfed3', '+201001110001', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 179 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY)),
  ('Mona', 'Abdelrahman', 'mona.abdelrahman@jobportal.example.com', '$2b$12$aa2f66e6fcbfd672974a18af2dfcf41e5ac04d9ba465e43a48d4a', '+201001110002', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 178 DAY), DATE_SUB(NOW(), INTERVAL 3 DAY)),
  ('Tarek', 'Hassan', 'tarek.hassan@jobportal.example.com', '$2b$12$d4453353ca77a01a6dd03dd3005919cb6bfb3d7e527c662aa2f5b', '+201001110003', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 177 DAY), DATE_SUB(NOW(), INTERVAL 4 DAY)),
  ('Nourhan', 'Samir', 'nourhan.samir@jobportal.example.com', '$2b$12$b417c43a9854b370f2e4921dde489b240fc5c7439c021173c8457', '+201001110004', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 176 DAY), DATE_SUB(NOW(), INTERVAL 5 DAY)),
  ('Hossam', 'Gamal', 'hossam.gamal@jobportal.example.com', '$2b$12$0df35c02569ec3b45f379d64998697238b5d2c86dfb2076f50009', '+201001110005', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 175 DAY), DATE_SUB(NOW(), INTERVAL 6 DAY)),
  ('Dina', 'Mansour', 'dina.mansour@nilestack.example.com', '$2b$12$32490c50e5e3edafe164037961056fd3932bc8d17379da836712c', '+201012220006', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 174 DAY), DATE_SUB(NOW(), INTERVAL 7 DAY)),
  ('Sherif', 'Nabil', 'sherif.nabil@paybridge.example.com', '$2b$12$170e766cabe5eb4d68c0a37c55246332b378593018b1783410387', '+201012220007', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 173 DAY), DATE_SUB(NOW(), INTERVAL 8 DAY)),
  ('Reem', 'Al-Qahtani', 'reem.alqahtani@riyadhcloud.example.com', '$2b$12$4cba95472c754a185e4f925485ffef49f4d9a25da4edb1c582b46', '+966502220008', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 172 DAY), DATE_SUB(NOW(), INTERVAL 9 DAY)),
  ('Omar', 'Al-Maktoum', 'omar.almaktoum@crescenthealth.example.com', '$2b$12$479f86512a001ae6e3afb81ba203b0f59b1a63c1a57b12a32bac3', '+971502220009', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 171 DAY), DATE_SUB(NOW(), INTERVAL 10 DAY)),
  ('Yasmine', 'Farouk', 'yasmine.farouk@souqexpress.example.com', '$2b$12$0157e84ad93fc74a671f539b8c9c07f8e574d9dcae143c7df1215', '+201012220010', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 170 DAY), DATE_SUB(NOW(), INTERVAL 11 DAY)),
  ('Wael', 'Zaki', 'wael.zaki@mediterraneantel.example.com', '$2b$12$53fe31fbeea4f12eb3396bced864c12b3cf34872654950b560c6d', '+201012220011', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 169 DAY), DATE_SUB(NOW(), INTERVAL 12 DAY)),
  ('Heba', 'El-Masry', 'heba.elmasry@heliosenergy.example.com', '$2b$12$d5a79cf3ed7e702b0748eebde2475d190b924e0c99e357fba547a', '+201012220012', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 168 DAY), DATE_SUB(NOW(), INTERVAL 13 DAY)),
  ('Faisal', 'Al-Harbi', 'faisal.alharbi@oasisbuilders.example.com', '$2b$12$ccb71960a62bb9162947f57ca3ea8fd06c83db13bd175c0d4fd17', '+966502220013', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 167 DAY), DATE_SUB(NOW(), INTERVAL 14 DAY)),
  ('Laila', 'Kamel', 'laila.kamel@edusphere.example.com', '$2b$12$e5f720a705892662572624eb551eab6c5167d38c9265a883abf84', '+201012220014', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 166 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY)),
  ('Amr', 'Shawky', 'amr.shawky@redsealogistics.example.com', '$2b$12$91837d34d8a1b63c5d6c59f408bf54fb6aa22eb0fe33cfd700f19', '+201012220015', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 165 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY)),
  ('Nadia', 'Boulos', 'nadia.boulos@pixelcraft.example.com', '$2b$12$8c5f04498be251b45e4926af442b8639e1814b5f2b43ac6a28da5', '+201012220016', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 164 DAY), DATE_SUB(NOW(), INTERVAL 3 DAY)),
  ('Rami', 'Khoury', 'rami.khoury@levantmotors.example.com', '$2b$12$62cb8afb703a085a3085b9d9a77b49a7e7c9a60ecf6303e69bf4c', '+962792220017', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 163 DAY), DATE_SUB(NOW(), INTERVAL 4 DAY)),
  ('Salma', 'Hegazy', 'salma.hegazy@greendelta.example.com', '$2b$12$c08ed115bc11d9058002d144c13340af9351adfe868e22fb2359c', '+201012220018', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 162 DAY), DATE_SUB(NOW(), INTERVAL 5 DAY)),
  ('Claire', 'Bennett', 'claire.bennett@thamesfintech.example.com', '$2b$12$7be3e8cbdb994d0b82402832a6ea443bc3db511423e3dda085ceb', '+447700900019', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 161 DAY), DATE_SUB(NOW(), INTERVAL 6 DAY)),
  ('Daniel', 'Weber', 'daniel.weber@berlindata.example.com', '$2b$12$7866b03098fbd9bf380876fbe888913a1d531d3d10e56f96d554a', '+491512220020', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 160 DAY), DATE_SUB(NOW(), INTERVAL 7 DAY)),
  ('Bassem', 'Lotfy', 'bassem.lotfy@nilestack.example.com', '$2b$12$59a69a7cf94b29e26f45356e575ac18b2d3b2a2135474264d51ca', '+201023330021', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 159 DAY), DATE_SUB(NOW(), INTERVAL 8 DAY)),
  ('Rana', 'Tewfik', 'rana.tewfik@paybridge.example.com', '$2b$12$4256030b5eb270a5b58fe9bede5ba6ff981130c37b818a0d2c9c8', '+201023330022', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 158 DAY), DATE_SUB(NOW(), INTERVAL 9 DAY)),
  ('Khalid', 'Al-Dosari', 'khalid.aldosari@riyadhcloud.example.com', '$2b$12$6325795db35b6937f4c385d70fdef0c72a15eb6dc3c6668945458', '+966553330023', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 157 DAY), DATE_SUB(NOW(), INTERVAL 10 DAY)),
  ('Mariam', 'Adel', 'mariam.adel@souqexpress.example.com', '$2b$12$2f7d9ce6a10d421bcb9d6c30220b57bf2f1973455a3c5b25f47e7', '+201023330024', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 156 DAY), DATE_SUB(NOW(), INTERVAL 11 DAY)),
  ('Hany', 'Rashed', 'hany.rashed@niletalent.example.com', '$2b$12$0c0517fb09cf40b866519d5c78af793f33debd510f3633766d3c5', '+201023330025', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 155 DAY), DATE_SUB(NOW(), INTERVAL 12 DAY)),
  ('Layla', 'Al-Mansoori', 'layla.almansoori@gulfexec.example.com', '$2b$12$0fd0562efc721c27170292ddf472e3d54f786aa996cb4878904fb', '+971523330026', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 154 DAY), DATE_SUB(NOW(), INTERVAL 13 DAY)),
  ('Saud', 'Al-Otaibi', 'saud.alotaibi@redseastaffing.example.com', '$2b$12$9c149316f995f31e659d6355c9906f9c47a6876dfae9c7178145a', '+966543330027', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 153 DAY), DATE_SUB(NOW(), INTERVAL 14 DAY)),
  ('Noha', 'El-Sherif', 'noha.elsherif@alextechrec.example.com', '$2b$12$60d5393b2bee3bbf73e484ae2c77d0d2c429468f7ae5fee79eb98', '+201023330028', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 152 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY)),
  ('Ziad', 'Mourad', 'ziad.mourad@freelance.example.com', '$2b$12$be98c825acfdac0149c780b5820925b2e36820aa1b67a97d5f76a', '+201023330029', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 151 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY)),
  ('Hannah', 'Clarke', 'hannah.clarke@freelance.example.com', '$2b$12$657e5371839514c749fb130be44a8addd04bd1875e3950db79ef6', '+447700900030', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 150 DAY), DATE_SUB(NOW(), INTERVAL 3 DAY)),
  ('Youssef', 'Ibrahim', 'youssef.ibrahim@mail.example.com', '$2b$12$ca86b762960caaed2fb78727440f5d135e57e92eaa802e372353c', '+201094440031', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 149 DAY), DATE_SUB(NOW(), INTERVAL 4 DAY)),
  ('Mostafa', 'Ahmed', 'mostafa.ahmed@mail.example.com', '$2b$12$75d0723359dcfe25df9baf2d6d1d3c3143b0d1075b026e4780a2a', '+201094440032', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 148 DAY), DATE_SUB(NOW(), INTERVAL 5 DAY)),
  ('Aya', 'Mahmoud', 'aya.mahmoud@mail.example.com', '$2b$12$03ed17b51b7809bb573d889bf2c2e6fd605d3e90267f3948adea6', '+201094440033', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 147 DAY), DATE_SUB(NOW(), INTERVAL 6 DAY)),
  ('Seif', 'Khaled', 'seif.khaled@mail.example.com', '$2b$12$a0a4ff001380a1a4d7136bf7e3458e4f5006b2c7ca877d59db061', '+201094440034', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 146 DAY), DATE_SUB(NOW(), INTERVAL 7 DAY)),
  ('Farah', 'Tarek', 'farah.tarek@mail.example.com', '$2b$12$c67c6ef042d34db1a6acc6c6bb45f46869e7b9732500a952aa051', '+201094440035', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 145 DAY), DATE_SUB(NOW(), INTERVAL 8 DAY)),
  ('Ahmed', 'Mostafa', 'ahmed.mostafa@mail.example.com', '$2b$12$89bdd24c9ede0d7964e35f29d82a104d96243828dcdc93f84f782', '+201094440036', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 144 DAY), DATE_SUB(NOW(), INTERVAL 9 DAY)),
  ('Menna', 'Walid', 'menna.walid@mail.example.com', '$2b$12$6d72526d9e562bdd52fcbf56de18a26dd6884283b82107b9be48e', '+201094440037', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 143 DAY), DATE_SUB(NOW(), INTERVAL 10 DAY)),
  ('Abdelrahman', 'Saeed', 'abdelrahman.saeed@mail.example.com', '$2b$12$70de94be9df85f28b93e7c168679ab3d7f4fcffa2b4d62872a3a0', '+201094440038', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 142 DAY), DATE_SUB(NOW(), INTERVAL 11 DAY)),
  ('Habiba', 'Yasser', 'habiba.yasser@mail.example.com', '$2b$12$5035c52bba3e533fcdf8df3deea1ea4b1586a78520f8c30861dc1', '+201094440039', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 141 DAY), DATE_SUB(NOW(), INTERVAL 12 DAY)),
  ('Zeyad', 'Ashraf', 'zeyad.ashraf@mail.example.com', '$2b$12$2e81b7c6d2130284931f3c8d8513295351441f139a62912a80349', '+201094440040', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 140 DAY), DATE_SUB(NOW(), INTERVAL 13 DAY)),
  ('Malak', 'Hossam', 'malak.hossam@mail.example.com', '$2b$12$38dfb6590e786b99b99c16aa893c66d69e421d75c1e35b481f96a', '+201094440041', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 139 DAY), DATE_SUB(NOW(), INTERVAL 14 DAY)),
  ('Marwan', 'Ayman', 'marwan.ayman@mail.example.com', '$2b$12$0159d5fce41a50d11a47a273180ae31dbd5fbf4bc719f4be1c23a', '+201094440042', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 138 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY)),
  ('Hagar', 'Magdy', 'hagar.magdy@mail.example.com', '$2b$12$eded5e16cab52b9593769c390267f766ace1a59f0d37afd6c07c7', '+201094440043', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 137 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY)),
  ('Mohamed', 'Essam', 'mohamed.essam@mail.example.com', '$2b$12$e251f5d52870558fa8befba6eed2c8d41617f31571a60b4e56b1b', '+201094440044', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 136 DAY), DATE_SUB(NOW(), INTERVAL 3 DAY)),
  ('Rawan', 'Ehab', 'rawan.ehab@mail.example.com', '$2b$12$c96d5b91724afe4e75e7fe54a6bba935342af5a05d39aca55f85a', '+201094440045', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 135 DAY), DATE_SUB(NOW(), INTERVAL 4 DAY)),
  ('Ali', 'Al-Ghamdi', 'ali.alghamdi@mail.example.com', '$2b$12$e1c61659e64337e08d56604340e2939e9aa1dccbcc0ae29cafdd7', '+966564440046', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 134 DAY), DATE_SUB(NOW(), INTERVAL 5 DAY)),
  ('Sara', 'Al-Zahrani', 'sara.alzahrani@mail.example.com', '$2b$12$dc8c4a330fb80e78f3bc6d1beb3ae49f62f22474f160c67e2fad9', '+966564440047', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 133 DAY), DATE_SUB(NOW(), INTERVAL 6 DAY)),
  ('Rashid', 'Al-Nuaimi', 'rashid.alnuaimi@mail.example.com', '$2b$12$d35cb48aba0a48166d6b29f97e96d13060c3a10a98bef5e3c7de1', '+971554440048', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 132 DAY), DATE_SUB(NOW(), INTERVAL 7 DAY)),
  ('Lina', 'Haddad', 'lina.haddad@mail.example.com', '$2b$12$4670b5fc2c8cf55aae1756a8c51cc3657dc2f11d023e8a856dbde', '+962784440049', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 131 DAY), DATE_SUB(NOW(), INTERVAL 8 DAY)),
  ('Tariq', 'Mansoor', 'tariq.mansoor@mail.example.com', '$2b$12$84b5ceac6c4c1496bc9c575d9fbb7e5f6c12ade4318ce84d8ecc3', '+974554440050', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 130 DAY), DATE_SUB(NOW(), INTERVAL 9 DAY)),
  ('Nour', 'El-Din', 'nour.eldin@mail.example.com', '$2b$12$f8516f765d99d17ef2bdfdbb8faa2503b6dbbca038901bb93233b', '+201094440051', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 129 DAY), DATE_SUB(NOW(), INTERVAL 10 DAY)),
  ('Kareem', 'Fathy', 'kareem.fathy@mail.example.com', '$2b$12$7bfdb86b6bedd9e04b0d2b287595e4b33ec8e6dee7d9e3d0dd82c', '+201094440052', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 128 DAY), DATE_SUB(NOW(), INTERVAL 11 DAY)),
  ('Dalia', 'Shaker', 'dalia.shaker@mail.example.com', '$2b$12$8d249b95695d6c81e81a7e933eec749c38e92a437391ab4080ae4', '+201094440053', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 127 DAY), DATE_SUB(NOW(), INTERVAL 12 DAY)),
  ('Hazem', 'Reda', 'hazem.reda@mail.example.com', '$2b$12$fb5466456ef79d1ad4c683dce7dc471ec1bc7cc3349f71f30abbf', '+201094440054', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 126 DAY), DATE_SUB(NOW(), INTERVAL 13 DAY)),
  ('Esraa', 'Nasser', 'esraa.nasser@mail.example.com', '$2b$12$743723f750fbce91a38429b9c68e6f74cc13f5cf5ad382f1880bf', '+201094440055', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 125 DAY), DATE_SUB(NOW(), INTERVAL 14 DAY)),
  ('Liam', 'O''Connor', 'liam.oconnor@mail.example.com', '$2b$12$2cd46c29c56893a5368660f317cbf6fdf47d799fa6d7c00dd379a', '+447700900056', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 124 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY)),
  ('Sofia', 'Rossi', 'sofia.rossi@mail.example.com', '$2b$12$7d4ad0ab52624083650606ac32927606c4006403c71d17e42ea13', '+393474440057', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 123 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY)),
  ('Lucas', 'Meyer', 'lucas.meyer@mail.example.com', '$2b$12$7dc0cef47551adf9f129ba6ff2cfbe429a90acdfe0ecc2ec6e313', '+491704440058', 'PENDING_VERIFICATION', DATE_SUB(NOW(), INTERVAL 122 DAY), NULL),
  ('Amira', 'Gaber', 'amira.gaber@mail.example.com', '$2b$12$2d1be6332aca18c25b7c73009d5b2c380d1b0639d660a03074f25', '+201094440059', 'SUSPENDED', DATE_SUB(NOW(), INTERVAL 121 DAY), NULL),
  ('Badr', 'El-Gamal', 'badr.elgamal@mail.example.com', '$2b$12$51e089b3e99cba6b2afd9ddc1ffabedb9bbed35d3ec3a8f129155', '+201094440060', 'DEACTIVATED', DATE_SUB(NOW(), INTERVAL 120 DAY), NULL);

-- User_Roles (20 explicit; 40 more auto-inserted by Job_Seekers & Recruiters triggers)
INSERT INTO `User_Roles` (`user_id`, `role_id`) VALUES
  (1, 1),
  (2, 1),
  (3, 5),
  (4, 5),
  (5, 5),
  (6, 4),
  (7, 4),
  (8, 4),
  (9, 4),
  (10, 4),
  (11, 4),
  (12, 4),
  (13, 4),
  (14, 4),
  (15, 4),
  (16, 4),
  (17, 4),
  (18, 4),
  (19, 4),
  (20, 4);

-- User_Sessions (45)
INSERT INTO `User_Sessions` (`user_id`, `session_token_hash`, `login_time`, `logout_time`, `ip_address`, `device_info`, `session_status`) VALUES
  (1, 'ebddb14d10e0e0b692534cb440b80d40eb834ddf83dd6510c95963388f4a67e8', DATE_SUB(NOW(), INTERVAL 2 DAY), NULL, '197.55.7.14', 'Safari 18 / macOS Sequoia', 'ACTIVE'),
  (2, '79bcceb5b698f8730a7a4b47997d51b473a76a029f054575fdf0c0100b81cdb4', DATE_SUB(NOW(), INTERVAL 3 DAY), NULL, '197.55.14.27', 'Chrome 129 / Android 15', 'ACTIVE'),
  (3, '33f7e09aa19ccb670c9430ea1fc4582d6a843042a7b5afa129e293adb977e486', DATE_SUB(NOW(), INTERVAL 4 DAY), NULL, '197.55.21.40', 'Safari / iOS 18', 'ACTIVE'),
  (4, 'f61cf797ed12e275d6ae33e5ad05798c648901dbe7188cbe3aee74d980f50953', DATE_SUB(NOW(), INTERVAL 5 DAY), NULL, '197.55.28.53', 'Firefox 131 / Ubuntu 24.04', 'ACTIVE'),
  (5, 'cacb6e2a1a4cea6f80032718cd49d33a6b88d3eb0dc0c3c77accfd69a471264a', DATE_SUB(NOW(), INTERVAL 6 DAY), NULL, '197.55.35.66', 'Edge 129 / Windows 11', 'ACTIVE'),
  (6, 'dfc4c9ee08e7ddaf6ac6926d543671a2bd4c8c99281ca0032b33f97922e3c0a7', DATE_SUB(NOW(), INTERVAL 7 DAY), NULL, '197.55.42.79', 'Chrome 129 / Windows 11', 'ACTIVE'),
  (7, '72f6cf1d383b19c43660eede440d2e3f17d6635b83ce52f4a0edd150834b2411', DATE_SUB(NOW(), INTERVAL 8 DAY), NULL, '197.55.49.92', 'Safari 18 / macOS Sequoia', 'ACTIVE'),
  (8, '8b21f18774423644dfa7ad1b1aaa82999caa0921c1c096b506b25a777c434621', DATE_SUB(NOW(), INTERVAL 9 DAY), NULL, '197.55.56.105', 'Chrome 129 / Android 15', 'ACTIVE'),
  (9, '559e8979485d94737d9fd8aba26a40d8e4690d285e98b4d9a88791d47cfead53', DATE_SUB(NOW(), INTERVAL 10 DAY), NULL, '197.55.63.118', 'Safari / iOS 18', 'ACTIVE'),
  (10, 'e7f48ea3de72d57360ca473a8fe9fcd7f3455de004d3d47bcdd01665ea473d25', DATE_SUB(NOW(), INTERVAL 11 DAY), NULL, '197.55.70.131', 'Firefox 131 / Ubuntu 24.04', 'ACTIVE'),
  (11, 'a133475627dc72cec55357814dd1f5f7f248abca80d908113f1a8f4d42d06f9d', DATE_SUB(NOW(), INTERVAL 12 DAY), NULL, '197.55.77.144', 'Edge 129 / Windows 11', 'ACTIVE'),
  (12, 'e6d9d2d6c55d3d914f7c3913c623d2ebf49b99af8595e9ec45cc75a9812f5efd', DATE_SUB(NOW(), INTERVAL 13 DAY), NULL, '197.55.84.157', 'Chrome 129 / Windows 11', 'ACTIVE'),
  (13, 'f0e7caaa899f4f632d87e886a2fb271ca250b9ecd56c4aad31036a461c10b66e', DATE_SUB(NOW(), INTERVAL 14 DAY), NULL, '197.55.91.170', 'Safari 18 / macOS Sequoia', 'ACTIVE'),
  (14, '09d37b832b688bdbacb5d429fa766432d65cc8f0f2c65c4f334c7bc964396162', DATE_SUB(NOW(), INTERVAL 15 DAY), NULL, '197.55.98.183', 'Chrome 129 / Android 15', 'ACTIVE'),
  (15, '7263309f08dc88c24415ead49cb468f804f0af93bfad2e55b0de9aa9149b0bad', DATE_SUB(NOW(), INTERVAL 16 DAY), NULL, '197.55.105.196', 'Safari / iOS 18', 'ACTIVE'),
  (16, '42475fed58f2d1c139c8edb94c8e71f82fb5b45ad866d1a8ae1b5fa65a888f50', DATE_SUB(NOW(), INTERVAL 17 DAY), NULL, '197.55.112.209', 'Firefox 131 / Ubuntu 24.04', 'ACTIVE'),
  (17, 'c685e0413eb6a459d004b6162b64ba387abed81c8325f90abcd0f49a360ce2cd', DATE_SUB(NOW(), INTERVAL 18 DAY), NULL, '197.55.119.222', 'Edge 129 / Windows 11', 'ACTIVE'),
  (18, 'd822ee9f8a3fc48b9075533391e9cc6497a3cadb055dadbb9216a939b0b701d2', DATE_SUB(NOW(), INTERVAL 19 DAY), NULL, '197.55.126.235', 'Chrome 129 / Windows 11', 'ACTIVE'),
  (19, 'eda6bb691a83508b61fe4155f7aa1ce7508931ad150219ba0a464e9e260ed129', DATE_SUB(NOW(), INTERVAL 20 DAY), NULL, '197.55.133.248', 'Safari 18 / macOS Sequoia', 'ACTIVE'),
  (20, '1a38a5338ed9b4d3fd00a71a6be67c9f2a50835e767f02b45123f2e5b308f3cf', DATE_SUB(NOW(), INTERVAL 21 DAY), NULL, '197.55.140.11', 'Chrome 129 / Android 15', 'ACTIVE'),
  (21, '0e56f48190c94bc7e009720ea57b6c3db06549577c33feec5ba7a2c0ad373227', DATE_SUB(NOW(), INTERVAL 22 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 22 DAY), INTERVAL 2 HOUR), '197.55.147.24', 'Safari / iOS 18', 'LOGGED_OUT'),
  (22, 'ea39a41d8afdcf628bdf97dd5086051e3dd1e79abfeb2ab1e66888e791c77764', DATE_SUB(NOW(), INTERVAL 23 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 23 DAY), INTERVAL 2 HOUR), '197.55.154.37', 'Firefox 131 / Ubuntu 24.04', 'LOGGED_OUT'),
  (23, '92e67a20bda377722216d0a8fa30b89e1e5f271f0a9bfa7a1fdcda35c13f0367', DATE_SUB(NOW(), INTERVAL 24 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 24 DAY), INTERVAL 2 HOUR), '197.55.161.50', 'Edge 129 / Windows 11', 'LOGGED_OUT'),
  (24, '18a9e3a59e9653f96bd411e7eba4ff9fd858e5229940bc1263f278d2f8d642fc', DATE_SUB(NOW(), INTERVAL 25 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 25 DAY), INTERVAL 2 HOUR), '197.55.168.63', 'Chrome 129 / Windows 11', 'LOGGED_OUT'),
  (25, '87b8a16cb47f9e4cdf2ea5769af5955e1ea697e5507390e9b6e610a7a161ab7d', DATE_SUB(NOW(), INTERVAL 26 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 26 DAY), INTERVAL 2 HOUR), '197.55.175.76', 'Safari 18 / macOS Sequoia', 'LOGGED_OUT'),
  (26, 'a55361a0067cf014f67eb378eb46c07d13930ba763504eacb0886de304751ee2', DATE_SUB(NOW(), INTERVAL 27 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 27 DAY), INTERVAL 2 HOUR), '197.55.182.89', 'Chrome 129 / Android 15', 'LOGGED_OUT'),
  (27, '9a1244e7529f19132eeb9b2f58ca4ba9f9123b068328f20a6ae0251edaa725db', DATE_SUB(NOW(), INTERVAL 28 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 28 DAY), INTERVAL 2 HOUR), '197.55.189.102', 'Safari / iOS 18', 'LOGGED_OUT'),
  (28, 'b43db0f691c672c215d0c7e37d7c6df7e7474f1d57060c6c3ec86a859b3e2da6', DATE_SUB(NOW(), INTERVAL 29 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 29 DAY), INTERVAL 2 HOUR), '197.55.196.115', 'Firefox 131 / Ubuntu 24.04', 'LOGGED_OUT'),
  (29, 'aba893e84db9c8efc0d67956178f3335151b879ee1732bf93b565672dde489c6', DATE_SUB(NOW(), INTERVAL 30 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 30 DAY), INTERVAL 2 HOUR), '197.55.203.128', 'Edge 129 / Windows 11', 'LOGGED_OUT'),
  (30, 'ae85a31f86cdf69ac035c75ca45438d9fbe082e18b1d60fc4eb84868eca859dd', DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 1 DAY), INTERVAL 2 HOUR), '197.55.210.141', 'Chrome 129 / Windows 11', 'LOGGED_OUT'),
  (31, 'a7e2770b6fe6c85995fac4300b596791d8680b9c8d1385506541ebfde25f5526', DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 2 DAY), INTERVAL 2 HOUR), '197.55.217.154', 'Safari 18 / macOS Sequoia', 'LOGGED_OUT'),
  (32, '1e35d1d02a4a137ee9e597533aa701c8477e09a70e95028a8981f60df6144a5b', DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 3 DAY), INTERVAL 2 HOUR), '197.55.224.167', 'Chrome 129 / Android 15', 'LOGGED_OUT'),
  (33, '8195a8c502c6974181bd4c989e77d483befdfd72947a2ab18a1f7ccfcb247421', DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 4 DAY), INTERVAL 2 HOUR), '197.55.231.180', 'Safari / iOS 18', 'LOGGED_OUT'),
  (34, 'ecd6c47092822bdbcdc757afa3db1bf79e4c92432ab74f427fda1b70580efba1', DATE_SUB(NOW(), INTERVAL 5 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 5 DAY), INTERVAL 2 HOUR), '197.55.238.193', 'Firefox 131 / Ubuntu 24.04', 'LOGGED_OUT'),
  (35, '6ba22a0d3b6c6b21d4a95146a466d3bd40c06b54c85f0c7608466a014f7d88f7', DATE_SUB(NOW(), INTERVAL 6 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 6 DAY), INTERVAL 2 HOUR), '197.55.245.206', 'Edge 129 / Windows 11', 'LOGGED_OUT'),
  (36, '7bc88f258e4d9d0f19d4b7bcd0f8301017b0a87f5df14b9100b94074301bfef8', DATE_SUB(NOW(), INTERVAL 7 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 7 DAY), INTERVAL 24 HOUR), '197.55.2.219', 'Chrome 129 / Windows 11', 'EXPIRED'),
  (37, 'b3018746b01928014f07a676fac9ca04694e9c72714ab4be5ac355b4d52bdb71', DATE_SUB(NOW(), INTERVAL 8 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 8 DAY), INTERVAL 24 HOUR), '197.55.9.232', 'Safari 18 / macOS Sequoia', 'EXPIRED'),
  (38, '98c120e335707044883eef77107baa147ff0bb6f7455593c1a8f81f127e467a7', DATE_SUB(NOW(), INTERVAL 9 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 9 DAY), INTERVAL 24 HOUR), '197.55.16.245', 'Chrome 129 / Android 15', 'EXPIRED'),
  (39, 'f8714f66083232dd593c6e307afed9e1efb6b48b09c99607f25a8460772109a2', DATE_SUB(NOW(), INTERVAL 10 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 10 DAY), INTERVAL 24 HOUR), '197.55.23.8', 'Safari / iOS 18', 'EXPIRED'),
  (40, '2de3a30aab69736dc6693a5b837032a3f78ca3cbd4623e8636c446859b240468', DATE_SUB(NOW(), INTERVAL 11 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 11 DAY), INTERVAL 24 HOUR), '197.55.30.21', 'Firefox 131 / Ubuntu 24.04', 'EXPIRED'),
  (41, 'b254ae4ccc153c22847e349eabe3ed9d0745831e8ff79501337704effca37bbe', DATE_SUB(NOW(), INTERVAL 12 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 12 DAY), INTERVAL 24 HOUR), '197.55.37.34', 'Edge 129 / Windows 11', 'EXPIRED'),
  (42, 'ef3263a01dab4fd67511fee577e97856aa5710ff44353d0657d7a958ebe118d4', DATE_SUB(NOW(), INTERVAL 13 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 13 DAY), INTERVAL 24 HOUR), '197.55.44.47', 'Chrome 129 / Windows 11', 'EXPIRED'),
  (43, 'e3f6c97b1bb69671a1e01db7c2a1fed8a762518f2170a9a5ba7dca6e60f88ebd', DATE_SUB(NOW(), INTERVAL 14 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 14 DAY), INTERVAL 30 MINUTE), '197.55.51.60', 'Safari 18 / macOS Sequoia', 'REVOKED'),
  (44, 'ad972f01efb15154f5fc18095523087943556c1cb4a8b5024cf725642d529cd7', DATE_SUB(NOW(), INTERVAL 15 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 15 DAY), INTERVAL 30 MINUTE), '197.55.58.73', 'Chrome 129 / Android 15', 'REVOKED'),
  (45, 'da65c8bb2b54cd35c9e81f45e53615288dd5ceb173c9d42458925d20fa5c5d5e', DATE_SUB(NOW(), INTERVAL 16 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 16 DAY), INTERVAL 30 MINUTE), '197.55.65.86', 'Safari / iOS 18', 'REVOKED');

-- Companies (15)
INSERT INTO `Companies` (`industry_id`, `company_name`, `registration_number`, `description`, `website_url`, `company_size`, `founded_year`, `verification_status`) VALUES
  (1, 'NileStack Technologies', 'EG-CR-100201', 'Cloud-native software engineering studio building scalable SaaS products in Alexandria and Cairo.', 'https://nilestack.example.com', '51-200', 2018, 'VERIFIED'),
  (2, 'PayBridge FinTech', 'EG-CR-100202', 'Digital payment infrastructure and instant settlement platform serving MENA merchants.', 'https://paybridge.example.com', '201-500', 2019, 'VERIFIED'),
  (1, 'RiyadhCloud Systems', 'SA-CR-200301', 'Enterprise cloud hosting, cybersecurity, and AI platform provider in Saudi Arabia.', 'https://riyadhcloud.example.com', '501-1000', 2016, 'VERIFIED'),
  (3, 'Crescent Health Labs', 'AE-CR-300401', 'Diagnostics, telemedicine, and clinical data analytics across the GCC.', 'https://crescenthealth.example.com', '201-500', 2015, 'VERIFIED'),
  (4, 'SouqExpress Commerce', 'EG-CR-100205', 'Fast-growing omnichannel e-commerce marketplace and fulfillment network.', 'https://souqexpress.example.com', '501-1000', 2017, 'VERIFIED'),
  (5, 'Mediterranean Telecom', 'EG-CR-100206', 'Fiber connectivity and enterprise telecommunications operator.', 'https://medtel.example.com', '1001+', 2004, 'VERIFIED'),
  (6, 'Helios Solar & Wind', 'EG-CR-100207', 'Utility-scale renewable energy developer and grid optimization specialist.', 'https://heliosenergy.example.com', '51-200', 2020, 'VERIFIED'),
  (7, 'Oasis Urban Builders', 'SA-CR-200308', 'Sustainable commercial real estate and smart city civil engineering.', 'https://oasisbuilders.example.com', '1001+', 2008, 'VERIFIED'),
  (8, 'EduSphere Learning', 'EG-CR-100209', 'Interactive STEM learning platform and university bootcamps.', 'https://edusphere.example.com', '11-50', 2021, 'VERIFIED'),
  (9, 'Red Sea Maritime Logistics', 'EG-CR-100210', 'Container shipping, customs brokerage, and port logistics operations.', 'https://redsealogistics.example.com', '201-500', 2011, 'VERIFIED'),
  (10, 'PixelCraft Digital Studio', 'EG-CR-100211', 'Product design, branding, and performance marketing agency.', 'https://pixelcraft.example.com', '11-50', 2022, 'VERIFIED'),
  (11, 'Levant Precision Motors', 'JO-CR-400512', 'Automotive components manufacturing and EV battery assembly.', 'https://levantmotors.example.com', '201-500', 2013, 'VERIFIED'),
  (12, 'Green Delta Foundation', 'EG-NGO-100213', 'Non-profit organization focused on coastal conservation and youth digital literacy.', 'https://greendelta.example.com', '11-50', 2019, 'VERIFIED'),
  (2, 'Thames FinTech Partners', 'GB-CR-500614', 'Cross-border treasury and open-banking software provider in London.', 'https://thamesfintech.example.com', '51-200', 2017, 'PENDING'),
  (1, 'BerlinData AI GmbH', 'DE-CR-600715', 'Applied machine learning and enterprise search engineering firm.', 'https://berlindata.example.com', '51-200', 2020, 'VERIFIED');

-- Company_Locations (22: 15 HQ + 7 branches)
INSERT INTO `Company_Locations` (`company_id`, `city_id`, `address_line`, `postal_code`, `is_headquarters`) VALUES
  (1, 3, '14 Corniche Road, Stanley', '21523', 1),
  (2, 1, '22 Tahrir Square, Downtown', '11511', 1),
  (3, 4, 'King Fahd Road, Olaya Tower 4', '12211', 1),
  (4, 5, 'Dubai Healthcare City, Building 18', '505001', 1),
  (5, 9, '5th Settlement, Business Park B3', '11835', 1),
  (6, 2, 'Smart Village, Building B104', '12577', 1),
  (7, 1, '19 Maadi Degla Street', '11431', 1),
  (8, 4, 'Al Malqa District, Tower 9', '13521', 1),
  (9, 3, '45 Fouad Street, Attarine', '21519', 1),
  (10, 3, '8 El-Horreya Avenue, Smouha', '21615', 1),
  (11, 1, '11 Zamalek 26th of July Corridor', '11211', 1),
  (12, 15, 'King Hussein Business Park, Bldg 6', '11855', 1),
  (13, 3, '12 Kafr Abdo Garden Street', '21529', 1),
  (14, 6, '30 Canary Wharf, Level 12', 'E14 5AB', 1),
  (15, 18, 'Friedrichstrasse 114A', '10117', 1),
  (1, 1, '88 Nasr City Tech Hub', '11765', 0),
  (2, 5, 'DIFC Gate Village 5', '506501', 0),
  (3, 10, 'Tahlia Street Business Center', '23432', 0),
  (4, 12, 'Al Maryah Island Clinic Plaza', '41100', 0),
  (5, 3, '29 San Stefano Plaza', '21599', 0),
  (6, 8, 'Mansoura University Tech Wing', '35516', 0),
  (14, 7, '350 Fifth Avenue, Suite 4200', '10118', 0);

-- Departments (30: 2 per company)
INSERT INTO `Departments` (`company_id`, `department_name`, `description`) VALUES
  (1, 'Engineering', 'Software architecture, backend, and frontend development'),
  (1, 'People & Operations', 'Human resources, talent acquisition, and workplace ops'),
  (2, 'Engineering', 'Software architecture, backend, and frontend development'),
  (2, 'People & Operations', 'Human resources, talent acquisition, and workplace ops'),
  (3, 'Engineering', 'Software architecture, backend, and frontend development'),
  (3, 'People & Operations', 'Human resources, talent acquisition, and workplace ops'),
  (4, 'Engineering', 'Software architecture, backend, and frontend development'),
  (4, 'People & Operations', 'Human resources, talent acquisition, and workplace ops'),
  (5, 'Engineering', 'Software architecture, backend, and frontend development'),
  (5, 'People & Operations', 'Human resources, talent acquisition, and workplace ops'),
  (6, 'Engineering', 'Software architecture, backend, and frontend development'),
  (6, 'People & Operations', 'Human resources, talent acquisition, and workplace ops'),
  (7, 'Engineering', 'Software architecture, backend, and frontend development'),
  (7, 'People & Operations', 'Human resources, talent acquisition, and workplace ops'),
  (8, 'Engineering', 'Software architecture, backend, and frontend development'),
  (8, 'People & Operations', 'Human resources, talent acquisition, and workplace ops'),
  (9, 'Engineering', 'Software architecture, backend, and frontend development'),
  (9, 'People & Operations', 'Human resources, talent acquisition, and workplace ops'),
  (10, 'Engineering', 'Software architecture, backend, and frontend development'),
  (10, 'People & Operations', 'Human resources, talent acquisition, and workplace ops'),
  (11, 'Engineering', 'Software architecture, backend, and frontend development'),
  (11, 'People & Operations', 'Human resources, talent acquisition, and workplace ops'),
  (12, 'Engineering', 'Software architecture, backend, and frontend development'),
  (12, 'People & Operations', 'Human resources, talent acquisition, and workplace ops'),
  (13, 'Engineering', 'Software architecture, backend, and frontend development'),
  (13, 'People & Operations', 'Human resources, talent acquisition, and workplace ops'),
  (14, 'Engineering', 'Software architecture, backend, and frontend development'),
  (14, 'People & Operations', 'Human resources, talent acquisition, and workplace ops'),
  (15, 'Engineering', 'Software architecture, backend, and frontend development'),
  (15, 'People & Operations', 'Human resources, talent acquisition, and workplace ops');

-- Company_Members (19)
INSERT INTO `Company_Members` (`company_id`, `user_id`, `department_id`, `job_title`, `membership_status`, `joined_at`) VALUES
  (1, 6, 2, 'HR Manager', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 101 DAY)),
  (2, 7, 4, 'HR Manager', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 102 DAY)),
  (3, 8, 6, 'HR Manager', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 103 DAY)),
  (4, 9, 8, 'HR Manager', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 104 DAY)),
  (5, 10, 10, 'HR Manager', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 105 DAY)),
  (6, 11, 12, 'HR Manager', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 106 DAY)),
  (7, 12, 14, 'HR Manager', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 107 DAY)),
  (8, 13, 16, 'HR Manager', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 108 DAY)),
  (9, 14, 18, 'HR Manager', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 109 DAY)),
  (10, 15, 20, 'HR Manager', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 110 DAY)),
  (11, 16, 22, 'HR Manager', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 111 DAY)),
  (12, 17, 24, 'HR Manager', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 112 DAY)),
  (13, 18, 26, 'HR Manager', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 113 DAY)),
  (14, 19, 28, 'HR Manager', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 114 DAY)),
  (15, 20, 30, 'HR Manager', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 115 DAY)),
  (1, 21, 2, 'Internal Technical Recruiter', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 111 DAY)),
  (2, 22, 4, 'Internal Technical Recruiter', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 112 DAY)),
  (3, 23, 6, 'Internal Technical Recruiter', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 113 DAY)),
  (5, 24, 10, 'Internal Technical Recruiter', 'ACTIVE', DATE_SUB(NOW(), INTERVAL 114 DAY));

-- Recruiters (10; triggers auto-assign Recruiter role)
INSERT INTO `Recruiters` (`user_id`, `recruiter_type`, `professional_title`, `years_of_experience`) VALUES
  (21, 'INTERNAL', 'Senior Technical Recruiter', 6.5),
  (22, 'INTERNAL', 'FinTech Talent Acquisition Specialist', 5.0),
  (23, 'INTERNAL', 'Cloud & Security Recruiter', 7.0),
  (24, 'INTERNAL', 'E-Commerce Hiring Partner', 4.5),
  (25, 'AGENCY', 'Lead Executive Recruiter', 8.0),
  (26, 'AGENCY', 'GCC Healthcare & Tech Recruiter', 6.0),
  (27, 'AGENCY', 'Engineering Staffing Consultant', 5.5),
  (28, 'AGENCY', 'Alexandria Software Talent Scout', 4.0),
  (29, 'FREELANCE', 'Independent Tech Headhunter', 7.5),
  (30, 'FREELANCE', 'Global Remote Talent Advisor', 9.0);

-- Recruiter_Clients (16)
INSERT INTO `Recruiter_Clients` (`recruiter_id`, `company_id`, `agency_id`, `start_date`, `end_date`, `relationship_status`) VALUES
  (1, 1, NULL, '2025-01-10', NULL, 'ACTIVE'),
  (2, 2, NULL, '2025-02-01', NULL, 'ACTIVE'),
  (3, 3, NULL, '2025-01-15', NULL, 'ACTIVE'),
  (4, 5, NULL, '2025-03-01', NULL, 'ACTIVE'),
  (5, 1, 1, '2025-04-01', NULL, 'ACTIVE'),
  (5, 6, 1, '2025-05-01', NULL, 'ACTIVE'),
  (5, 7, 1, '2024-06-01', '2025-06-01', 'ENDED'),
  (6, 4, 2, '2025-03-15', NULL, 'ACTIVE'),
  (6, 14, 2, '2025-06-01', NULL, 'ACTIVE'),
  (7, 3, 3, '2025-02-10', NULL, 'ACTIVE'),
  (7, 8, 3, '2025-04-20', NULL, 'ACTIVE'),
  (8, 9, 4, '2025-05-15', NULL, 'ACTIVE'),
  (8, 10, 4, '2025-06-10', NULL, 'ACTIVE'),
  (9, 11, NULL, '2025-07-01', NULL, 'ACTIVE'),
  (9, 12, NULL, '2025-08-01', NULL, 'ACTIVE'),
  (10, 15, NULL, '2025-07-15', NULL, 'ACTIVE');

-- Job_Seekers (30; triggers auto-assign Job Seeker role)
INSERT INTO `Job_Seekers` (`user_id`, `date_of_birth`, `current_job_title`, `years_of_experience`, `professional_summary`, `profile_visibility`) VALUES
  (31, '1989-02-02', 'Senior Backend Engineer', 6.5, 'Backend specialist experienced in Python, Django, MySQL, and Azure microservices.', 'PUBLIC'),
  (32, '1990-03-03', 'Full-Stack Developer', 4.0, 'Full-stack JavaScript/TypeScript engineer building responsive React and Node.js apps.', 'PUBLIC'),
  (33, '1991-04-04', 'Data Scientist', 3.5, 'Applied ML practitioner focused on NLP, Python, PyTorch, and business analytics.', 'RECRUITERS_ONLY'),
  (34, '1992-05-05', 'DevOps Engineer', 5.0, 'Cloud automation engineer skilled in Docker, Kubernetes, Terraform, and Azure.', 'PUBLIC'),
  (35, '1993-06-06', 'UI/UX Designer', 4.5, 'Product designer specializing in Figma design systems and mobile usability research.', 'PUBLIC'),
  (36, '1994-07-07', 'Software Engineering Intern', 0.5, 'Computer Science senior at Alexandria University passionate about backend and cloud.', 'PUBLIC'),
  (37, '1995-08-08', 'Frontend Engineer', 3.0, 'React and TypeScript developer crafting accessible, high-performance web interfaces.', 'RECRUITERS_ONLY'),
  (38, '1996-09-09', 'Data Engineer', 4.5, 'ETL and big-data engineer building Spark and PostgreSQL analytical pipelines.', 'PUBLIC'),
  (39, '1997-10-10', 'Financial Analyst', 5.5, 'Corporate finance analyst skilled in three-statement modeling, Power BI, and SQL.', 'RECRUITERS_ONLY'),
  (40, '1998-11-11', 'Mobile App Developer', 3.5, 'Cross-platform Flutter engineer with 10+ published consumer and FinTech apps.', 'PUBLIC'),
  (41, '1999-12-12', 'Digital Marketing Specialist', 4.0, 'Performance marketer focused on full-funnel growth, SEO, and analytics.', 'PUBLIC'),
  (42, '2000-01-13', 'Java Microservices Developer', 6.0, 'Enterprise Java and Spring Boot engineer for high-throughput payment gateways.', 'RECRUITERS_ONLY'),
  (43, '2001-02-14', 'Product Manager', 5.0, 'Agile product manager leading B2B SaaS roadmaps and stakeholder alignment.', 'PUBLIC'),
  (44, '2002-03-15', 'Cloud Solutions Architect', 8.0, 'Principal cloud architect designing resilient multi-region AWS and Azure systems.', 'PUBLIC'),
  (45, '1988-04-16', 'Junior Data Analyst', 1.5, 'Detail-oriented analyst proficient in SQL, Python Pandas, and Power BI dashboards.', 'PUBLIC'),
  (46, '1989-05-17', 'Enterprise Account Executive', 7.0, 'B2B SaaS sales leader with strong GCC enterprise relationships.', 'RECRUITERS_ONLY'),
  (47, '1990-06-18', 'Cybersecurity & Linux Admin', 5.0, 'Linux systems administrator experienced in hardening production cloud servers.', 'PUBLIC'),
  (48, '1991-07-19', 'Supply Chain Coordinator', 4.0, 'Logistics operations specialist optimizing maritime and last-mile delivery.', 'RECRUITERS_ONLY'),
  (49, '1992-08-20', 'Angular Frontend Developer', 3.5, 'Enterprise Angular and TypeScript engineer for banking and telecom portals.', 'PUBLIC'),
  (50, '1993-09-21', 'QA & Test Automation Engineer', 3.0, 'Quality engineer building automated API and end-to-end test suites.', 'RECRUITERS_ONLY'),
  (51, '1994-10-22', 'Computer Science Undergraduate', 0.0, 'Third-year student seeking summer software or data engineering internships.', 'PUBLIC'),
  (52, '1995-11-23', 'Go Backend Engineer', 4.5, 'Systems-minded Go developer building low-latency APIs and Redis caches.', 'PUBLIC'),
  (53, '1996-12-24', 'Community Volunteer Coordinator', 2.0, 'Passionate about environmental conservation, youth mentoring, and NGO outreach.', 'PUBLIC'),
  (54, '1997-01-25', 'C# .NET Cloud Developer', 5.5, 'Microsoft stack engineer building enterprise APIs on .NET and Azure.', 'RECRUITERS_ONLY'),
  (55, '1998-02-26', 'Machine Learning Engineer', 4.0, 'MLOps and computer vision engineer deploying PyTorch models on Kubernetes.', 'PUBLIC'),
  (56, '1999-03-01', 'FinTech Product Designer', 6.0, 'Senior UX designer specializing in checkout flows and open banking.', 'PUBLIC'),
  (57, '2000-04-02', 'Business Intelligence Developer', 4.5, 'BI developer designing executive KPI dashboards in Power BI and SQL.', 'RECRUITERS_ONLY'),
  (58, '2001-05-03', 'Graduate Data Intern', 0.5, 'Recent statistics graduate eager to apply Python and SQL in real-world teams.', 'PRIVATE'),
  (59, '2002-06-04', 'Operations Analyst', 3.0, 'Process improvement analyst experienced in Agile Scrum and operational reporting.', 'RECRUITERS_ONLY'),
  (60, '1988-07-05', 'Junior Web Developer', 1.0, 'Self-motivated web developer building modern JavaScript and SQL applications.', 'PRIVATE');

-- Educations (35)
INSERT INTO `Educations` (`seeker_id`, `institution_name`, `degree`, `field_of_study`, `start_date`, `end_date`, `grade`, `description`) VALUES
  (1, 'Alexandria University', 'B.Sc.', 'Computer Science', '2013-09-01', '2017-06-30', 'Very Good (3.5 GPA)', 'Undergraduate studies in Computer Science.'),
  (2, 'Cairo University', 'B.Sc.', 'Computer Engineering', '2014-09-01', '2018-06-30', 'First Class Honours', 'Undergraduate studies in Computer Engineering.'),
  (3, 'Ain Shams University', 'B.Sc.', 'Data Science & Statistics', '2015-09-01', '2019-06-30', '3.7 GPA', 'Undergraduate studies in Data Science & Statistics.'),
  (4, 'American University in Cairo', 'B.A.', 'Business Administration', '2016-09-01', '2020-06-30', '3.4 GPA', 'Undergraduate studies in Business Administration.'),
  (5, 'Arab Academy for Science & Technology', 'B.Sc.', 'Information Systems', '2017-09-01', '2021-06-30', 'Excellent (3.85 GPA)', 'Undergraduate studies in Information Systems.'),
  (6, 'King Saud University', 'B.F.A.', 'Graphic & Digital Design', '2018-09-01', NULL, 'Very Good (3.5 GPA)', 'Undergraduate studies in Graphic & Digital Design.'),
  (7, 'American University of Sharjah', 'B.Com.', 'Finance & Accounting', '2019-09-01', '2023-06-30', 'First Class Honours', 'Undergraduate studies in Finance & Accounting.'),
  (8, 'University of Jordan', 'B.Sc.', 'Industrial Engineering', '2020-09-01', '2024-06-30', '3.7 GPA', 'Undergraduate studies in Industrial Engineering.'),
  (9, 'University of Manchester', 'B.Sc.', 'Computer Science', '2021-09-01', '2025-06-30', '3.4 GPA', 'Undergraduate studies in Computer Science.'),
  (10, 'Technical University of Munich', 'B.Sc.', 'Computer Engineering', '2022-09-01', '2026-06-30', 'Excellent (3.85 GPA)', 'Undergraduate studies in Computer Engineering.'),
  (11, 'Alexandria University', 'B.Sc.', 'Data Science & Statistics', '2012-09-01', '2016-06-30', 'Very Good (3.5 GPA)', 'Undergraduate studies in Data Science & Statistics.'),
  (12, 'Cairo University', 'B.A.', 'Business Administration', '2013-09-01', '2017-06-30', 'First Class Honours', 'Undergraduate studies in Business Administration.'),
  (13, 'Ain Shams University', 'B.Sc.', 'Information Systems', '2014-09-01', '2018-06-30', '3.7 GPA', 'Undergraduate studies in Information Systems.'),
  (14, 'American University in Cairo', 'B.F.A.', 'Graphic & Digital Design', '2015-09-01', '2019-06-30', '3.4 GPA', 'Undergraduate studies in Graphic & Digital Design.'),
  (15, 'Arab Academy for Science & Technology', 'B.Com.', 'Finance & Accounting', '2016-09-01', '2020-06-30', 'Excellent (3.85 GPA)', 'Undergraduate studies in Finance & Accounting.'),
  (16, 'King Saud University', 'B.Sc.', 'Industrial Engineering', '2017-09-01', '2021-06-30', 'Very Good (3.5 GPA)', 'Undergraduate studies in Industrial Engineering.'),
  (17, 'American University of Sharjah', 'B.Sc.', 'Computer Science', '2018-09-01', '2022-06-30', 'First Class Honours', 'Undergraduate studies in Computer Science.'),
  (18, 'University of Jordan', 'B.Sc.', 'Computer Engineering', '2019-09-01', '2023-06-30', '3.7 GPA', 'Undergraduate studies in Computer Engineering.'),
  (19, 'University of Manchester', 'B.Sc.', 'Data Science & Statistics', '2020-09-01', '2024-06-30', '3.4 GPA', 'Undergraduate studies in Data Science & Statistics.'),
  (20, 'Technical University of Munich', 'B.A.', 'Business Administration', '2021-09-01', '2025-06-30', 'Excellent (3.85 GPA)', 'Undergraduate studies in Business Administration.'),
  (21, 'Alexandria University', 'B.Sc.', 'Information Systems', '2022-09-01', NULL, 'Very Good (3.5 GPA)', 'Undergraduate studies in Information Systems.'),
  (22, 'Cairo University', 'B.F.A.', 'Graphic & Digital Design', '2012-09-01', '2016-06-30', 'First Class Honours', 'Undergraduate studies in Graphic & Digital Design.'),
  (23, 'Ain Shams University', 'B.Com.', 'Finance & Accounting', '2013-09-01', '2017-06-30', '3.7 GPA', 'Undergraduate studies in Finance & Accounting.'),
  (24, 'American University in Cairo', 'B.Sc.', 'Industrial Engineering', '2014-09-01', '2018-06-30', '3.4 GPA', 'Undergraduate studies in Industrial Engineering.'),
  (25, 'Arab Academy for Science & Technology', 'B.Sc.', 'Computer Science', '2015-09-01', '2019-06-30', 'Excellent (3.85 GPA)', 'Undergraduate studies in Computer Science.'),
  (26, 'King Saud University', 'B.Sc.', 'Computer Engineering', '2016-09-01', '2020-06-30', 'Very Good (3.5 GPA)', 'Undergraduate studies in Computer Engineering.'),
  (27, 'American University of Sharjah', 'B.Sc.', 'Data Science & Statistics', '2017-09-01', '2021-06-30', 'First Class Honours', 'Undergraduate studies in Data Science & Statistics.'),
  (28, 'University of Jordan', 'B.A.', 'Business Administration', '2018-09-01', '2022-06-30', '3.7 GPA', 'Undergraduate studies in Business Administration.'),
  (29, 'University of Manchester', 'B.Sc.', 'Information Systems', '2019-09-01', '2023-06-30', '3.4 GPA', 'Undergraduate studies in Information Systems.'),
  (30, 'Technical University of Munich', 'B.F.A.', 'Graphic & Digital Design', '2020-09-01', '2024-06-30', 'Excellent (3.85 GPA)', 'Undergraduate studies in Graphic & Digital Design.'),
  (1, 'Cairo University', 'M.Sc.', 'Applied Computing & Analytics', '2020-09-01', '2022-06-30', 'Distinction (3.9 GPA)', 'Graduate thesis on scalable enterprise systems.'),
  (3, 'Cairo University', 'M.Sc.', 'Applied Computing & Analytics', '2020-09-01', '2022-06-30', 'Distinction (3.9 GPA)', 'Graduate thesis on scalable enterprise systems.'),
  (9, 'Cairo University', 'M.Sc.', 'Applied Computing & Analytics', '2020-09-01', '2022-06-30', 'Distinction (3.9 GPA)', 'Graduate thesis on scalable enterprise systems.'),
  (14, 'Cairo University', 'M.Sc.', 'Applied Computing & Analytics', '2020-09-01', '2022-06-30', 'Distinction (3.9 GPA)', 'Graduate thesis on scalable enterprise systems.'),
  (25, 'Cairo University', 'M.Sc.', 'Applied Computing & Analytics', '2020-09-01', '2022-06-30', 'Distinction (3.9 GPA)', 'Graduate thesis on scalable enterprise systems.');

-- Work_Experiences (45)
INSERT INTO `Work_Experiences` (`seeker_id`, `employer_name`, `job_title`, `employment_type`, `start_date`, `end_date`, `is_current`, `responsibilities`, `achievements`) VALUES
  (1, 'Cairo Digital Labs', 'Senior Backend Engineer', 'FULL_TIME', '2024-02-01', NULL, 1, 'Leading core deliverables as Senior Backend Engineer in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (1, 'Pyramids FinServ', 'Junior Backend Engineer', 'FULL_TIME', '2019-07-01', '2022-01-31', 0, 'Supported senior engineers and contributed to core product releases.', 'Automated internal reporting workflows saving 10 hours per week.'),
  (2, 'GulfTech Innovations', 'Full-Stack Developer', 'FULL_TIME', '2024-03-01', NULL, 1, 'Leading core deliverables as Full-Stack Developer in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (2, 'Cedar Cloud Co.', 'Junior Full-Stack Developer', 'FULL_TIME', '2019-07-01', '2022-01-31', 0, 'Supported senior engineers and contributed to core product releases.', 'Automated internal reporting workflows saving 10 hours per week.'),
  (3, 'Alexandria Systems', 'Data Scientist', 'FULL_TIME', '2022-03-01', '2025-11-30', 0, 'Delivered production features and operational reports as Data Scientist.', 'Recognized as top performer in annual review.'),
  (3, 'BlueWave Commerce', 'Junior Data Scientist', 'FULL_TIME', '2019-07-01', '2022-01-31', 0, 'Supported senior engineers and contributed to core product releases.', 'Automated internal reporting workflows saving 10 hours per week.'),
  (4, 'Horizon Analytics', 'DevOps Engineer', 'FULL_TIME', '2024-05-01', NULL, 1, 'Leading core deliverables as DevOps Engineer in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (4, 'Atlas Engineering', 'Junior DevOps Engineer', 'FULL_TIME', '2019-07-01', '2022-01-31', 0, 'Supported senior engineers and contributed to core product releases.', 'Automated internal reporting workflows saving 10 hours per week.'),
  (5, 'Pyramids FinServ', 'UI/UX Designer', 'FULL_TIME', '2024-06-01', NULL, 1, 'Leading core deliverables as UI/UX Designer in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (5, 'Apex Media Group', 'Junior UI/UX Designer', 'FULL_TIME', '2019-07-01', '2022-01-31', 0, 'Supported senior engineers and contributed to core product releases.', 'Automated internal reporting workflows saving 10 hours per week.'),
  (6, 'Cedar Cloud Co.', 'Software Engineering Intern', 'INTERNSHIP', '2022-03-01', '2025-11-30', 0, 'Delivered production features and operational reports as Software Engineering Intern.', 'Recognized as top performer in annual review.'),
  (6, 'Delta Softworks', 'Junior Software Engineering Intern', 'FULL_TIME', '2019-07-01', '2022-01-31', 0, 'Supported senior engineers and contributed to core product releases.', 'Automated internal reporting workflows saving 10 hours per week.'),
  (7, 'BlueWave Commerce', 'Frontend Engineer', 'FULL_TIME', '2024-08-01', NULL, 1, 'Leading core deliverables as Frontend Engineer in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (7, 'Cairo Digital Labs', 'Junior Frontend Engineer', 'FULL_TIME', '2019-07-01', '2022-01-31', 0, 'Supported senior engineers and contributed to core product releases.', 'Automated internal reporting workflows saving 10 hours per week.'),
  (8, 'Atlas Engineering', 'Data Engineer', 'FULL_TIME', '2024-09-01', NULL, 1, 'Leading core deliverables as Data Engineer in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (8, 'GulfTech Innovations', 'Junior Data Engineer', 'FULL_TIME', '2019-07-01', '2022-01-31', 0, 'Supported senior engineers and contributed to core product releases.', 'Automated internal reporting workflows saving 10 hours per week.'),
  (9, 'Apex Media Group', 'Financial Analyst', 'FULL_TIME', '2022-03-01', '2025-11-30', 0, 'Delivered production features and operational reports as Financial Analyst.', 'Recognized as top performer in annual review.'),
  (9, 'Alexandria Systems', 'Junior Financial Analyst', 'FULL_TIME', '2019-07-01', '2022-01-31', 0, 'Supported senior engineers and contributed to core product releases.', 'Automated internal reporting workflows saving 10 hours per week.'),
  (10, 'Delta Softworks', 'Mobile App Developer', 'FULL_TIME', '2024-11-01', NULL, 1, 'Leading core deliverables as Mobile App Developer in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (10, 'Horizon Analytics', 'Junior Mobile App Developer', 'FULL_TIME', '2019-07-01', '2022-01-31', 0, 'Supported senior engineers and contributed to core product releases.', 'Automated internal reporting workflows saving 10 hours per week.'),
  (11, 'Cairo Digital Labs', 'Digital Marketing Specialist', 'FULL_TIME', '2024-01-01', NULL, 1, 'Leading core deliverables as Digital Marketing Specialist in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (11, 'Pyramids FinServ', 'Junior Digital Marketing Specialist', 'FULL_TIME', '2019-07-01', '2022-01-31', 0, 'Supported senior engineers and contributed to core product releases.', 'Automated internal reporting workflows saving 10 hours per week.'),
  (12, 'GulfTech Innovations', 'Java Microservices Developer', 'FULL_TIME', '2022-03-01', '2025-11-30', 0, 'Delivered production features and operational reports as Java Microservices Developer.', 'Recognized as top performer in annual review.'),
  (12, 'Cedar Cloud Co.', 'Junior Java Microservices Developer', 'FULL_TIME', '2019-07-01', '2022-01-31', 0, 'Supported senior engineers and contributed to core product releases.', 'Automated internal reporting workflows saving 10 hours per week.'),
  (13, 'Alexandria Systems', 'Product Manager', 'FULL_TIME', '2024-03-01', NULL, 1, 'Leading core deliverables as Product Manager in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (13, 'BlueWave Commerce', 'Junior Product Manager', 'FULL_TIME', '2019-07-01', '2022-01-31', 0, 'Supported senior engineers and contributed to core product releases.', 'Automated internal reporting workflows saving 10 hours per week.'),
  (14, 'Horizon Analytics', 'Cloud Solutions Architect', 'FULL_TIME', '2024-04-01', NULL, 1, 'Leading core deliverables as Cloud Solutions Architect in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (14, 'Atlas Engineering', 'Junior Cloud Solutions Architect', 'FULL_TIME', '2019-07-01', '2022-01-31', 0, 'Supported senior engineers and contributed to core product releases.', 'Automated internal reporting workflows saving 10 hours per week.'),
  (15, 'Pyramids FinServ', 'Junior Data Analyst', 'FULL_TIME', '2022-03-01', '2025-11-30', 0, 'Delivered production features and operational reports as Junior Data Analyst.', 'Recognized as top performer in annual review.'),
  (15, 'Apex Media Group', 'Junior Junior Data Analyst', 'FULL_TIME', '2019-07-01', '2022-01-31', 0, 'Supported senior engineers and contributed to core product releases.', 'Automated internal reporting workflows saving 10 hours per week.'),
  (16, 'Cedar Cloud Co.', 'Enterprise Account Executive', 'FULL_TIME', '2024-06-01', NULL, 1, 'Leading core deliverables as Enterprise Account Executive in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (17, 'BlueWave Commerce', 'Cybersecurity & Linux Admin', 'FULL_TIME', '2024-07-01', NULL, 1, 'Leading core deliverables as Cybersecurity & Linux Admin in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (18, 'Atlas Engineering', 'Supply Chain Coordinator', 'FULL_TIME', '2022-03-01', '2025-11-30', 0, 'Delivered production features and operational reports as Supply Chain Coordinator.', 'Recognized as top performer in annual review.'),
  (19, 'Apex Media Group', 'Angular Frontend Developer', 'FULL_TIME', '2024-09-01', NULL, 1, 'Leading core deliverables as Angular Frontend Developer in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (20, 'Delta Softworks', 'QA & Test Automation Engineer', 'FULL_TIME', '2024-10-01', NULL, 1, 'Leading core deliverables as QA & Test Automation Engineer in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (21, 'Cairo Digital Labs', 'Computer Science Undergraduate', 'INTERNSHIP', '2022-03-01', '2025-11-30', 0, 'Delivered production features and operational reports as Computer Science Undergraduate.', 'Recognized as top performer in annual review.'),
  (22, 'GulfTech Innovations', 'Go Backend Engineer', 'FULL_TIME', '2024-01-01', NULL, 1, 'Leading core deliverables as Go Backend Engineer in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (23, 'Alexandria Systems', 'Community Volunteer Coordinator', 'VOLUNTEER', '2024-02-01', NULL, 1, 'Leading core deliverables as Community Volunteer Coordinator in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (24, 'Horizon Analytics', 'C# .NET Cloud Developer', 'FULL_TIME', '2022-03-01', '2025-11-30', 0, 'Delivered production features and operational reports as C# .NET Cloud Developer.', 'Recognized as top performer in annual review.'),
  (25, 'Pyramids FinServ', 'Machine Learning Engineer', 'FULL_TIME', '2024-04-01', NULL, 1, 'Leading core deliverables as Machine Learning Engineer in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (26, 'Cedar Cloud Co.', 'FinTech Product Designer', 'FULL_TIME', '2024-05-01', NULL, 1, 'Leading core deliverables as FinTech Product Designer in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (27, 'BlueWave Commerce', 'Business Intelligence Developer', 'FULL_TIME', '2022-03-01', '2025-11-30', 0, 'Delivered production features and operational reports as Business Intelligence Developer.', 'Recognized as top performer in annual review.'),
  (28, 'Atlas Engineering', 'Graduate Data Intern', 'INTERNSHIP', '2024-07-01', NULL, 1, 'Leading core deliverables as Graduate Data Intern in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (29, 'Apex Media Group', 'Operations Analyst', 'FULL_TIME', '2024-08-01', NULL, 1, 'Leading core deliverables as Operations Analyst in cross-functional agile squads.', 'Improved system reliability and reduced turnaround time by 25%.'),
  (30, 'Delta Softworks', 'Junior Web Developer', 'FULL_TIME', '2022-03-01', '2025-11-30', 0, 'Delivered production features and operational reports as Junior Web Developer.', 'Recognized as top performer in annual review.');

-- Resumes (40: 1 default v1 per seeker + 10 v2 non-default)
INSERT INTO `Resumes` (`seeker_id`, `file_name`, `file_url`, `file_type`, `is_default`, `version_number`) VALUES
  (1, 'youssef_ibrahim_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/1/v1.pdf', 'PDF', 1, 1),
  (2, 'mostafa_ahmed_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/2/v1.pdf', 'PDF', 1, 1),
  (3, 'aya_mahmoud_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/3/v1.pdf', 'PDF', 1, 1),
  (4, 'seif_khaled_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/4/v1.pdf', 'PDF', 1, 1),
  (5, 'farah_tarek_cv_v1.docx', 'https://cdn.jobportal.example.com/resumes/5/v1.docx', 'DOCX', 1, 1),
  (6, 'ahmed_mostafa_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/6/v1.pdf', 'PDF', 1, 1),
  (7, 'menna_walid_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/7/v1.pdf', 'PDF', 1, 1),
  (8, 'abdelrahman_saeed_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/8/v1.pdf', 'PDF', 1, 1),
  (9, 'habiba_yasser_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/9/v1.pdf', 'PDF', 1, 1),
  (10, 'zeyad_ashraf_cv_v1.docx', 'https://cdn.jobportal.example.com/resumes/10/v1.docx', 'DOCX', 1, 1),
  (11, 'malak_hossam_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/11/v1.pdf', 'PDF', 1, 1),
  (12, 'marwan_ayman_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/12/v1.pdf', 'PDF', 1, 1),
  (13, 'hagar_magdy_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/13/v1.pdf', 'PDF', 1, 1),
  (14, 'mohamed_essam_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/14/v1.pdf', 'PDF', 1, 1),
  (15, 'rawan_ehab_cv_v1.docx', 'https://cdn.jobportal.example.com/resumes/15/v1.docx', 'DOCX', 1, 1),
  (16, 'ali_al-ghamdi_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/16/v1.pdf', 'PDF', 1, 1),
  (17, 'sara_al-zahrani_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/17/v1.pdf', 'PDF', 1, 1),
  (18, 'rashid_al-nuaimi_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/18/v1.pdf', 'PDF', 1, 1),
  (19, 'lina_haddad_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/19/v1.pdf', 'PDF', 1, 1),
  (20, 'tariq_mansoor_cv_v1.docx', 'https://cdn.jobportal.example.com/resumes/20/v1.docx', 'DOCX', 1, 1),
  (21, 'nour_el-din_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/21/v1.pdf', 'PDF', 1, 1),
  (22, 'kareem_fathy_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/22/v1.pdf', 'PDF', 1, 1),
  (23, 'dalia_shaker_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/23/v1.pdf', 'PDF', 1, 1),
  (24, 'hazem_reda_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/24/v1.pdf', 'PDF', 1, 1),
  (25, 'esraa_nasser_cv_v1.docx', 'https://cdn.jobportal.example.com/resumes/25/v1.docx', 'DOCX', 1, 1),
  (26, 'liam_oconnor_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/26/v1.pdf', 'PDF', 1, 1),
  (27, 'sofia_rossi_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/27/v1.pdf', 'PDF', 1, 1),
  (28, 'lucas_meyer_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/28/v1.pdf', 'PDF', 1, 1),
  (29, 'amira_gaber_cv_v1.pdf', 'https://cdn.jobportal.example.com/resumes/29/v1.pdf', 'PDF', 1, 1),
  (30, 'badr_el-gamal_cv_v1.docx', 'https://cdn.jobportal.example.com/resumes/30/v1.docx', 'DOCX', 1, 1),
  (1, 'youssef_ibrahim_cv_v2.pdf', 'https://cdn.jobportal.example.com/resumes/1/v2.pdf', 'PDF', 0, 2),
  (2, 'mostafa_ahmed_cv_v2.pdf', 'https://cdn.jobportal.example.com/resumes/2/v2.pdf', 'PDF', 0, 2),
  (3, 'aya_mahmoud_cv_v2.pdf', 'https://cdn.jobportal.example.com/resumes/3/v2.pdf', 'PDF', 0, 2),
  (4, 'seif_khaled_cv_v2.pdf', 'https://cdn.jobportal.example.com/resumes/4/v2.pdf', 'PDF', 0, 2),
  (5, 'farah_tarek_cv_v2.pdf', 'https://cdn.jobportal.example.com/resumes/5/v2.pdf', 'PDF', 0, 2),
  (6, 'ahmed_mostafa_cv_v2.pdf', 'https://cdn.jobportal.example.com/resumes/6/v2.pdf', 'PDF', 0, 2),
  (7, 'menna_walid_cv_v2.pdf', 'https://cdn.jobportal.example.com/resumes/7/v2.pdf', 'PDF', 0, 2),
  (8, 'abdelrahman_saeed_cv_v2.pdf', 'https://cdn.jobportal.example.com/resumes/8/v2.pdf', 'PDF', 0, 2),
  (9, 'habiba_yasser_cv_v2.pdf', 'https://cdn.jobportal.example.com/resumes/9/v2.pdf', 'PDF', 0, 2),
  (10, 'zeyad_ashraf_cv_v2.pdf', 'https://cdn.jobportal.example.com/resumes/10/v2.pdf', 'PDF', 0, 2);

-- Seeker_Skills (90)
INSERT INTO `Seeker_Skills` (`seeker_id`, `skill_id`, `proficiency_level`, `years_used`) VALUES
  (1, 4, 'INTERMEDIATE', 1.0),
  (1, 9, 'ADVANCED', 2.5),
  (1, 14, 'EXPERT', 4.0),
  (2, 7, 'ADVANCED', 1.0),
  (2, 12, 'EXPERT', 2.5),
  (2, 17, 'BEGINNER', 4.0),
  (3, 10, 'EXPERT', 1.0),
  (3, 15, 'BEGINNER', 2.5),
  (3, 20, 'INTERMEDIATE', 4.0),
  (4, 13, 'BEGINNER', 1.0),
  (4, 18, 'INTERMEDIATE', 2.5),
  (4, 23, 'ADVANCED', 4.0),
  (5, 16, 'INTERMEDIATE', 1.0),
  (5, 21, 'ADVANCED', 2.5),
  (5, 26, 'EXPERT', 4.0),
  (6, 19, 'ADVANCED', 1.0),
  (6, 24, 'EXPERT', 1.0),
  (6, 29, 'BEGINNER', 1.0),
  (7, 22, 'EXPERT', 1.0),
  (7, 27, 'BEGINNER', 2.5),
  (7, 32, 'INTERMEDIATE', 3.5),
  (8, 25, 'BEGINNER', 1.0),
  (8, 30, 'INTERMEDIATE', 2.5),
  (8, 35, 'ADVANCED', 4.0),
  (9, 28, 'INTERMEDIATE', 1.0),
  (9, 33, 'ADVANCED', 2.5),
  (9, 3, 'EXPERT', 4.0),
  (10, 31, 'ADVANCED', 1.0),
  (10, 1, 'EXPERT', 2.5),
  (10, 6, 'BEGINNER', 4.0),
  (11, 34, 'EXPERT', 1.0),
  (11, 4, 'BEGINNER', 2.5),
  (11, 9, 'INTERMEDIATE', 4.0),
  (12, 2, 'BEGINNER', 1.0),
  (12, 7, 'INTERMEDIATE', 2.5),
  (12, 12, 'ADVANCED', 4.0),
  (13, 5, 'INTERMEDIATE', 1.0),
  (13, 10, 'ADVANCED', 2.5),
  (13, 15, 'EXPERT', 4.0),
  (14, 8, 'ADVANCED', 1.0),
  (14, 13, 'EXPERT', 2.5),
  (14, 18, 'BEGINNER', 4.0),
  (15, 11, 'EXPERT', 1.0),
  (15, 16, 'BEGINNER', 2.0),
  (15, 21, 'INTERMEDIATE', 2.0),
  (16, 14, 'BEGINNER', 1.0),
  (16, 19, 'INTERMEDIATE', 2.5),
  (16, 24, 'ADVANCED', 4.0),
  (17, 17, 'INTERMEDIATE', 1.0),
  (17, 22, 'ADVANCED', 2.5),
  (17, 27, 'EXPERT', 4.0),
  (18, 20, 'ADVANCED', 1.0),
  (18, 25, 'EXPERT', 2.5),
  (18, 30, 'BEGINNER', 4.0),
  (19, 23, 'EXPERT', 1.0),
  (19, 28, 'BEGINNER', 2.5),
  (19, 33, 'INTERMEDIATE', 4.0),
  (20, 26, 'BEGINNER', 1.0),
  (20, 31, 'INTERMEDIATE', 2.5),
  (20, 1, 'ADVANCED', 3.5),
  (21, 29, 'INTERMEDIATE', 0.5),
  (21, 34, 'ADVANCED', 0.5),
  (21, 4, 'EXPERT', 0.5),
  (22, 32, 'ADVANCED', 1.0),
  (22, 2, 'EXPERT', 2.5),
  (22, 7, 'BEGINNER', 4.0),
  (23, 35, 'EXPERT', 1.0),
  (23, 5, 'BEGINNER', 2.5),
  (23, 10, 'INTERMEDIATE', 2.5),
  (24, 3, 'BEGINNER', 1.0),
  (24, 8, 'INTERMEDIATE', 2.5),
  (24, 13, 'ADVANCED', 4.0),
  (25, 6, 'INTERMEDIATE', 1.0),
  (25, 11, 'ADVANCED', 2.5),
  (25, 16, 'EXPERT', 4.0),
  (26, 9, 'ADVANCED', 1.0),
  (26, 14, 'EXPERT', 2.5),
  (26, 19, 'BEGINNER', 4.0),
  (27, 12, 'EXPERT', 1.0),
  (27, 17, 'BEGINNER', 2.5),
  (27, 22, 'INTERMEDIATE', 4.0),
  (28, 15, 'BEGINNER', 1.0),
  (28, 20, 'INTERMEDIATE', 1.0),
  (28, 25, 'ADVANCED', 1.0),
  (29, 18, 'INTERMEDIATE', 1.0),
  (29, 23, 'ADVANCED', 2.5),
  (29, 28, 'EXPERT', 3.5),
  (30, 21, 'ADVANCED', 1.0),
  (30, 26, 'EXPERT', 1.5),
  (30, 31, 'BEGINNER', 1.5);

-- Certifications (25)
INSERT INTO `Certifications` (`seeker_id`, `certification_name`, `issuing_organization`, `issue_date`, `expiry_date`, `credential_id`, `credential_url`) VALUES
  (1, 'Microsoft Certified: Azure Fundamentals', 'Microsoft', '2023-01-15', '2026-01-15', 'CRED-2024-10000', 'https://verify.example.com/cert/10000'),
  (2, 'Microsoft Certified: Azure Developer Associate', 'Microsoft', '2024-02-15', '2027-02-15', 'CRED-2025-10001', 'https://verify.example.com/cert/10001'),
  (3, 'AWS Certified Solutions Architect - Associate', 'Amazon Web Services', '2025-03-15', '2028-03-15', 'CRED-2024-10002', 'https://verify.example.com/cert/10002'),
  (4, 'Certified Kubernetes Administrator (CKA)', 'CNCF', '2023-04-15', '2026-04-15', 'CRED-2025-10003', 'https://verify.example.com/cert/10003'),
  (5, 'Google Data Analytics Professional Certificate', 'Google', '2024-05-15', NULL, 'CRED-2024-10004', 'https://verify.example.com/cert/10004'),
  (6, 'Professional Scrum Master I (PSM I)', 'Scrum.org', '2025-06-15', NULL, 'CRED-2025-10005', 'https://verify.example.com/cert/10005'),
  (7, 'CFA Level I', 'CFA Institute', '2023-07-15', NULL, 'CRED-2024-10006', 'https://verify.example.com/cert/10006'),
  (8, 'Meta Front-End Developer Certificate', 'Meta', '2024-08-15', NULL, 'CRED-2025-10007', 'https://verify.example.com/cert/10007'),
  (9, 'Oracle Certified Professional: Java SE', 'Oracle', '2025-09-15', NULL, 'CRED-2024-10008', 'https://verify.example.com/cert/10008'),
  (10, 'TensorFlow Developer Certificate', 'Google', '2023-10-15', '2026-10-15', 'CRED-2025-10009', 'https://verify.example.com/cert/10009'),
  (11, 'Microsoft Certified: Azure Fundamentals', 'Microsoft', '2024-11-15', '2027-11-15', 'CRED-2024-10010', 'https://verify.example.com/cert/10010'),
  (12, 'Microsoft Certified: Azure Developer Associate', 'Microsoft', '2025-12-15', '2028-12-15', 'CRED-2025-10011', 'https://verify.example.com/cert/10011'),
  (13, 'AWS Certified Solutions Architect - Associate', 'Amazon Web Services', '2023-01-15', '2026-01-15', 'CRED-2024-10012', 'https://verify.example.com/cert/10012'),
  (14, 'Certified Kubernetes Administrator (CKA)', 'CNCF', '2024-02-15', '2027-02-15', 'CRED-2025-10013', 'https://verify.example.com/cert/10013'),
  (15, 'Google Data Analytics Professional Certificate', 'Google', '2025-03-15', NULL, 'CRED-2024-10014', 'https://verify.example.com/cert/10014'),
  (16, 'Professional Scrum Master I (PSM I)', 'Scrum.org', '2023-04-15', NULL, 'CRED-2025-10015', 'https://verify.example.com/cert/10015'),
  (17, 'CFA Level I', 'CFA Institute', '2024-05-15', NULL, 'CRED-2024-10016', 'https://verify.example.com/cert/10016'),
  (18, 'Meta Front-End Developer Certificate', 'Meta', '2025-06-15', NULL, 'CRED-2025-10017', 'https://verify.example.com/cert/10017'),
  (19, 'Oracle Certified Professional: Java SE', 'Oracle', '2023-07-15', NULL, 'CRED-2024-10018', 'https://verify.example.com/cert/10018'),
  (20, 'TensorFlow Developer Certificate', 'Google', '2024-08-15', '2027-08-15', 'CRED-2025-10019', 'https://verify.example.com/cert/10019'),
  (21, 'Microsoft Certified: Azure Fundamentals', 'Microsoft', '2025-09-15', '2028-09-15', 'CRED-2024-10020', 'https://verify.example.com/cert/10020'),
  (22, 'Microsoft Certified: Azure Developer Associate', 'Microsoft', '2023-10-15', '2026-10-15', 'CRED-2025-10021', 'https://verify.example.com/cert/10021'),
  (23, 'AWS Certified Solutions Architect - Associate', 'Amazon Web Services', '2024-11-15', '2027-11-15', 'CRED-2024-10022', 'https://verify.example.com/cert/10022'),
  (24, 'Certified Kubernetes Administrator (CKA)', 'CNCF', '2025-12-15', '2028-12-15', 'CRED-2025-10023', 'https://verify.example.com/cert/10023'),
  (25, 'Google Data Analytics Professional Certificate', 'Google', '2023-01-15', NULL, 'CRED-2024-10024', 'https://verify.example.com/cert/10024');

-- Seeker_Languages (60)
INSERT INTO `Seeker_Languages` (`seeker_id`, `language_id`, `proficiency_level`, `is_native`) VALUES
  (1, 1, 'FLUENT', 1),
  (1, 2, 'ADVANCED', 0),
  (2, 1, 'FLUENT', 1),
  (2, 2, 'FLUENT', 0),
  (3, 1, 'FLUENT', 1),
  (3, 2, 'ADVANCED', 0),
  (4, 1, 'FLUENT', 1),
  (4, 2, 'FLUENT', 0),
  (5, 1, 'FLUENT', 1),
  (5, 2, 'ADVANCED', 0),
  (6, 1, 'FLUENT', 1),
  (6, 2, 'FLUENT', 0),
  (7, 1, 'FLUENT', 1),
  (7, 2, 'ADVANCED', 0),
  (8, 1, 'FLUENT', 1),
  (8, 2, 'FLUENT', 0),
  (9, 1, 'FLUENT', 1),
  (9, 2, 'ADVANCED', 0),
  (10, 1, 'FLUENT', 1),
  (10, 2, 'FLUENT', 0),
  (11, 1, 'FLUENT', 1),
  (11, 2, 'ADVANCED', 0),
  (12, 1, 'FLUENT', 1),
  (12, 2, 'FLUENT', 0),
  (13, 1, 'FLUENT', 1),
  (13, 2, 'ADVANCED', 0),
  (14, 1, 'FLUENT', 1),
  (14, 2, 'FLUENT', 0),
  (15, 1, 'FLUENT', 1),
  (15, 2, 'ADVANCED', 0),
  (16, 1, 'FLUENT', 1),
  (16, 2, 'FLUENT', 0),
  (17, 1, 'FLUENT', 1),
  (17, 2, 'ADVANCED', 0),
  (18, 1, 'FLUENT', 1),
  (18, 2, 'FLUENT', 0),
  (19, 1, 'FLUENT', 1),
  (19, 2, 'ADVANCED', 0),
  (20, 1, 'FLUENT', 1),
  (20, 2, 'FLUENT', 0),
  (21, 1, 'FLUENT', 1),
  (21, 2, 'ADVANCED', 0),
  (22, 1, 'FLUENT', 1),
  (22, 2, 'FLUENT', 0),
  (23, 1, 'FLUENT', 1),
  (23, 2, 'ADVANCED', 0),
  (24, 1, 'FLUENT', 1),
  (24, 2, 'FLUENT', 0),
  (25, 1, 'FLUENT', 1),
  (25, 2, 'ADVANCED', 0),
  (26, 2, 'FLUENT', 1),
  (26, 5, 'INTERMEDIATE', 0),
  (27, 2, 'FLUENT', 1),
  (27, 3, 'INTERMEDIATE', 0),
  (28, 2, 'FLUENT', 1),
  (28, 4, 'INTERMEDIATE', 0),
  (29, 2, 'FLUENT', 1),
  (29, 5, 'INTERMEDIATE', 0),
  (30, 2, 'FLUENT', 1),
  (30, 3, 'INTERMEDIATE', 0);

-- Job_Preferences (30)
INSERT INTO `Job_Preferences` (`seeker_id`, `preferred_job_type_id`, `preferred_category_id`, `preferred_min_salary`, `preferred_max_salary`, `currency_id`, `work_mode`, `willing_to_relocate`) VALUES
  (1, 1, 8, 20000, 38000, 1, 'REMOTE', 0),
  (2, 1, 9, 25000, 46000, 1, 'HYBRID', 1),
  (3, 1, 10, 30000, 54000, 1, 'ONSITE', 0),
  (4, 1, 11, 35000, 62000, 1, 'REMOTE', 1),
  (5, 1, 12, 15000, 30000, 1, 'HYBRID', 0),
  (6, 4, 13, NULL, NULL, NULL, 'ONSITE', 1),
  (7, 1, 14, 25000, 46000, 1, 'REMOTE', 0),
  (8, 1, 15, 30000, 54000, 1, 'HYBRID', 1),
  (9, 1, 16, 35000, 62000, 1, 'ONSITE', 0),
  (10, 1, 17, 15000, 30000, 1, 'REMOTE', 1),
  (11, 1, 18, 20000, 38000, 1, 'HYBRID', 0),
  (12, 1, 7, 25000, 46000, 1, 'ONSITE', 1),
  (13, 1, 8, 30000, 54000, 1, 'REMOTE', 0),
  (14, 1, 9, 35000, 62000, 1, 'HYBRID', 1),
  (15, 1, 10, 15000, 30000, 1, 'ONSITE', 0),
  (16, 1, 11, 20000, 38000, 1, 'REMOTE', 1),
  (17, 1, 12, 25000, 46000, 1, 'HYBRID', 0),
  (18, 1, 13, 30000, 54000, 1, 'ONSITE', 1),
  (19, 1, 14, 35000, 62000, 1, 'REMOTE', 0),
  (20, 1, 15, 15000, 30000, 1, 'HYBRID', 1),
  (21, 4, 16, NULL, NULL, NULL, 'ONSITE', 0),
  (22, 1, 17, 4500, 8000, 2, 'REMOTE', 1),
  (23, 5, 18, NULL, NULL, NULL, 'HYBRID', 0),
  (24, 1, 7, 2500, 5000, 2, 'ONSITE', 1),
  (25, 1, 8, 3500, 6500, 2, 'REMOTE', 0),
  (26, 1, 9, 4500, 8000, 2, 'HYBRID', 1),
  (27, 1, 10, 5500, 9500, 2, 'ONSITE', 0),
  (28, 4, 11, NULL, NULL, NULL, 'REMOTE', 1),
  (29, 1, 12, 3500, 6500, 2, 'HYBRID', 0),
  (30, 1, 13, 4500, 8000, 2, 'ONSITE', 1);

-- User_Subscriptions (20: 12 JOB_SEEKER + 8 EMPLOYER)
INSERT INTO `User_Subscriptions` (`user_id`, `plan_id`, `target_audience`, `status`, `start_date`, `end_date`, `auto_renew`, `cancelled_at`) VALUES
  (31, 2, 'JOB_SEEKER', 'ACTIVE', '2026-11-01', '2027-11-01', 1, NULL),
  (32, 3, 'JOB_SEEKER', 'ACTIVE', '2026-10-01', '2027-01-01', 1, NULL),
  (33, 4, 'JOB_SEEKER', 'ACTIVE', '2026-06-01', '2027-06-01', 1, NULL),
  (34, 2, 'JOB_SEEKER', 'ACTIVE', '2026-11-15', '2027-05-15', 0, NULL),
  (35, 1, 'JOB_SEEKER', 'ACTIVE', '2026-01-01', '2027-01-01', 0, NULL),
  (36, 2, 'JOB_SEEKER', 'CANCELLED', '2026-05-01', '2026-08-01', 0, DATE_SUB(NOW(), INTERVAL 40 DAY)),
  (37, 3, 'JOB_SEEKER', 'EXPIRED', '2025-09-01', '2025-12-01', 0, NULL),
  (38, 2, 'JOB_SEEKER', 'PAST_DUE', '2026-09-01', '2026-12-31', 1, NULL),
  (39, 4, 'JOB_SEEKER', 'ACTIVE', '2026-08-01', '2027-08-01', 1, NULL),
  (40, 2, 'JOB_SEEKER', 'PENDING', '2026-12-01', '2027-01-01', 0, NULL),
  (41, 3, 'JOB_SEEKER', 'ACTIVE', '2026-11-01', '2027-02-01', 1, NULL),
  (42, 2, 'JOB_SEEKER', 'ACTIVE', '2026-11-10', '2027-05-10', 1, NULL),
  (6, 6, 'EMPLOYER', 'ACTIVE', '2026-01-01', '2027-01-01', 1, NULL),
  (7, 7, 'EMPLOYER', 'ACTIVE', '2026-03-01', '2027-03-01', 1, NULL),
  (8, 8, 'EMPLOYER', 'ACTIVE', '2026-01-01', '2027-12-31', 1, NULL),
  (9, 6, 'EMPLOYER', 'ACTIVE', '2026-06-01', '2027-06-01', 1, NULL),
  (10, 8, 'EMPLOYER', 'ACTIVE', '2026-04-01', '2027-04-01', 1, NULL),
  (11, 5, 'EMPLOYER', 'ACTIVE', '2026-09-01', '2027-09-01', 0, NULL),
  (25, 7, 'EMPLOYER', 'ACTIVE', '2026-05-01', '2027-05-01', 1, NULL),
  (26, 6, 'EMPLOYER', 'CANCELLED', '2025-10-01', '2026-01-01', 0, DATE_SUB(NOW(), INTERVAL 60 DAY));

-- Payments (25)
INSERT INTO `Payments` (`user_id`, `amount`, `currency_id`, `payment_method`, `payment_status`, `provider_name`, `provider_reference`, `paid_at`) VALUES
  (31, 250.0, 1, 'BANK_TRANSFER', 'SUCCEEDED', 'Stripe', 'TXN-2026-10001', DATE_SUB(NOW(), INTERVAL 16 DAY)),
  (32, 650.0, 1, 'WALLET', 'SUCCEEDED', 'Fawry', 'TXN-2026-10002', DATE_SUB(NOW(), INTERVAL 17 DAY)),
  (33, 99.0, 2, 'CARD', 'SUCCEEDED', 'Checkout.com', 'TXN-2026-10003', DATE_SUB(NOW(), INTERVAL 18 DAY)),
  (34, 250.0, 1, 'CARD', 'SUCCEEDED', 'Paymob', 'TXN-2026-10004', DATE_SUB(NOW(), INTERVAL 19 DAY)),
  (36, 250.0, 1, 'BANK_TRANSFER', 'REFUNDED', 'Stripe', 'TXN-2026-10005', DATE_SUB(NOW(), INTERVAL 20 DAY)),
  (37, 650.0, 1, 'WALLET', 'SUCCEEDED', 'Fawry', 'TXN-2026-10006', DATE_SUB(NOW(), INTERVAL 21 DAY)),
  (38, 250.0, 1, 'CARD', 'REFUNDED', 'Checkout.com', 'TXN-2026-10007', DATE_SUB(NOW(), INTERVAL 22 DAY)),
  (39, 99.0, 2, 'CARD', 'SUCCEEDED', 'Paymob', 'TXN-2026-10008', DATE_SUB(NOW(), INTERVAL 23 DAY)),
  (40, 250.0, 1, 'BANK_TRANSFER', 'PENDING', 'Stripe', 'TXN-2026-10009', NULL),
  (41, 650.0, 1, 'WALLET', 'SUCCEEDED', 'Fawry', 'TXN-2026-10010', DATE_SUB(NOW(), INTERVAL 25 DAY)),
  (42, 250.0, 1, 'CARD', 'SUCCEEDED', 'Checkout.com', 'TXN-2026-10011', DATE_SUB(NOW(), INTERVAL 26 DAY)),
  (6, 6000.0, 1, 'CARD', 'SUCCEEDED', 'Paymob', 'TXN-2026-10012', DATE_SUB(NOW(), INTERVAL 27 DAY)),
  (7, 450.0, 2, 'BANK_TRANSFER', 'SUCCEEDED', 'Stripe', 'TXN-2026-10013', DATE_SUB(NOW(), INTERVAL 28 DAY)),
  (8, 1800.0, 2, 'WALLET', 'SUCCEEDED', 'Fawry', 'TXN-2026-10014', DATE_SUB(NOW(), INTERVAL 29 DAY)),
  (9, 6000.0, 1, 'CARD', 'SUCCEEDED', 'Checkout.com', 'TXN-2026-10015', DATE_SUB(NOW(), INTERVAL 30 DAY)),
  (10, 1800.0, 2, 'CARD', 'SUCCEEDED', 'Paymob', 'TXN-2026-10016', DATE_SUB(NOW(), INTERVAL 31 DAY)),
  (11, 2500.0, 1, 'BANK_TRANSFER', 'SUCCEEDED', 'Stripe', 'TXN-2026-10017', DATE_SUB(NOW(), INTERVAL 32 DAY)),
  (25, 450.0, 2, 'WALLET', 'SUCCEEDED', 'Fawry', 'TXN-2026-10018', DATE_SUB(NOW(), INTERVAL 33 DAY)),
  (31, 250.0, 1, 'BANK_TRANSFER', 'FAILED', 'Stripe', 'TXN-2026-20019', NULL),
  (32, 250.0, 1, 'WALLET', 'SUCCEEDED', 'Fawry', 'TXN-2026-20020', DATE_SUB(NOW(), INTERVAL 7 DAY)),
  (36, 250.0, 1, 'CARD', 'REFUNDED', 'Checkout.com', 'TXN-2026-20021', DATE_SUB(NOW(), INTERVAL 8 DAY)),
  (38, 250.0, 1, 'CARD', 'FAILED', 'Paymob', 'TXN-2026-20022', NULL),
  (6, 6000.0, 1, 'BANK_TRANSFER', 'SUCCEEDED', 'Stripe', 'TXN-2026-20023', DATE_SUB(NOW(), INTERVAL 10 DAY)),
  (7, 6000.0, 1, 'WALLET', 'PENDING', 'Fawry', 'TXN-2026-20024', NULL),
  (10, 6000.0, 1, 'CARD', 'SUCCEEDED', 'Checkout.com', 'TXN-2026-20025', DATE_SUB(NOW(), INTERVAL 12 DAY));

-- Subscription_Payments (18)
INSERT INTO `Subscription_Payments` (`subscription_id`, `payment_id`, `billing_period_start`, `billing_period_end`) VALUES
  (1, 1, '2026-11-01', '2027-11-01'),
  (2, 2, '2026-10-01', '2027-01-01'),
  (3, 3, '2026-06-01', '2027-06-01'),
  (4, 4, '2026-11-15', '2027-05-15'),
  (6, 5, '2026-05-01', '2026-08-01'),
  (7, 6, '2025-09-01', '2025-12-01'),
  (8, 7, '2026-09-01', '2026-12-31'),
  (9, 8, '2026-08-01', '2027-08-01'),
  (10, 9, '2026-12-01', '2027-01-01'),
  (11, 10, '2026-11-01', '2027-02-01'),
  (12, 11, '2026-11-10', '2027-05-10'),
  (13, 12, '2026-01-01', '2027-01-01'),
  (14, 13, '2026-03-01', '2027-03-01'),
  (15, 14, '2026-01-01', '2027-12-31'),
  (16, 15, '2026-06-01', '2027-06-01'),
  (17, 16, '2026-04-01', '2027-04-01'),
  (18, 17, '2026-09-01', '2027-09-01'),
  (19, 18, '2026-05-01', '2027-05-01');

-- Job_Postings (35: 29 PUBLISHED incl. 5 Internships & 4 Volunteering, 2 DRAFT, 2 CLOSED, 2 ARCHIVED)
INSERT INTO `Job_Postings` (`company_id`, `posted_by_user_id`, `category_id`, `job_type_id`, `experience_level_id`, `job_title`, `job_description`, `minimum_salary`, `maximum_salary`, `currency_id`, `work_mode`, `minimum_experience_years`, `maximum_experience_years`, `number_of_openings`, `publication_status`, `posted_at`, `application_deadline`) VALUES
  (1, 6, 7, 1, 4, 'Senior Python Backend Engineer', 'Join our team as a Senior Python Backend Engineer. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 35000, 55000, 1, 'HYBRID', 5, 9, 2, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 11 DAY), DATE_ADD(NOW(), INTERVAL 31 DAY)),
  (1, 6, 8, 1, 3, 'React & TypeScript Frontend Engineer', 'Join our team as a React & TypeScript Frontend Engineer. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 25000, 40000, 1, 'REMOTE', 2, 5, 2, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 12 DAY), DATE_ADD(NOW(), INTERVAL 32 DAY)),
  (2, 7, 7, 1, 4, 'Java Spring Boot Microservices Lead', 'Join our team as a Java Spring Boot Microservices Lead. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 45000, 70000, 1, 'HYBRID', 5, 10, 1, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 13 DAY), DATE_ADD(NOW(), INTERVAL 33 DAY)),
  (2, 7, 13, 1, 3, 'FinTech Financial Analyst', 'Join our team as a FinTech Financial Analyst. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 22000, 35000, 1, 'ONSITE', 3, 6, 1, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 14 DAY), DATE_ADD(NOW(), INTERVAL 34 DAY)),
  (3, 8, 9, 1, 4, 'Cloud DevOps & Kubernetes Architect', 'Join our team as a Cloud DevOps & Kubernetes Architect. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 18000, 26000, 5, 'HYBRID', 5, 10, 2, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 15 DAY), DATE_ADD(NOW(), INTERVAL 35 DAY)),
  (3, 8, 12, 1, 4, 'Applied Machine Learning Engineer', 'Join our team as a Applied Machine Learning Engineer. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 20000, 30000, 5, 'REMOTE', 4, 8, 1, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 16 DAY), DATE_ADD(NOW(), INTERVAL 36 DAY)),
  (4, 9, 11, 1, 3, 'Healthcare Data Engineer', 'Join our team as a Healthcare Data Engineer. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 16000, 24000, 6, 'HYBRID', 3, 6, 2, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 17 DAY), DATE_ADD(NOW(), INTERVAL 37 DAY)),
  (4, 9, 17, 1, 3, 'Senior Product & UX Designer', 'Join our team as a Senior Product & UX Designer. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 15000, 22000, 6, 'HYBRID', 4, 7, 1, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 18 DAY), DATE_ADD(NOW(), INTERVAL 38 DAY)),
  (5, 10, 10, 1, 3, 'Flutter Mobile Application Developer', 'Join our team as a Flutter Mobile Application Developer. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 28000, 42000, 1, 'HYBRID', 2, 5, 3, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 19 DAY), DATE_ADD(NOW(), INTERVAL 39 DAY)),
  (5, 10, 15, 1, 3, 'Performance & Growth Marketing Lead', 'Join our team as a Performance & Growth Marketing Lead. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 24000, 36000, 1, 'HYBRID', 3, 6, 1, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 20 DAY), DATE_ADD(NOW(), INTERVAL 40 DAY)),
  (6, 11, 9, 1, 3, 'Linux & Network Infrastructure Eng', 'Join our team as a Linux & Network Infrastructure Eng. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 26000, 38000, 1, 'ONSITE', 3, 7, 2, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 21 DAY), DATE_ADD(NOW(), INTERVAL 41 DAY)),
  (6, 11, 8, 1, 3, 'Angular Enterprise Web Developer', 'Join our team as a Angular Enterprise Web Developer. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 25000, 39000, 1, 'HYBRID', 3, 6, 2, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 22 DAY), DATE_ADD(NOW(), INTERVAL 42 DAY)),
  (7, 12, 11, 1, 3, 'Renewable Energy Data Analyst', 'Join our team as a Renewable Energy Data Analyst. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 20000, 32000, 1, 'HYBRID', 2, 5, 1, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 23 DAY), DATE_ADD(NOW(), INTERVAL 43 DAY)),
  (8, 13, 14, 1, 4, 'Supply Chain & Procurement Manager', 'Join our team as a Supply Chain & Procurement Manager. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 17000, 25000, 5, 'ONSITE', 5, 10, 1, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 24 DAY), DATE_ADD(NOW(), INTERVAL 44 DAY)),
  (9, 14, 17, 2, 3, 'Part-Time UI/UX Curriculum Designer', 'Join our team as a Part-Time UI/UX Curriculum Designer. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 12000, 18000, 1, 'REMOTE', 2, 5, 1, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 10 DAY), DATE_ADD(NOW(), INTERVAL 45 DAY)),
  (10, 15, 14, 1, 3, 'Maritime Logistics Operations Spec.', 'Join our team as a Maritime Logistics Operations Spec.. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 18000, 28000, 1, 'ONSITE', 3, 6, 2, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 11 DAY), DATE_ADD(NOW(), INTERVAL 46 DAY)),
  (11, 16, 15, 3, 3, 'Contract Digital Campaign Strategist', 'Join our team as a Contract Digital Campaign Strategist. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 20000, 30000, 1, 'REMOTE', 3, 6, 1, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 12 DAY), DATE_ADD(NOW(), INTERVAL 47 DAY)),
  (12, 17, 7, 1, 3, 'Embedded & C# Industrial Engineer', 'Join our team as a Embedded & C# Industrial Engineer. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 1800, 2800, 2, 'ONSITE', 3, 6, 1, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 13 DAY), DATE_ADD(NOW(), INTERVAL 48 DAY)),
  (14, 19, 16, 1, 4, 'Enterprise FinTech Account Executive', 'Join our team as a Enterprise FinTech Account Executive. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 65000, 85000, 4, 'HYBRID', 5, 9, 1, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 14 DAY), DATE_ADD(NOW(), INTERVAL 49 DAY)),
  (15, 20, 12, 1, 4, 'Senior NLP & Search Engineer', 'Join our team as a Senior NLP & Search Engineer. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 70000, 92000, 3, 'REMOTE', 4, 8, 2, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 15 DAY), DATE_ADD(NOW(), INTERVAL 50 DAY)),
  (1, 6, 7, 4, 1, 'Backend Software Engineering Intern', 'Join our team as a Backend Software Engineering Intern. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', NULL, NULL, NULL, 'HYBRID', 0, 1, 4, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 16 DAY), DATE_ADD(NOW(), INTERVAL 51 DAY)),
  (2, 7, 11, 4, 1, 'FinTech Data Analytics Intern', 'Join our team as a FinTech Data Analytics Intern. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', NULL, NULL, NULL, 'HYBRID', 0, 1, 2, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 17 DAY), DATE_ADD(NOW(), INTERVAL 52 DAY)),
  (5, 10, 8, 4, 1, 'Frontend Web Development Intern', 'Join our team as a Frontend Web Development Intern. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', NULL, NULL, NULL, 'REMOTE', 0, 1, 3, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 18 DAY), DATE_ADD(NOW(), INTERVAL 53 DAY)),
  (9, 14, 17, 4, 1, 'Product Design Summer Intern', 'Join our team as a Product Design Summer Intern. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', NULL, NULL, NULL, 'REMOTE', 0, 1, 2, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 19 DAY), DATE_ADD(NOW(), INTERVAL 54 DAY)),
  (11, 16, 15, 4, 1, 'Digital Marketing Intern', 'Join our team as a Digital Marketing Intern. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', NULL, NULL, NULL, 'HYBRID', 0, 1, 2, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 20 DAY), DATE_ADD(NOW(), INTERVAL 55 DAY)),
  (13, 18, 18, 5, 1, 'Coastal Conservation Field Volunteer', 'Join our team as a Coastal Conservation Field Volunteer. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', NULL, NULL, NULL, 'ONSITE', 0, 2, 10, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 21 DAY), DATE_ADD(NOW(), INTERVAL 56 DAY)),
  (13, 18, 18, 5, 2, 'Youth Digital Literacy Mentor', 'Join our team as a Youth Digital Literacy Mentor. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', NULL, NULL, NULL, 'HYBRID', 0, 3, 6, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 22 DAY), DATE_ADD(NOW(), INTERVAL 57 DAY)),
  (9, 14, 18, 5, 2, 'Open-Source STEM Tutor (Volunteer)', 'Join our team as a Open-Source STEM Tutor (Volunteer). You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', NULL, NULL, NULL, 'REMOTE', 0, 3, 8, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 23 DAY), DATE_ADD(NOW(), INTERVAL 58 DAY)),
  (4, 9, 18, 5, 2, 'Community Health Awareness Volunteer', 'Join our team as a Community Health Awareness Volunteer. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', NULL, NULL, NULL, 'ONSITE', 0, 2, 5, 'PUBLISHED', DATE_SUB(NOW(), INTERVAL 24 DAY), DATE_ADD(NOW(), INTERVAL 59 DAY)),
  (1, 6, 9, 1, 4, 'Staff Site Reliability Engineer', 'Join our team as a Staff Site Reliability Engineer. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 50000, 75000, 1, 'REMOTE', 7, 12, 1, 'DRAFT', NULL, NULL),
  (3, 8, 16, 1, 5, 'VP of Enterprise Sales - MENA', 'Join our team as a VP of Enterprise Sales - MENA. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 35000, 50000, 5, 'ONSITE', 10, 15, 1, 'DRAFT', NULL, NULL),
  (2, 7, 10, 1, 3, 'iOS Swift Mobile Engineer', 'Join our team as a iOS Swift Mobile Engineer. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 30000, 45000, 1, 'HYBRID', 3, 6, 1, 'CLOSED', DATE_SUB(NOW(), INTERVAL 122 DAY), DATE_SUB(NOW(), INTERVAL 62 DAY)),
  (5, 10, 7, 1, 4, 'Go Distributed Systems Engineer', 'Join our team as a Go Distributed Systems Engineer. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 42000, 62000, 1, 'HYBRID', 5, 8, 1, 'CLOSED', DATE_SUB(NOW(), INTERVAL 123 DAY), DATE_SUB(NOW(), INTERVAL 63 DAY)),
  (6, 11, 13, 1, 3, 'Treasury & Risk Analyst (2025)', 'Join our team as a Treasury & Risk Analyst (2025). You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 20000, 30000, 1, 'ONSITE', 2, 5, 1, 'ARCHIVED', DATE_SUB(NOW(), INTERVAL 124 DAY), DATE_SUB(NOW(), INTERVAL 64 DAY)),
  (10, 15, 14, 3, 3, 'Seasonal Port Operations Planner', 'Join our team as a Seasonal Port Operations Planner. You will collaborate with cross-functional partners to deliver measurable impact, uphold engineering and operational excellence, and grow within a supportive environment.', 15000, 22000, 1, 'ONSITE', 2, 4, 2, 'ARCHIVED', DATE_SUB(NOW(), INTERVAL 125 DAY), DATE_SUB(NOW(), INTERVAL 65 DAY));

-- Internship_Details (5)
INSERT INTO `Internship_Details` (`job_id`, `duration_weeks`, `is_paid`, `monthly_stipend`, `stipend_currency_id`, `academic_credit_available`, `requires_university_enrollment`, `may_convert_to_full_time`) VALUES
  (21, 12, 1, 4500.0, 1, 1, 1, 1),
  (22, 16, 1, 5000.0, 1, 1, 0, 1),
  (23, 12, 1, 4000.0, 1, 0, 1, 1),
  (24, 8, 0, NULL, NULL, 1, 1, 0),
  (25, 10, 1, 3500.0, 1, 0, 0, 1);

-- Volunteer_Details (4)
INSERT INTO `Volunteer_Details` (`job_id`, `cause_area`, `hours_per_week`, `duration_weeks`, `expenses_covered`, `provides_certificate`) VALUES
  (26, 'Environmental & Coastal Conservation', 10, 8, 1, 1),
  (27, 'Youth Education & Digital Literacy', 6, 12, 0, 1),
  (28, 'Open-Source STEM Education', 5, 16, 0, 1),
  (29, 'Public Health & Community Outreach', 8, 6, 1, 1);

-- Job_Skills (80)
INSERT INTO `Job_Skills` (`job_id`, `skill_id`, `is_required`, `minimum_proficiency`, `importance_weight`) VALUES
  (1, 4, 1, 'INTERMEDIATE', 5),
  (1, 11, 1, 'ADVANCED', 4),
  (1, 18, 0, 'EXPERT', 3),
  (2, 7, 1, 'ADVANCED', 5),
  (2, 14, 1, 'EXPERT', 4),
  (2, 21, 0, 'BEGINNER', 3),
  (3, 10, 1, 'EXPERT', 5),
  (3, 17, 1, 'BEGINNER', 4),
  (3, 24, 0, 'INTERMEDIATE', 3),
  (4, 13, 1, 'BEGINNER', 5),
  (4, 20, 1, 'INTERMEDIATE', 4),
  (4, 27, 0, 'ADVANCED', 3),
  (5, 16, 1, 'INTERMEDIATE', 5),
  (5, 23, 1, 'ADVANCED', 4),
  (5, 30, 0, 'EXPERT', 3),
  (6, 19, 1, 'ADVANCED', 5),
  (6, 26, 1, 'EXPERT', 4),
  (6, 33, 0, 'BEGINNER', 3),
  (7, 22, 1, 'EXPERT', 5),
  (7, 29, 1, 'BEGINNER', 4),
  (7, 1, 0, 'INTERMEDIATE', 3),
  (8, 25, 1, 'BEGINNER', 5),
  (8, 32, 1, 'INTERMEDIATE', 4),
  (8, 4, 0, 'ADVANCED', 3),
  (9, 28, 1, 'INTERMEDIATE', 5),
  (9, 35, 1, 'ADVANCED', 4),
  (9, 7, 0, 'EXPERT', 3),
  (10, 31, 1, 'ADVANCED', 5),
  (10, 3, 1, 'EXPERT', 4),
  (10, 10, 0, 'BEGINNER', 3),
  (11, 34, 1, 'EXPERT', 5),
  (11, 6, 1, 'BEGINNER', 4),
  (12, 2, 1, 'BEGINNER', 5),
  (12, 9, 1, 'INTERMEDIATE', 4),
  (13, 5, 1, 'INTERMEDIATE', 5),
  (13, 12, 1, 'ADVANCED', 4),
  (14, 8, 1, 'ADVANCED', 5),
  (14, 15, 1, 'EXPERT', 4),
  (15, 11, 1, 'EXPERT', 5),
  (15, 18, 1, 'BEGINNER', 4),
  (16, 14, 1, 'BEGINNER', 5),
  (16, 21, 1, 'INTERMEDIATE', 4),
  (17, 17, 1, 'INTERMEDIATE', 5),
  (17, 24, 1, 'ADVANCED', 4),
  (18, 20, 1, 'ADVANCED', 5),
  (18, 27, 1, 'EXPERT', 4),
  (19, 23, 1, 'EXPERT', 5),
  (19, 30, 1, 'BEGINNER', 4),
  (20, 26, 1, 'BEGINNER', 5),
  (20, 33, 1, 'INTERMEDIATE', 4),
  (21, 29, 1, 'INTERMEDIATE', 5),
  (21, 1, 1, 'ADVANCED', 4),
  (22, 32, 1, 'ADVANCED', 5),
  (22, 4, 1, 'EXPERT', 4),
  (23, 35, 1, 'EXPERT', 5),
  (23, 7, 1, 'BEGINNER', 4),
  (24, 3, 1, 'BEGINNER', 5),
  (24, 10, 1, 'INTERMEDIATE', 4),
  (25, 6, 1, 'INTERMEDIATE', 5),
  (25, 13, 1, 'ADVANCED', 4),
  (26, 9, 1, 'ADVANCED', 5),
  (26, 16, 1, 'EXPERT', 4),
  (27, 12, 1, 'EXPERT', 5),
  (27, 19, 1, 'BEGINNER', 4),
  (28, 15, 1, 'BEGINNER', 5),
  (28, 22, 1, 'INTERMEDIATE', 4),
  (29, 18, 1, 'INTERMEDIATE', 5),
  (29, 25, 1, 'ADVANCED', 4),
  (30, 21, 1, 'ADVANCED', 5),
  (30, 28, 1, 'EXPERT', 4),
  (31, 24, 1, 'EXPERT', 5),
  (31, 31, 1, 'BEGINNER', 4),
  (32, 27, 1, 'BEGINNER', 5),
  (32, 34, 1, 'INTERMEDIATE', 4),
  (33, 30, 1, 'INTERMEDIATE', 5),
  (33, 2, 1, 'ADVANCED', 4),
  (34, 33, 1, 'ADVANCED', 5),
  (34, 5, 1, 'EXPERT', 4),
  (35, 1, 1, 'EXPERT', 5),
  (35, 8, 1, 'BEGINNER', 4);

-- Job_Requirements (50)
INSERT INTO `Job_Requirements` (`job_id`, `requirement_text`, `requirement_type`, `is_mandatory`) VALUES
  (1, 'Proven production track record delivering scalable software or business initiatives', 'EXPERIENCE', 1),
  (1, 'Relevant cloud, data, or domain certification is a strong plus', 'CERTIFICATION', 0),
  (2, 'Relevant cloud, data, or domain certification is a strong plus', 'CERTIFICATION', 0),
  (2, 'Valid work authorization in the hiring country or eligibility for sponsorship', 'LEGAL', 1),
  (3, 'Valid work authorization in the hiring country or eligibility for sponsorship', 'LEGAL', 1),
  (3, 'Strong written and verbal communication skills in English and/or Arabic', 'OTHER', 1),
  (4, 'Strong written and verbal communication skills in English and/or Arabic', 'OTHER', 1),
  (4, 'Bachelor''s degree in Computer Science, Engineering, or a related field', 'EDUCATION', 1),
  (5, 'Bachelor''s degree in Computer Science, Engineering, or a related field', 'EDUCATION', 1),
  (5, 'Proven production track record delivering scalable software or business initiatives', 'EXPERIENCE', 1),
  (6, 'Proven production track record delivering scalable software or business initiatives', 'EXPERIENCE', 1),
  (6, 'Relevant cloud, data, or domain certification is a strong plus', 'CERTIFICATION', 0),
  (7, 'Relevant cloud, data, or domain certification is a strong plus', 'CERTIFICATION', 0),
  (7, 'Valid work authorization in the hiring country or eligibility for sponsorship', 'LEGAL', 1),
  (8, 'Valid work authorization in the hiring country or eligibility for sponsorship', 'LEGAL', 1),
  (8, 'Strong written and verbal communication skills in English and/or Arabic', 'OTHER', 1),
  (9, 'Strong written and verbal communication skills in English and/or Arabic', 'OTHER', 1),
  (9, 'Bachelor''s degree in Computer Science, Engineering, or a related field', 'EDUCATION', 1),
  (10, 'Bachelor''s degree in Computer Science, Engineering, or a related field', 'EDUCATION', 1),
  (10, 'Proven production track record delivering scalable software or business initiatives', 'EXPERIENCE', 1),
  (11, 'Proven production track record delivering scalable software or business initiatives', 'EXPERIENCE', 1),
  (11, 'Relevant cloud, data, or domain certification is a strong plus', 'CERTIFICATION', 0),
  (12, 'Relevant cloud, data, or domain certification is a strong plus', 'CERTIFICATION', 0),
  (12, 'Valid work authorization in the hiring country or eligibility for sponsorship', 'LEGAL', 1),
  (13, 'Valid work authorization in the hiring country or eligibility for sponsorship', 'LEGAL', 1),
  (13, 'Strong written and verbal communication skills in English and/or Arabic', 'OTHER', 1),
  (14, 'Strong written and verbal communication skills in English and/or Arabic', 'OTHER', 1),
  (14, 'Bachelor''s degree in Computer Science, Engineering, or a related field', 'EDUCATION', 1),
  (15, 'Bachelor''s degree in Computer Science, Engineering, or a related field', 'EDUCATION', 1),
  (15, 'Proven production track record delivering scalable software or business initiatives', 'EXPERIENCE', 1),
  (16, 'Proven production track record delivering scalable software or business initiatives', 'EXPERIENCE', 1),
  (17, 'Relevant cloud, data, or domain certification is a strong plus', 'CERTIFICATION', 0),
  (18, 'Valid work authorization in the hiring country or eligibility for sponsorship', 'LEGAL', 1),
  (19, 'Strong written and verbal communication skills in English and/or Arabic', 'OTHER', 1),
  (20, 'Bachelor''s degree in Computer Science, Engineering, or a related field', 'EDUCATION', 1),
  (21, 'Proven production track record delivering scalable software or business initiatives', 'EXPERIENCE', 1),
  (22, 'Relevant cloud, data, or domain certification is a strong plus', 'CERTIFICATION', 0),
  (23, 'Valid work authorization in the hiring country or eligibility for sponsorship', 'LEGAL', 1),
  (24, 'Strong written and verbal communication skills in English and/or Arabic', 'OTHER', 1),
  (25, 'Bachelor''s degree in Computer Science, Engineering, or a related field', 'EDUCATION', 1),
  (26, 'Proven production track record delivering scalable software or business initiatives', 'EXPERIENCE', 1),
  (27, 'Relevant cloud, data, or domain certification is a strong plus', 'CERTIFICATION', 0),
  (28, 'Valid work authorization in the hiring country or eligibility for sponsorship', 'LEGAL', 1),
  (29, 'Strong written and verbal communication skills in English and/or Arabic', 'OTHER', 1),
  (30, 'Bachelor''s degree in Computer Science, Engineering, or a related field', 'EDUCATION', 1),
  (31, 'Proven production track record delivering scalable software or business initiatives', 'EXPERIENCE', 1),
  (32, 'Relevant cloud, data, or domain certification is a strong plus', 'CERTIFICATION', 0),
  (33, 'Valid work authorization in the hiring country or eligibility for sponsorship', 'LEGAL', 1),
  (34, 'Strong written and verbal communication skills in English and/or Arabic', 'OTHER', 1),
  (35, 'Bachelor''s degree in Computer Science, Engineering, or a related field', 'EDUCATION', 1);

-- Job_Locations (38)
INSERT INTO `Job_Locations` (`job_id`, `city_id`, `company_location_id`, `location_type`, `address_text`) VALUES
  (1, 3, 1, 'HYBRID', '14 Corniche Road, Stanley'),
  (1, 1, 16, 'HYBRID', '88 Nasr City Tech Hub'),
  (2, 3, 1, 'REMOTE', '14 Corniche Road, Stanley'),
  (3, 1, 2, 'HYBRID', '22 Tahrir Square, Downtown'),
  (3, 5, 17, 'HYBRID', 'DIFC Gate Village 5'),
  (4, 1, 2, 'ONSITE', '22 Tahrir Square, Downtown'),
  (5, 4, 3, 'HYBRID', 'King Fahd Road, Olaya Tower 4'),
  (5, 10, 18, 'HYBRID', 'Tahlia Street Business Center'),
  (6, 4, 3, 'REMOTE', 'King Fahd Road, Olaya Tower 4'),
  (7, 5, 4, 'HYBRID', 'Dubai Healthcare City, Building 18'),
  (8, 5, 4, 'HYBRID', 'Dubai Healthcare City, Building 18'),
  (9, 9, 5, 'HYBRID', '5th Settlement, Business Park B3'),
  (10, 9, 5, 'HYBRID', '5th Settlement, Business Park B3'),
  (11, 2, 6, 'ONSITE', 'Smart Village, Building B104'),
  (12, 2, 6, 'HYBRID', 'Smart Village, Building B104'),
  (13, 1, 7, 'HYBRID', '19 Maadi Degla Street'),
  (14, 4, 8, 'ONSITE', 'Al Malqa District, Tower 9'),
  (15, 3, 9, 'REMOTE', '45 Fouad Street, Attarine'),
  (16, 3, 10, 'ONSITE', '8 El-Horreya Avenue, Smouha'),
  (17, 1, 11, 'REMOTE', '11 Zamalek 26th of July Corridor'),
  (18, 15, 12, 'ONSITE', 'King Hussein Business Park, Bldg 6'),
  (19, 6, 14, 'HYBRID', '30 Canary Wharf, Level 12'),
  (20, 18, 15, 'REMOTE', 'Friedrichstrasse 114A'),
  (21, 3, 1, 'HYBRID', '14 Corniche Road, Stanley'),
  (22, 1, 2, 'HYBRID', '22 Tahrir Square, Downtown'),
  (23, 9, 5, 'REMOTE', '5th Settlement, Business Park B3'),
  (24, 3, 9, 'REMOTE', '45 Fouad Street, Attarine'),
  (25, 1, 11, 'HYBRID', '11 Zamalek 26th of July Corridor'),
  (26, 3, 13, 'ONSITE', '12 Kafr Abdo Garden Street'),
  (27, 3, 13, 'HYBRID', '12 Kafr Abdo Garden Street'),
  (28, 3, 9, 'REMOTE', '45 Fouad Street, Attarine'),
  (29, 5, 4, 'ONSITE', 'Dubai Healthcare City, Building 18'),
  (30, 3, 1, 'REMOTE', '14 Corniche Road, Stanley'),
  (31, 4, 3, 'ONSITE', 'King Fahd Road, Olaya Tower 4'),
  (32, 1, 2, 'HYBRID', '22 Tahrir Square, Downtown'),
  (33, 9, 5, 'HYBRID', '5th Settlement, Business Park B3'),
  (34, 2, 6, 'ONSITE', 'Smart Village, Building B104'),
  (35, 3, 10, 'ONSITE', '8 El-Horreya Avenue, Smouha');

-- Job_Benefits (50)
INSERT INTO `Job_Benefits` (`job_id`, `benefit_id`, `benefit_details`) VALUES
  (1, 2, 'Standard company package effective from day one'),
  (1, 5, 'Reviewed annually based on role level'),
  (2, 3, 'Standard company package effective from day one'),
  (2, 6, 'Reviewed annually based on role level'),
  (3, 4, 'Standard company package effective from day one'),
  (3, 7, 'Reviewed annually based on role level'),
  (4, 5, 'Standard company package effective from day one'),
  (4, 8, 'Reviewed annually based on role level'),
  (5, 6, 'Standard company package effective from day one'),
  (5, 9, 'Reviewed annually based on role level'),
  (6, 7, 'Standard company package effective from day one'),
  (6, 10, 'Reviewed annually based on role level'),
  (7, 8, 'Standard company package effective from day one'),
  (7, 11, 'Reviewed annually based on role level'),
  (8, 9, 'Standard company package effective from day one'),
  (8, 12, 'Reviewed annually based on role level'),
  (9, 10, 'Standard company package effective from day one'),
  (9, 1, 'Reviewed annually based on role level'),
  (10, 11, 'Standard company package effective from day one'),
  (10, 2, 'Reviewed annually based on role level'),
  (11, 12, 'Standard company package effective from day one'),
  (11, 3, 'Reviewed annually based on role level'),
  (12, 1, 'Standard company package effective from day one'),
  (12, 4, 'Reviewed annually based on role level'),
  (13, 2, 'Standard company package effective from day one'),
  (13, 5, 'Reviewed annually based on role level'),
  (14, 3, 'Standard company package effective from day one'),
  (14, 6, 'Reviewed annually based on role level'),
  (15, 4, 'Standard company package effective from day one'),
  (15, 7, 'Reviewed annually based on role level'),
  (16, 5, 'Standard company package effective from day one'),
  (16, 8, 'Reviewed annually based on role level'),
  (17, 6, 'Standard company package effective from day one'),
  (17, 9, 'Reviewed annually based on role level'),
  (18, 7, 'Standard company package effective from day one'),
  (18, 10, 'Reviewed annually based on role level'),
  (19, 8, 'Standard company package effective from day one'),
  (19, 11, 'Reviewed annually based on role level'),
  (20, 9, 'Standard company package effective from day one'),
  (20, 12, 'Reviewed annually based on role level'),
  (21, 10, 'Standard company package effective from day one'),
  (21, 1, 'Reviewed annually based on role level'),
  (22, 11, 'Standard company package effective from day one'),
  (22, 2, 'Reviewed annually based on role level'),
  (23, 12, 'Standard company package effective from day one'),
  (23, 3, 'Reviewed annually based on role level'),
  (24, 1, 'Standard company package effective from day one'),
  (24, 4, 'Reviewed annually based on role level'),
  (25, 2, 'Standard company package effective from day one'),
  (25, 5, 'Reviewed annually based on role level');

-- Job_Questions (36)
INSERT INTO `Job_Questions` (`job_id`, `question_text`, `question_type`, `is_required`, `display_order`) VALUES
  (1, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (1, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (2, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (2, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (3, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (3, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (4, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (4, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (5, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (5, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (6, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (6, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (7, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (7, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (8, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (8, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (9, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (9, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (10, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (10, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (11, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (11, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (12, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (12, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (13, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (13, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (14, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (14, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (15, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (15, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (16, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (16, 'Are you legally authorized to work in the job location or open to remote engagement?', 'YES_NO', 1, 2),
  (17, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (18, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (19, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1),
  (20, 'How many years of hands-on production experience do you have in this domain?', 'NUMBER', 1, 1);

-- Match_Scores (50)
INSERT INTO `Match_Scores` (`seeker_id`, `job_id`, `skills_score`, `experience_score`, `location_score`, `overall_score`, `algorithm_version`) VALUES
  (1, 1, 55.0, 50.0, 60.0, 54.5, 'v2.1'),
  (2, 2, 62.0, 61.0, 73.0, 63.9, 'v2.1'),
  (3, 3, 69.0, 72.0, 86.0, 73.3, 'v2.1'),
  (4, 4, 76.0, 83.0, 99.0, 82.7, 'v2.1'),
  (5, 5, 83.0, 94.0, 72.0, 84.1, 'v2.1'),
  (6, 6, 90.0, 55.0, 85.0, 78.5, 'v2.1'),
  (7, 7, 97.0, 66.0, 98.0, 87.9, 'v2.1'),
  (8, 8, 59.0, 77.0, 71.0, 66.8, 'v2.1'),
  (9, 9, 66.0, 88.0, 84.0, 76.2, 'v2.1'),
  (10, 10, 73.0, 99.0, 97.0, 85.6, 'v2.1'),
  (11, 11, 80.0, 60.0, 70.0, 72.0, 'v2.1'),
  (12, 12, 87.0, 71.0, 83.0, 81.4, 'v2.1'),
  (13, 13, 94.0, 82.0, 96.0, 90.8, 'v2.1'),
  (14, 14, 56.0, 93.0, 69.0, 69.7, 'v2.1'),
  (15, 15, 63.0, 54.0, 82.0, 64.1, 'v2.1'),
  (16, 16, 70.0, 65.0, 95.0, 73.5, 'v2.1'),
  (17, 17, 77.0, 76.0, 68.0, 74.9, 'v2.1'),
  (18, 18, 84.0, 87.0, 81.0, 84.3, 'v2.1'),
  (19, 19, 91.0, 98.0, 94.0, 93.7, 'v2.1'),
  (20, 20, 98.0, 59.0, 67.0, 80.1, 'v2.1'),
  (21, 21, 60.0, 70.0, 80.0, 67.0, 'v2.1'),
  (22, 22, 67.0, 81.0, 93.0, 76.4, 'v2.1'),
  (23, 23, 74.0, 92.0, 66.0, 77.8, 'v2.1'),
  (24, 24, 81.0, 53.0, 79.0, 72.2, 'v2.1'),
  (25, 25, 88.0, 64.0, 92.0, 81.6, 'v2.1'),
  (26, 26, 95.0, 75.0, 65.0, 83.0, 'v2.1'),
  (27, 27, 57.0, 86.0, 78.0, 69.9, 'v2.1'),
  (28, 28, 64.0, 97.0, 91.0, 79.3, 'v2.1'),
  (29, 29, 71.0, 58.0, 64.0, 65.7, 'v2.1'),
  (30, 1, 78.0, 69.0, 77.0, 75.1, 'v2.1'),
  (1, 2, 85.0, 80.0, 90.0, 84.5, 'v2.1'),
  (2, 3, 92.0, 91.0, 63.0, 85.9, 'v2.1'),
  (3, 4, 99.0, 52.0, 76.0, 80.3, 'v2.1'),
  (4, 5, 61.0, 63.0, 89.0, 67.2, 'v2.1'),
  (5, 6, 68.0, 74.0, 62.0, 68.6, 'v2.1'),
  (6, 7, 75.0, 85.0, 75.0, 78.0, 'v2.1'),
  (7, 8, 82.0, 96.0, 88.0, 87.4, 'v2.1'),
  (8, 9, 89.0, 57.0, 61.0, 73.8, 'v2.1'),
  (9, 10, 96.0, 68.0, 74.0, 83.2, 'v2.1'),
  (10, 11, 58.0, 79.0, 87.0, 70.1, 'v2.1'),
  (11, 12, 65.0, 90.0, 60.0, 71.5, 'v2.1'),
  (12, 13, 72.0, 51.0, 73.0, 65.9, 'v2.1'),
  (13, 14, 79.0, 62.0, 86.0, 75.3, 'v2.1'),
  (14, 15, 86.0, 73.0, 99.0, 84.7, 'v2.1'),
  (15, 16, 93.0, 84.0, 72.0, 86.1, 'v2.1'),
  (16, 17, 55.0, 95.0, 85.0, 73.0, 'v2.1'),
  (17, 18, 62.0, 56.0, 98.0, 67.4, 'v2.1'),
  (18, 19, 69.0, 67.0, 71.0, 68.8, 'v2.1'),
  (19, 20, 76.0, 78.0, 84.0, 78.2, 'v2.1'),
  (20, 21, 83.0, 89.0, 97.0, 87.6, 'v2.1');

-- Saved_Jobs (35)
INSERT INTO `Saved_Jobs` (`seeker_id`, `job_id`, `saved_at`) VALUES
  (1, 1, DATE_SUB(NOW(), INTERVAL 1 DAY)),
  (2, 3, DATE_SUB(NOW(), INTERVAL 2 DAY)),
  (3, 5, DATE_SUB(NOW(), INTERVAL 3 DAY)),
  (4, 7, DATE_SUB(NOW(), INTERVAL 4 DAY)),
  (5, 9, DATE_SUB(NOW(), INTERVAL 5 DAY)),
  (6, 11, DATE_SUB(NOW(), INTERVAL 6 DAY)),
  (7, 13, DATE_SUB(NOW(), INTERVAL 7 DAY)),
  (8, 15, DATE_SUB(NOW(), INTERVAL 8 DAY)),
  (9, 17, DATE_SUB(NOW(), INTERVAL 9 DAY)),
  (10, 19, DATE_SUB(NOW(), INTERVAL 10 DAY)),
  (11, 21, DATE_SUB(NOW(), INTERVAL 11 DAY)),
  (12, 23, DATE_SUB(NOW(), INTERVAL 12 DAY)),
  (13, 25, DATE_SUB(NOW(), INTERVAL 13 DAY)),
  (14, 27, DATE_SUB(NOW(), INTERVAL 14 DAY)),
  (15, 29, DATE_SUB(NOW(), INTERVAL 15 DAY)),
  (16, 2, DATE_SUB(NOW(), INTERVAL 16 DAY)),
  (17, 4, DATE_SUB(NOW(), INTERVAL 17 DAY)),
  (18, 6, DATE_SUB(NOW(), INTERVAL 18 DAY)),
  (19, 8, DATE_SUB(NOW(), INTERVAL 19 DAY)),
  (20, 10, DATE_SUB(NOW(), INTERVAL 20 DAY)),
  (21, 12, DATE_SUB(NOW(), INTERVAL 1 DAY)),
  (22, 14, DATE_SUB(NOW(), INTERVAL 2 DAY)),
  (23, 16, DATE_SUB(NOW(), INTERVAL 3 DAY)),
  (24, 18, DATE_SUB(NOW(), INTERVAL 4 DAY)),
  (25, 20, DATE_SUB(NOW(), INTERVAL 5 DAY)),
  (26, 22, DATE_SUB(NOW(), INTERVAL 6 DAY)),
  (27, 24, DATE_SUB(NOW(), INTERVAL 7 DAY)),
  (28, 26, DATE_SUB(NOW(), INTERVAL 8 DAY)),
  (1, 28, DATE_SUB(NOW(), INTERVAL 9 DAY)),
  (2, 1, DATE_SUB(NOW(), INTERVAL 10 DAY)),
  (3, 3, DATE_SUB(NOW(), INTERVAL 11 DAY)),
  (4, 5, DATE_SUB(NOW(), INTERVAL 12 DAY)),
  (5, 7, DATE_SUB(NOW(), INTERVAL 13 DAY)),
  (6, 9, DATE_SUB(NOW(), INTERVAL 14 DAY)),
  (7, 11, DATE_SUB(NOW(), INTERVAL 15 DAY));

-- Job_Views (60)
INSERT INTO `Job_Views` (`job_id`, `user_id`, `viewed_at`, `session_reference`) VALUES
  (1, 32, DATE_SUB(NOW(), INTERVAL 2 DAY), 'sess-view-1001'),
  (2, 33, DATE_SUB(NOW(), INTERVAL 3 DAY), 'sess-view-1002'),
  (3, 34, DATE_SUB(NOW(), INTERVAL 4 DAY), 'sess-view-1003'),
  (4, NULL, DATE_SUB(NOW(), INTERVAL 5 DAY), 'sess-view-1004'),
  (5, 36, DATE_SUB(NOW(), INTERVAL 6 DAY), 'sess-view-1005'),
  (6, 37, DATE_SUB(NOW(), INTERVAL 7 DAY), 'sess-view-1006'),
  (7, 38, DATE_SUB(NOW(), INTERVAL 8 DAY), 'sess-view-1007'),
  (8, NULL, DATE_SUB(NOW(), INTERVAL 9 DAY), 'sess-view-1008'),
  (9, 40, DATE_SUB(NOW(), INTERVAL 10 DAY), 'sess-view-1009'),
  (10, 41, DATE_SUB(NOW(), INTERVAL 11 DAY), 'sess-view-1010'),
  (11, 42, DATE_SUB(NOW(), INTERVAL 12 DAY), 'sess-view-1011'),
  (12, NULL, DATE_SUB(NOW(), INTERVAL 13 DAY), 'sess-view-1012'),
  (13, 44, DATE_SUB(NOW(), INTERVAL 14 DAY), 'sess-view-1013'),
  (14, 45, DATE_SUB(NOW(), INTERVAL 15 DAY), 'sess-view-1014'),
  (15, 46, DATE_SUB(NOW(), INTERVAL 16 DAY), 'sess-view-1015'),
  (16, NULL, DATE_SUB(NOW(), INTERVAL 17 DAY), 'sess-view-1016'),
  (17, 48, DATE_SUB(NOW(), INTERVAL 18 DAY), 'sess-view-1017'),
  (18, 49, DATE_SUB(NOW(), INTERVAL 19 DAY), 'sess-view-1018'),
  (19, 50, DATE_SUB(NOW(), INTERVAL 20 DAY), 'sess-view-1019'),
  (20, NULL, DATE_SUB(NOW(), INTERVAL 21 DAY), 'sess-view-1020'),
  (21, 52, DATE_SUB(NOW(), INTERVAL 22 DAY), 'sess-view-1021'),
  (22, 53, DATE_SUB(NOW(), INTERVAL 23 DAY), 'sess-view-1022'),
  (23, 54, DATE_SUB(NOW(), INTERVAL 24 DAY), 'sess-view-1023'),
  (24, NULL, DATE_SUB(NOW(), INTERVAL 25 DAY), 'sess-view-1024'),
  (25, 56, DATE_SUB(NOW(), INTERVAL 1 DAY), 'sess-view-1025'),
  (26, 57, DATE_SUB(NOW(), INTERVAL 2 DAY), 'sess-view-1026'),
  (27, 58, DATE_SUB(NOW(), INTERVAL 3 DAY), 'sess-view-1027'),
  (28, NULL, DATE_SUB(NOW(), INTERVAL 4 DAY), 'sess-view-1028'),
  (29, 60, DATE_SUB(NOW(), INTERVAL 5 DAY), 'sess-view-1029'),
  (30, 31, DATE_SUB(NOW(), INTERVAL 6 DAY), 'sess-view-1030'),
  (31, 32, DATE_SUB(NOW(), INTERVAL 7 DAY), 'sess-view-1031'),
  (32, NULL, DATE_SUB(NOW(), INTERVAL 8 DAY), 'sess-view-1032'),
  (33, 34, DATE_SUB(NOW(), INTERVAL 9 DAY), 'sess-view-1033'),
  (1, 35, DATE_SUB(NOW(), INTERVAL 10 DAY), 'sess-view-1034'),
  (2, 36, DATE_SUB(NOW(), INTERVAL 11 DAY), 'sess-view-1035'),
  (3, NULL, DATE_SUB(NOW(), INTERVAL 12 DAY), 'sess-view-1036'),
  (4, 38, DATE_SUB(NOW(), INTERVAL 13 DAY), 'sess-view-1037'),
  (5, 39, DATE_SUB(NOW(), INTERVAL 14 DAY), 'sess-view-1038'),
  (6, 40, DATE_SUB(NOW(), INTERVAL 15 DAY), 'sess-view-1039'),
  (7, NULL, DATE_SUB(NOW(), INTERVAL 16 DAY), 'sess-view-1040'),
  (8, 42, DATE_SUB(NOW(), INTERVAL 17 DAY), 'sess-view-1041'),
  (9, 43, DATE_SUB(NOW(), INTERVAL 18 DAY), 'sess-view-1042'),
  (10, 44, DATE_SUB(NOW(), INTERVAL 19 DAY), 'sess-view-1043'),
  (11, NULL, DATE_SUB(NOW(), INTERVAL 20 DAY), 'sess-view-1044'),
  (12, 46, DATE_SUB(NOW(), INTERVAL 21 DAY), 'sess-view-1045'),
  (13, 47, DATE_SUB(NOW(), INTERVAL 22 DAY), 'sess-view-1046'),
  (14, 48, DATE_SUB(NOW(), INTERVAL 23 DAY), 'sess-view-1047'),
  (15, NULL, DATE_SUB(NOW(), INTERVAL 24 DAY), 'sess-view-1048'),
  (16, 50, DATE_SUB(NOW(), INTERVAL 25 DAY), 'sess-view-1049'),
  (17, 51, DATE_SUB(NOW(), INTERVAL 1 DAY), 'sess-view-1050'),
  (18, 52, DATE_SUB(NOW(), INTERVAL 2 DAY), 'sess-view-1051'),
  (19, NULL, DATE_SUB(NOW(), INTERVAL 3 DAY), 'sess-view-1052'),
  (20, 54, DATE_SUB(NOW(), INTERVAL 4 DAY), 'sess-view-1053'),
  (21, 55, DATE_SUB(NOW(), INTERVAL 5 DAY), 'sess-view-1054'),
  (22, 56, DATE_SUB(NOW(), INTERVAL 6 DAY), 'sess-view-1055'),
  (23, NULL, DATE_SUB(NOW(), INTERVAL 7 DAY), 'sess-view-1056'),
  (24, 58, DATE_SUB(NOW(), INTERVAL 8 DAY), 'sess-view-1057'),
  (25, 59, DATE_SUB(NOW(), INTERVAL 9 DAY), 'sess-view-1058'),
  (26, 60, DATE_SUB(NOW(), INTERVAL 10 DAY), 'sess-view-1059'),
  (27, NULL, DATE_SUB(NOW(), INTERVAL 11 DAY), 'sess-view-1060');

-- Applications (40; triggers auto-insert initial 'Submitted' history rows)
INSERT INTO `Applications` (`seeker_id`, `job_id`, `resume_id`, `current_status_id`, `applied_at`, `cover_letter`) VALUES
  (1, 1, 1, 1, DATE_SUB(NOW(), INTERVAL 11 DAY), 'I am excited to apply for this role and bring my background as a Senior Backend Engineer to your team.'),
  (2, 2, 2, 1, DATE_SUB(NOW(), INTERVAL 10 DAY), 'I am excited to apply for this role and bring my background as a Full-Stack Developer to your team.'),
  (12, 3, 12, 1, DATE_SUB(NOW(), INTERVAL 9 DAY), 'I am excited to apply for this role and bring my background as a Java Microservices Developer to your team.'),
  (4, 5, 4, 1, DATE_SUB(NOW(), INTERVAL 8 DAY), 'I am excited to apply for this role and bring my background as a DevOps Engineer to your team.'),
  (6, 21, 6, 1, DATE_SUB(NOW(), INTERVAL 7 DAY), 'I am excited to apply for this role and bring my background as a Software Engineering Intern to your team.'),
  (3, 6, 3, 1, DATE_SUB(NOW(), INTERVAL 6 DAY), 'I am excited to apply for this role and bring my background as a Data Scientist to your team.'),
  (8, 7, 8, 1, DATE_SUB(NOW(), INTERVAL 5 DAY), 'I am excited to apply for this role and bring my background as a Data Engineer to your team.'),
  (5, 8, 5, 1, DATE_SUB(NOW(), INTERVAL 12 DAY), 'I am excited to apply for this role and bring my background as a UI/UX Designer to your team.'),
  (10, 9, 10, 1, DATE_SUB(NOW(), INTERVAL 11 DAY), 'I am excited to apply for this role and bring my background as a Mobile App Developer to your team.'),
  (9, 4, 9, 1, DATE_SUB(NOW(), INTERVAL 10 DAY), 'I am excited to apply for this role and bring my background as a Financial Analyst to your team.'),
  (11, 10, 11, 1, DATE_SUB(NOW(), INTERVAL 9 DAY), 'I am excited to apply for this role and bring my background as a Digital Marketing Specialist to your team.'),
  (17, 11, 17, 1, DATE_SUB(NOW(), INTERVAL 8 DAY), 'I am excited to apply for this role and bring my background as a Cybersecurity & Linux Admin to your team.'),
  (19, 12, 19, 1, DATE_SUB(NOW(), INTERVAL 7 DAY), 'I am excited to apply for this role and bring my background as a Angular Frontend Developer to your team.'),
  (15, 13, 15, 1, DATE_SUB(NOW(), INTERVAL 6 DAY), 'I am excited to apply for this role and bring my background as a Junior Data Analyst to your team.'),
  (18, 14, 18, 1, DATE_SUB(NOW(), INTERVAL 5 DAY), 'I am excited to apply for this role and bring my background as a Supply Chain Coordinator to your team.'),
  (16, 19, 16, 1, DATE_SUB(NOW(), INTERVAL 12 DAY), 'I am excited to apply for this role and bring my background as a Enterprise Account Executive to your team.'),
  (25, 20, 25, 1, DATE_SUB(NOW(), INTERVAL 11 DAY), 'I am excited to apply for this role and bring my background as a Machine Learning Engineer to your team.'),
  (7, 2, 7, 1, DATE_SUB(NOW(), INTERVAL 10 DAY), 'I am excited to apply for this role and bring my background as a Frontend Engineer to your team.'),
  (14, 5, 14, 1, DATE_SUB(NOW(), INTERVAL 9 DAY), 'I am excited to apply for this role and bring my background as a Cloud Solutions Architect to your team.'),
  (24, 18, 24, 1, DATE_SUB(NOW(), INTERVAL 8 DAY), 'I am excited to apply for this role and bring my background as a C# .NET Cloud Developer to your team.'),
  (21, 21, 21, 1, DATE_SUB(NOW(), INTERVAL 7 DAY), 'I am excited to apply for this role and bring my background as a Computer Science Undergraduate to your team.'),
  (28, 22, 28, 1, DATE_SUB(NOW(), INTERVAL 6 DAY), 'I am excited to apply for this role and bring my background as a Graduate Data Intern to your team.'),
  (13, 15, 13, 1, DATE_SUB(NOW(), INTERVAL 5 DAY), 'I am excited to apply for this role and bring my background as a Product Manager to your team.'),
  (20, 1, 20, 1, DATE_SUB(NOW(), INTERVAL 12 DAY), 'I am excited to apply for this role and bring my background as a QA & Test Automation Engineer to your team.'),
  (22, 3, 22, 1, DATE_SUB(NOW(), INTERVAL 11 DAY), 'I am excited to apply for this role and bring my background as a Go Backend Engineer to your team.'),
  (23, 26, 23, 1, DATE_SUB(NOW(), INTERVAL 10 DAY), 'I am excited to apply for this role and bring my background as a Community Volunteer Coordinator to your team.'),
  (26, 19, 26, 1, DATE_SUB(NOW(), INTERVAL 9 DAY), 'I am excited to apply for this role and bring my background as a FinTech Product Designer to your team.'),
  (27, 7, 27, 1, DATE_SUB(NOW(), INTERVAL 8 DAY), 'I am excited to apply for this role and bring my background as a Business Intelligence Developer to your team.'),
  (29, 16, 29, 1, DATE_SUB(NOW(), INTERVAL 7 DAY), 'I am excited to apply for this role and bring my background as a Operations Analyst to your team.'),
  (30, 23, 30, 1, DATE_SUB(NOW(), INTERVAL 6 DAY), 'I am excited to apply for this role and bring my background as a Junior Web Developer to your team.'),
  (1, 20, 1, 1, DATE_SUB(NOW(), INTERVAL 5 DAY), 'I am excited to apply for this role and bring my background as a Senior Backend Engineer to your team.'),
  (5, 24, 5, 1, DATE_SUB(NOW(), INTERVAL 12 DAY), 'I am excited to apply for this role and bring my background as a UI/UX Designer to your team.'),
  (11, 17, 11, 1, DATE_SUB(NOW(), INTERVAL 11 DAY), 'I am excited to apply for this role and bring my background as a Digital Marketing Specialist to your team.'),
  (23, 27, 23, 1, DATE_SUB(NOW(), INTERVAL 10 DAY), 'I am excited to apply for this role and bring my background as a Community Volunteer Coordinator to your team.'),
  (7, 1, 7, 1, DATE_SUB(NOW(), INTERVAL 9 DAY), 'I am excited to apply for this role and bring my background as a Frontend Engineer to your team.'),
  (15, 4, 15, 1, DATE_SUB(NOW(), INTERVAL 8 DAY), 'I am excited to apply for this role and bring my background as a Junior Data Analyst to your team.'),
  (20, 9, 20, 1, DATE_SUB(NOW(), INTERVAL 7 DAY), 'I am excited to apply for this role and bring my background as a QA & Test Automation Engineer to your team.'),
  (29, 10, 29, 1, DATE_SUB(NOW(), INTERVAL 6 DAY), 'I am excited to apply for this role and bring my background as a Operations Analyst to your team.'),
  (14, 20, 14, 1, DATE_SUB(NOW(), INTERVAL 5 DAY), 'I am excited to apply for this role and bring my background as a Cloud Solutions Architect to your team.'),
  (19, 2, 19, 1, DATE_SUB(NOW(), INTERVAL 12 DAY), 'I am excited to apply for this role and bring my background as a Angular Frontend Developer to your team.');

-- Application_Answers (59)
INSERT INTO `Application_Answers` (`application_id`, `question_id`, `answer_text`) VALUES
  (1, 1, '6'),
  (1, 2, 'Yes'),
  (2, 3, '4'),
  (2, 4, 'Yes'),
  (3, 5, '6'),
  (3, 6, 'Yes'),
  (4, 9, '5'),
  (4, 10, 'Yes'),
  (6, 11, '3'),
  (6, 12, 'Yes'),
  (7, 13, '4'),
  (7, 14, 'Yes'),
  (8, 15, '4'),
  (8, 16, 'Yes'),
  (9, 17, '3'),
  (9, 18, 'Yes'),
  (10, 7, '5'),
  (10, 8, 'Yes'),
  (11, 19, '4'),
  (11, 20, 'Yes'),
  (12, 21, '5'),
  (12, 22, 'Yes'),
  (13, 23, '3'),
  (13, 24, 'Yes'),
  (14, 25, '1'),
  (14, 26, 'Yes'),
  (15, 27, '4'),
  (15, 28, 'Yes'),
  (16, 35, '7'),
  (17, 36, '4'),
  (18, 3, '3'),
  (18, 4, 'Yes'),
  (19, 9, '8'),
  (19, 10, 'Yes'),
  (20, 34, '5'),
  (23, 29, '5'),
  (23, 30, 'Yes'),
  (24, 1, '3'),
  (24, 2, 'Yes'),
  (25, 5, '4'),
  (25, 6, 'Yes'),
  (27, 35, '6'),
  (28, 13, '4'),
  (28, 14, 'Yes'),
  (29, 31, '3'),
  (29, 32, 'Yes'),
  (31, 36, '6'),
  (33, 33, '4'),
  (35, 1, '3'),
  (35, 2, 'Yes'),
  (36, 7, '1'),
  (36, 8, 'Yes'),
  (37, 17, '3'),
  (37, 18, 'Yes'),
  (38, 19, '3'),
  (38, 20, 'Yes'),
  (39, 36, '8'),
  (40, 3, '3'),
  (40, 4, 'Yes');

-- Application_Documents (25)
INSERT INTO `Application_Documents` (`application_id`, `document_type`, `file_name`, `file_url`) VALUES
  (1, 'CERTIFICATE', 'app_1_certificate.pdf', 'https://cdn.jobportal.example.com/app_docs/1/app_1_certificate.pdf'),
  (2, 'PORTFOLIO', 'app_2_portfolio.pdf', 'https://cdn.jobportal.example.com/app_docs/2/app_2_portfolio.pdf'),
  (3, 'ID_DOCUMENT', 'app_3_id_document.pdf', 'https://cdn.jobportal.example.com/app_docs/3/app_3_id_document.pdf'),
  (4, 'OTHER', 'app_4_other.pdf', 'https://cdn.jobportal.example.com/app_docs/4/app_4_other.pdf'),
  (5, 'COVER_LETTER', 'app_5_cover_letter.pdf', 'https://cdn.jobportal.example.com/app_docs/5/app_5_cover_letter.pdf'),
  (6, 'CERTIFICATE', 'app_6_certificate.pdf', 'https://cdn.jobportal.example.com/app_docs/6/app_6_certificate.pdf'),
  (7, 'PORTFOLIO', 'app_7_portfolio.pdf', 'https://cdn.jobportal.example.com/app_docs/7/app_7_portfolio.pdf'),
  (8, 'ID_DOCUMENT', 'app_8_id_document.pdf', 'https://cdn.jobportal.example.com/app_docs/8/app_8_id_document.pdf'),
  (9, 'OTHER', 'app_9_other.pdf', 'https://cdn.jobportal.example.com/app_docs/9/app_9_other.pdf'),
  (10, 'COVER_LETTER', 'app_10_cover_letter.pdf', 'https://cdn.jobportal.example.com/app_docs/10/app_10_cover_letter.pdf'),
  (11, 'CERTIFICATE', 'app_11_certificate.pdf', 'https://cdn.jobportal.example.com/app_docs/11/app_11_certificate.pdf'),
  (12, 'PORTFOLIO', 'app_12_portfolio.pdf', 'https://cdn.jobportal.example.com/app_docs/12/app_12_portfolio.pdf'),
  (13, 'ID_DOCUMENT', 'app_13_id_document.pdf', 'https://cdn.jobportal.example.com/app_docs/13/app_13_id_document.pdf'),
  (14, 'OTHER', 'app_14_other.pdf', 'https://cdn.jobportal.example.com/app_docs/14/app_14_other.pdf'),
  (15, 'COVER_LETTER', 'app_15_cover_letter.pdf', 'https://cdn.jobportal.example.com/app_docs/15/app_15_cover_letter.pdf'),
  (16, 'CERTIFICATE', 'app_16_certificate.pdf', 'https://cdn.jobportal.example.com/app_docs/16/app_16_certificate.pdf'),
  (17, 'PORTFOLIO', 'app_17_portfolio.pdf', 'https://cdn.jobportal.example.com/app_docs/17/app_17_portfolio.pdf'),
  (18, 'ID_DOCUMENT', 'app_18_id_document.pdf', 'https://cdn.jobportal.example.com/app_docs/18/app_18_id_document.pdf'),
  (19, 'OTHER', 'app_19_other.pdf', 'https://cdn.jobportal.example.com/app_docs/19/app_19_other.pdf'),
  (20, 'COVER_LETTER', 'app_20_cover_letter.pdf', 'https://cdn.jobportal.example.com/app_docs/20/app_20_cover_letter.pdf'),
  (21, 'CERTIFICATE', 'app_21_certificate.pdf', 'https://cdn.jobportal.example.com/app_docs/21/app_21_certificate.pdf'),
  (22, 'PORTFOLIO', 'app_22_portfolio.pdf', 'https://cdn.jobportal.example.com/app_docs/22/app_22_portfolio.pdf'),
  (23, 'ID_DOCUMENT', 'app_23_id_document.pdf', 'https://cdn.jobportal.example.com/app_docs/23/app_23_id_document.pdf'),
  (24, 'OTHER', 'app_24_other.pdf', 'https://cdn.jobportal.example.com/app_docs/24/app_24_other.pdf'),
  (25, 'COVER_LETTER', 'app_25_cover_letter.pdf', 'https://cdn.jobportal.example.com/app_docs/25/app_25_cover_letter.pdf');

-- Phase 1 Application Status Transitions (via sp_change_application_status)
CALL sp_change_application_status(1, 'Under Review', 6, 'Screening passed');
CALL sp_change_application_status(1, 'Shortlisted', 6, 'Shortlisted by recruiting team');
CALL sp_change_application_status(1, 'Interview', 6, 'Advanced to interview stage');
CALL sp_change_application_status(2, 'Under Review', 6, 'Screening passed');
CALL sp_change_application_status(2, 'Shortlisted', 6, 'Shortlisted by recruiting team');
CALL sp_change_application_status(2, 'Interview', 6, 'Advanced to interview stage');
CALL sp_change_application_status(3, 'Under Review', 7, 'Screening passed');
CALL sp_change_application_status(3, 'Shortlisted', 7, 'Shortlisted by recruiting team');
CALL sp_change_application_status(3, 'Interview', 7, 'Advanced to interview stage');
CALL sp_change_application_status(4, 'Under Review', 8, 'Screening passed');
CALL sp_change_application_status(4, 'Shortlisted', 8, 'Shortlisted by recruiting team');
CALL sp_change_application_status(4, 'Interview', 8, 'Advanced to interview stage');
CALL sp_change_application_status(5, 'Under Review', 6, 'Screening passed');
CALL sp_change_application_status(5, 'Shortlisted', 6, 'Shortlisted by recruiting team');
CALL sp_change_application_status(5, 'Interview', 6, 'Advanced to interview stage');
CALL sp_change_application_status(6, 'Under Review', 8, 'Screening passed');
CALL sp_change_application_status(6, 'Shortlisted', 8, 'Shortlisted by recruiting team');
CALL sp_change_application_status(6, 'Interview', 8, 'Advanced to interview stage');
CALL sp_change_application_status(7, 'Under Review', 9, 'Screening passed');
CALL sp_change_application_status(7, 'Shortlisted', 9, 'Shortlisted by recruiting team');
CALL sp_change_application_status(7, 'Interview', 9, 'Advanced to interview stage');
CALL sp_change_application_status(8, 'Under Review', 9, 'Screening passed');
CALL sp_change_application_status(8, 'Shortlisted', 9, 'Shortlisted by recruiting team');
CALL sp_change_application_status(8, 'Interview', 9, 'Advanced to interview stage');
CALL sp_change_application_status(9, 'Under Review', 10, 'Screening passed');
CALL sp_change_application_status(9, 'Shortlisted', 10, 'Shortlisted by recruiting team');
CALL sp_change_application_status(9, 'Interview', 10, 'Advanced to interview stage');
CALL sp_change_application_status(10, 'Under Review', 7, 'Screening passed');
CALL sp_change_application_status(10, 'Shortlisted', 7, 'Shortlisted by recruiting team');
CALL sp_change_application_status(10, 'Interview', 7, 'Advanced to interview stage');
CALL sp_change_application_status(11, 'Under Review', 10, 'Screening passed');
CALL sp_change_application_status(11, 'Shortlisted', 10, 'Shortlisted by recruiting team');
CALL sp_change_application_status(11, 'Interview', 10, 'Advanced to interview stage');
CALL sp_change_application_status(12, 'Under Review', 11, 'Screening passed');
CALL sp_change_application_status(12, 'Shortlisted', 11, 'Shortlisted by recruiting team');
CALL sp_change_application_status(12, 'Interview', 11, 'Advanced to interview stage');
CALL sp_change_application_status(13, 'Under Review', 11, 'Screening passed');
CALL sp_change_application_status(13, 'Shortlisted', 11, 'Shortlisted by recruiting team');
CALL sp_change_application_status(13, 'Interview', 11, 'Advanced to interview stage');
CALL sp_change_application_status(14, 'Under Review', 12, 'Screening passed');
CALL sp_change_application_status(14, 'Shortlisted', 12, 'Shortlisted by recruiting team');
CALL sp_change_application_status(14, 'Interview', 12, 'Advanced to interview stage');
CALL sp_change_application_status(15, 'Under Review', 13, 'Screening passed');
CALL sp_change_application_status(15, 'Shortlisted', 13, 'Shortlisted by recruiting team');
CALL sp_change_application_status(15, 'Interview', 13, 'Advanced to interview stage');
CALL sp_change_application_status(16, 'Under Review', 19, 'Screening passed');
CALL sp_change_application_status(16, 'Shortlisted', 19, 'Shortlisted by recruiting team');
CALL sp_change_application_status(16, 'Interview', 19, 'Advanced to interview stage');
CALL sp_change_application_status(17, 'Under Review', 20, 'Screening passed');
CALL sp_change_application_status(17, 'Shortlisted', 20, 'Shortlisted by recruiting team');
CALL sp_change_application_status(17, 'Interview', 20, 'Advanced to interview stage');
CALL sp_change_application_status(18, 'Under Review', 6, 'Strong profile match');
CALL sp_change_application_status(18, 'Shortlisted', 6, 'Shortlisted for hiring manager review');
CALL sp_change_application_status(19, 'Under Review', 8, 'Strong profile match');
CALL sp_change_application_status(19, 'Shortlisted', 8, 'Shortlisted for hiring manager review');
CALL sp_change_application_status(20, 'Under Review', 17, 'Strong profile match');
CALL sp_change_application_status(20, 'Shortlisted', 17, 'Shortlisted for hiring manager review');
CALL sp_change_application_status(21, 'Under Review', 6, 'Strong profile match');
CALL sp_change_application_status(21, 'Shortlisted', 6, 'Shortlisted for hiring manager review');
CALL sp_change_application_status(22, 'Under Review', 7, 'Strong profile match');
CALL sp_change_application_status(22, 'Shortlisted', 7, 'Shortlisted for hiring manager review');
CALL sp_change_application_status(23, 'Under Review', 14, 'Initial screening started');
CALL sp_change_application_status(24, 'Under Review', 6, 'Initial screening started');
CALL sp_change_application_status(25, 'Under Review', 7, 'Initial screening started');
CALL sp_change_application_status(26, 'Under Review', 18, 'Initial screening started');
CALL sp_change_application_status(27, 'Under Review', 19, 'Initial screening started');
CALL sp_change_application_status(28, 'Under Review', 9, 'Initial screening started');
CALL sp_change_application_status(35, 'Under Review', 6, 'Screening passed');
CALL sp_change_application_status(35, 'Shortlisted', 6, 'Shortlisted by recruiting team');
CALL sp_change_application_status(35, 'Interview', 6, 'Advanced to interview stage');
CALL sp_change_application_status(36, 'Under Review', 7, 'Screening passed');
CALL sp_change_application_status(36, 'Shortlisted', 7, 'Shortlisted by recruiting team');
CALL sp_change_application_status(36, 'Interview', 7, 'Advanced to interview stage');
CALL sp_change_application_status(37, 'Under Review', 10, 'Resume reviewed by hiring team');
CALL sp_change_application_status(37, 'Rejected', 10, 'Role requirements better matched by other candidates');
CALL sp_change_application_status(38, 'Under Review', 10, 'Resume reviewed by hiring team');
CALL sp_change_application_status(38, 'Rejected', 10, 'Role requirements better matched by other candidates');
CALL sp_change_application_status(39, 'Withdrawn', 44, 'Candidate accepted another opportunity');
CALL sp_change_application_status(40, 'Withdrawn', 49, 'Candidate accepted another opportunity');

-- Shortlists (24)
INSERT INTO `Shortlists` (`application_id`, `created_by_user_id`, `shortlist_note`) VALUES
  (1, 6, 'Top candidate shortlisted for interview loop'),
  (2, 6, 'Top candidate shortlisted for interview loop'),
  (3, 7, 'Top candidate shortlisted for interview loop'),
  (4, 8, 'Top candidate shortlisted for interview loop'),
  (5, 6, 'Top candidate shortlisted for interview loop'),
  (6, 8, 'Top candidate shortlisted for interview loop'),
  (7, 9, 'Top candidate shortlisted for interview loop'),
  (8, 9, 'Top candidate shortlisted for interview loop'),
  (9, 10, 'Top candidate shortlisted for interview loop'),
  (10, 7, 'Top candidate shortlisted for interview loop'),
  (11, 10, 'Top candidate shortlisted for interview loop'),
  (12, 11, 'Top candidate shortlisted for interview loop'),
  (13, 11, 'Top candidate shortlisted for interview loop'),
  (14, 12, 'Top candidate shortlisted for interview loop'),
  (15, 13, 'Top candidate shortlisted for interview loop'),
  (16, 19, 'Top candidate shortlisted for interview loop'),
  (17, 20, 'Top candidate shortlisted for interview loop'),
  (18, 6, 'Strong technical alignment and domain background'),
  (19, 8, 'Strong technical alignment and domain background'),
  (20, 17, 'Strong technical alignment and domain background'),
  (21, 6, 'Strong technical alignment and domain background'),
  (22, 7, 'Strong technical alignment and domain background'),
  (35, 6, 'Top candidate shortlisted for interview loop'),
  (36, 7, 'Top candidate shortlisted for interview loop');

-- Interviews (22)
INSERT INTO `Interviews` (`application_id`, `interview_type_id`, `scheduled_start`, `scheduled_end`, `interview_mode`, `location_text`, `meeting_url`, `interview_status`) VALUES
  (1, 1, DATE_SUB(NOW(), INTERVAL 5 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 5 DAY), INTERVAL 1 HOUR), 'IN_PERSON', '14 Corniche Road, Stanley', NULL, 'COMPLETED'),
  (1, 4, DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 3 DAY), INTERVAL 45 MINUTE), 'VIDEO', NULL, 'https://meet.jobportal.example.com/room/final-2', 'COMPLETED'),
  (2, 2, DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 4 DAY), INTERVAL 1 HOUR), 'PHONE', NULL, NULL, 'COMPLETED'),
  (2, 4, DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 3 DAY), INTERVAL 45 MINUTE), 'VIDEO', NULL, 'https://meet.jobportal.example.com/room/final-4', 'COMPLETED'),
  (3, 1, DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 3 DAY), INTERVAL 1 HOUR), 'VIDEO', NULL, 'https://meet.jobportal.example.com/room/int-5', 'COMPLETED'),
  (3, 4, DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 3 DAY), INTERVAL 45 MINUTE), 'VIDEO', NULL, 'https://meet.jobportal.example.com/room/final-6', 'COMPLETED'),
  (4, 2, DATE_SUB(NOW(), INTERVAL 6 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 6 DAY), INTERVAL 1 HOUR), 'IN_PERSON', 'King Fahd Road, Olaya Tower 4', NULL, 'COMPLETED'),
  (5, 1, DATE_SUB(NOW(), INTERVAL 5 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 5 DAY), INTERVAL 1 HOUR), 'PHONE', NULL, NULL, 'COMPLETED'),
  (6, 2, DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 4 DAY), INTERVAL 1 HOUR), 'VIDEO', NULL, 'https://meet.jobportal.example.com/room/int-9', 'COMPLETED'),
  (7, 1, DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 3 DAY), INTERVAL 1 HOUR), 'IN_PERSON', 'Dubai Healthcare City, Building 18', NULL, 'COMPLETED'),
  (8, 2, DATE_SUB(NOW(), INTERVAL 6 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 6 DAY), INTERVAL 1 HOUR), 'PHONE', NULL, NULL, 'COMPLETED'),
  (9, 1, DATE_SUB(NOW(), INTERVAL 5 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 5 DAY), INTERVAL 1 HOUR), 'VIDEO', NULL, 'https://meet.jobportal.example.com/room/int-12', 'COMPLETED'),
  (10, 2, DATE_ADD(NOW(), INTERVAL 4 DAY), DATE_ADD(DATE_ADD(NOW(), INTERVAL 4 DAY), INTERVAL 1 HOUR), 'IN_PERSON', '22 Tahrir Square, Downtown', NULL, 'SCHEDULED'),
  (11, 1, DATE_ADD(NOW(), INTERVAL 5 DAY), DATE_ADD(DATE_ADD(NOW(), INTERVAL 5 DAY), INTERVAL 1 HOUR), 'PHONE', NULL, NULL, 'SCHEDULED'),
  (12, 2, DATE_ADD(NOW(), INTERVAL 6 DAY), DATE_ADD(DATE_ADD(NOW(), INTERVAL 6 DAY), INTERVAL 1 HOUR), 'VIDEO', NULL, 'https://meet.jobportal.example.com/room/int-15', 'COMPLETED'),
  (13, 1, DATE_ADD(NOW(), INTERVAL 7 DAY), DATE_ADD(DATE_ADD(NOW(), INTERVAL 7 DAY), INTERVAL 1 HOUR), 'IN_PERSON', 'Smart Village, Building B104', NULL, 'SCHEDULED'),
  (14, 2, DATE_ADD(NOW(), INTERVAL 1 DAY), DATE_ADD(DATE_ADD(NOW(), INTERVAL 1 DAY), INTERVAL 1 HOUR), 'PHONE', NULL, NULL, 'SCHEDULED'),
  (15, 1, DATE_ADD(NOW(), INTERVAL 2 DAY), DATE_ADD(DATE_ADD(NOW(), INTERVAL 2 DAY), INTERVAL 1 HOUR), 'VIDEO', NULL, 'https://meet.jobportal.example.com/room/int-18', 'SCHEDULED'),
  (16, 2, DATE_ADD(NOW(), INTERVAL 3 DAY), DATE_ADD(DATE_ADD(NOW(), INTERVAL 3 DAY), INTERVAL 1 HOUR), 'IN_PERSON', '30 Canary Wharf, Level 12', NULL, 'COMPLETED'),
  (17, 1, DATE_ADD(NOW(), INTERVAL 4 DAY), DATE_ADD(DATE_ADD(NOW(), INTERVAL 4 DAY), INTERVAL 1 HOUR), 'PHONE', NULL, NULL, 'SCHEDULED'),
  (35, 2, DATE_SUB(NOW(), INTERVAL 4 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 4 DAY), INTERVAL 1 HOUR), 'VIDEO', NULL, 'https://meet.jobportal.example.com/room/int-21', 'COMPLETED'),
  (36, 1, DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL 3 DAY), INTERVAL 1 HOUR), 'IN_PERSON', '22 Tahrir Square, Downtown', NULL, 'COMPLETED');

-- Interview_Panelists (43)
INSERT INTO `Interview_Panelists` (`interview_id`, `user_id`, `panelist_role`, `invitation_status`) VALUES
  (1, 6, 'LEAD', 'ACCEPTED'),
  (1, 21, 'PANELIST', 'ACCEPTED'),
  (2, 6, 'LEAD', 'ACCEPTED'),
  (2, 21, 'PANELIST', 'ACCEPTED'),
  (3, 6, 'LEAD', 'ACCEPTED'),
  (3, 21, 'PANELIST', 'ACCEPTED'),
  (4, 6, 'LEAD', 'ACCEPTED'),
  (4, 21, 'PANELIST', 'ACCEPTED'),
  (5, 7, 'LEAD', 'ACCEPTED'),
  (5, 22, 'PANELIST', 'ACCEPTED'),
  (6, 7, 'LEAD', 'ACCEPTED'),
  (6, 22, 'PANELIST', 'ACCEPTED'),
  (7, 8, 'LEAD', 'ACCEPTED'),
  (7, 23, 'PANELIST', 'ACCEPTED'),
  (8, 6, 'LEAD', 'ACCEPTED'),
  (8, 21, 'PANELIST', 'ACCEPTED'),
  (9, 8, 'LEAD', 'ACCEPTED'),
  (9, 23, 'PANELIST', 'ACCEPTED'),
  (10, 9, 'LEAD', 'ACCEPTED'),
  (10, 26, 'PANELIST', 'ACCEPTED'),
  (11, 9, 'LEAD', 'ACCEPTED'),
  (11, 26, 'PANELIST', 'ACCEPTED'),
  (12, 10, 'LEAD', 'ACCEPTED'),
  (12, 24, 'PANELIST', 'ACCEPTED'),
  (13, 7, 'LEAD', 'ACCEPTED'),
  (13, 22, 'PANELIST', 'ACCEPTED'),
  (14, 10, 'LEAD', 'ACCEPTED'),
  (14, 24, 'PANELIST', 'ACCEPTED'),
  (15, 11, 'LEAD', 'ACCEPTED'),
  (15, 25, 'PANELIST', 'ACCEPTED'),
  (16, 11, 'LEAD', 'ACCEPTED'),
  (16, 25, 'PANELIST', 'ACCEPTED'),
  (17, 12, 'LEAD', 'ACCEPTED'),
  (18, 13, 'LEAD', 'ACCEPTED'),
  (18, 27, 'PANELIST', 'ACCEPTED'),
  (19, 19, 'LEAD', 'ACCEPTED'),
  (19, 26, 'PANELIST', 'ACCEPTED'),
  (20, 20, 'LEAD', 'ACCEPTED'),
  (20, 30, 'PANELIST', 'ACCEPTED'),
  (21, 6, 'LEAD', 'ACCEPTED'),
  (21, 21, 'PANELIST', 'ACCEPTED'),
  (22, 7, 'LEAD', 'ACCEPTED'),
  (22, 22, 'PANELIST', 'ACCEPTED');

-- Interview_Feedback (32)
INSERT INTO `Interview_Feedback` (`interview_panelist_id`, `technical_score`, `communication_score`, `overall_score`, `recommendation`, `comments`) VALUES
  (1, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (2, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (3, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (4, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (5, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (6, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (7, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (8, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (9, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (10, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (11, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (12, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (13, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (14, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (15, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (16, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (17, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (18, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (19, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (20, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (21, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (22, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (23, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (24, 5, 5, 5, 'STRONG_HIRE', 'Strong problem-solving depth, clean architecture thinking, and clear communication.'),
  (29, 4, 4, 4, 'HIRE', 'Performed well on core technical questions and demonstrated good collaboration.'),
  (30, 4, 4, 4, 'HIRE', 'Performed well on core technical questions and demonstrated good collaboration.'),
  (36, 4, 4, 4, 'HIRE', 'Performed well on core technical questions and demonstrated good collaboration.'),
  (37, 4, 4, 4, 'HIRE', 'Performed well on core technical questions and demonstrated good collaboration.'),
  (40, 2, 3, 2, 'NO_HIRE', 'Solid fundamentals but lacks required production scale experience for this level.'),
  (41, 2, 3, 2, 'NO_HIRE', 'Solid fundamentals but lacks required production scale experience for this level.'),
  (42, 2, 3, 2, 'NO_HIRE', 'Solid fundamentals but lacks required production scale experience for this level.'),
  (43, 2, 3, 2, 'NO_HIRE', 'Solid fundamentals but lacks required production scale experience for this level.');

-- Phase 2 Application Status Transitions (Offered / Hired / Rejected)
CALL sp_change_application_status(1, 'Offered', 6, 'Formal offer extended after final interview');
CALL sp_change_application_status(1, 'Hired', 6, 'Candidate accepted offer and completed onboarding');
CALL sp_change_application_status(2, 'Offered', 6, 'Formal offer extended after final interview');
CALL sp_change_application_status(2, 'Hired', 6, 'Candidate accepted offer and completed onboarding');
CALL sp_change_application_status(3, 'Offered', 7, 'Formal offer extended after final interview');
CALL sp_change_application_status(3, 'Hired', 7, 'Candidate accepted offer and completed onboarding');
CALL sp_change_application_status(4, 'Offered', 8, 'Formal offer extended after final interview');
CALL sp_change_application_status(4, 'Hired', 8, 'Candidate accepted offer and completed onboarding');
CALL sp_change_application_status(5, 'Offered', 6, 'Formal offer extended after final interview');
CALL sp_change_application_status(5, 'Hired', 6, 'Candidate accepted offer and completed onboarding');
CALL sp_change_application_status(6, 'Offered', 8, 'Offer sent to candidate');
CALL sp_change_application_status(7, 'Offered', 9, 'Offer sent to candidate');
CALL sp_change_application_status(8, 'Offered', 9, 'Offer sent to candidate');
CALL sp_change_application_status(9, 'Offered', 10, 'Offer sent to candidate');
CALL sp_change_application_status(35, 'Rejected', 6, 'Did not advance after technical interview panel');
CALL sp_change_application_status(36, 'Rejected', 7, 'Did not advance after technical interview panel');

-- Offers (11)
INSERT INTO `Offers` (`application_id`, `issued_by_user_id`, `offered_salary`, `currency_id`, `employment_type`, `offer_date`, `expiry_date`, `offer_status`, `accepted_at`, `terms_summary`) VALUES
  (1, 6, 45000.0, 1, 'FULL_TIME', '2026-12-01', '2026-12-15', 'ACCEPTED', DATE_SUB(NOW(), INTERVAL 2 DAY), 'Standard employment agreement with full benefits and annual performance review.'),
  (2, 6, 32500.0, 1, 'FULL_TIME', '2026-12-01', '2026-12-15', 'ACCEPTED', DATE_SUB(NOW(), INTERVAL 2 DAY), 'Standard employment agreement with full benefits and annual performance review.'),
  (3, 7, 57500.0, 1, 'FULL_TIME', '2026-12-01', '2026-12-15', 'ACCEPTED', DATE_SUB(NOW(), INTERVAL 2 DAY), 'Standard employment agreement with full benefits and annual performance review.'),
  (4, 8, 22000.0, 5, 'FULL_TIME', '2026-12-01', '2026-12-15', 'ACCEPTED', DATE_SUB(NOW(), INTERVAL 2 DAY), 'Standard employment agreement with full benefits and annual performance review.'),
  (5, 6, 4500.0, 1, 'INTERNSHIP', '2026-12-01', '2026-12-15', 'ACCEPTED', DATE_SUB(NOW(), INTERVAL 2 DAY), 'Standard employment agreement with full benefits and annual performance review.'),
  (6, 8, 25000.0, 5, 'FULL_TIME', '2026-12-05', '2026-12-25', 'PENDING', NULL, 'Competitive base package plus medical insurance and learning budget.'),
  (7, 9, 20000.0, 6, 'FULL_TIME', '2026-12-05', '2026-12-25', 'PENDING', NULL, 'Competitive base package plus medical insurance and learning budget.'),
  (8, 9, 18500.0, 6, 'FULL_TIME', '2026-12-05', '2026-12-25', 'PENDING', NULL, 'Competitive base package plus medical insurance and learning budget.'),
  (9, 10, 35000.0, 1, 'FULL_TIME', '2026-12-05', '2026-12-25', 'DECLINED', NULL, 'Competitive base package plus medical insurance and learning budget.'),
  (1, 6, 42000.0, 1, 'FULL_TIME', '2026-11-20', '2026-11-28', 'WITHDRAWN', NULL, 'Initial offer revised upward following compensation discussion.'),
  (6, 8, 22000.0, 5, 'FULL_TIME', '2026-11-18', '2026-11-25', 'EXPIRED', NULL, 'First offer expired prior to revised start date agreement.');

-- Notifications (40)
INSERT INTO `Notifications` (`user_id`, `template_id`, `notification_title`, `notification_body`, `notification_type`, `created_at`, `read_at`, `delivery_status`) VALUES
  (31, 1, 'Application Update #1', 'Automated notification #1 regarding your recent application activity on Job Portal.', 'APPLICATION', DATE_SUB(NOW(), INTERVAL 2 DAY), NULL, 'SENT'),
  (32, 2, 'Interview Update #2', 'Automated notification #2 regarding your recent interview activity on Job Portal.', 'INTERVIEW', DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_SUB(NOW(), INTERVAL 3 DAY), 'SENT'),
  (33, 3, 'Offer Update #3', 'Automated notification #3 regarding your recent offer activity on Job Portal.', 'OFFER', DATE_SUB(NOW(), INTERVAL 4 DAY), NULL, 'PENDING'),
  (34, 4, 'Subscription Update #4', 'Automated notification #4 regarding your recent subscription activity on Job Portal.', 'SUBSCRIPTION', DATE_SUB(NOW(), INTERVAL 5 DAY), NULL, 'FAILED'),
  (35, 5, 'Support Update #5', 'Automated notification #5 regarding your recent support activity on Job Portal.', 'SUPPORT', DATE_SUB(NOW(), INTERVAL 6 DAY), NULL, 'SENT'),
  (36, 6, 'System Update #6', 'Automated notification #6 regarding your recent system activity on Job Portal.', 'SYSTEM', DATE_SUB(NOW(), INTERVAL 7 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY), 'SENT'),
  (37, 7, 'Application Update #7', 'Automated notification #7 regarding your recent application activity on Job Portal.', 'APPLICATION', DATE_SUB(NOW(), INTERVAL 8 DAY), NULL, 'SENT'),
  (38, 8, 'Interview Update #8', 'Automated notification #8 regarding your recent interview activity on Job Portal.', 'INTERVIEW', DATE_SUB(NOW(), INTERVAL 9 DAY), NULL, 'PENDING'),
  (39, 9, 'Offer Update #9', 'Automated notification #9 regarding your recent offer activity on Job Portal.', 'OFFER', DATE_SUB(NOW(), INTERVAL 10 DAY), NULL, 'FAILED'),
  (40, 10, 'Subscription Update #10', 'Automated notification #10 regarding your recent subscription activity on Job Portal.', 'SUBSCRIPTION', DATE_SUB(NOW(), INTERVAL 11 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY), 'SENT'),
  (41, 11, 'Support Update #11', 'Automated notification #11 regarding your recent support activity on Job Portal.', 'SUPPORT', DATE_SUB(NOW(), INTERVAL 12 DAY), NULL, 'SENT'),
  (42, 12, 'System Update #12', 'Automated notification #12 regarding your recent system activity on Job Portal.', 'SYSTEM', DATE_SUB(NOW(), INTERVAL 13 DAY), DATE_SUB(NOW(), INTERVAL 3 DAY), 'SENT'),
  (43, 1, 'Application Update #13', 'Automated notification #13 regarding your recent application activity on Job Portal.', 'APPLICATION', DATE_SUB(NOW(), INTERVAL 14 DAY), NULL, 'PENDING'),
  (44, 2, 'Interview Update #14', 'Automated notification #14 regarding your recent interview activity on Job Portal.', 'INTERVIEW', DATE_SUB(NOW(), INTERVAL 15 DAY), NULL, 'FAILED'),
  (45, 3, 'Offer Update #15', 'Automated notification #15 regarding your recent offer activity on Job Portal.', 'OFFER', DATE_SUB(NOW(), INTERVAL 1 DAY), NULL, 'SENT'),
  (46, 4, 'Subscription Update #16', 'Automated notification #16 regarding your recent subscription activity on Job Portal.', 'SUBSCRIPTION', DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY), 'SENT'),
  (47, 5, 'Support Update #17', 'Automated notification #17 regarding your recent support activity on Job Portal.', 'SUPPORT', DATE_SUB(NOW(), INTERVAL 3 DAY), NULL, 'SENT'),
  (48, 6, 'System Update #18', 'Automated notification #18 regarding your recent system activity on Job Portal.', 'SYSTEM', DATE_SUB(NOW(), INTERVAL 4 DAY), NULL, 'PENDING'),
  (49, 7, 'Application Update #19', 'Automated notification #19 regarding your recent application activity on Job Portal.', 'APPLICATION', DATE_SUB(NOW(), INTERVAL 5 DAY), NULL, 'FAILED'),
  (50, 8, 'Interview Update #20', 'Automated notification #20 regarding your recent interview activity on Job Portal.', 'INTERVIEW', DATE_SUB(NOW(), INTERVAL 6 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY), 'SENT'),
  (51, 9, 'Offer Update #21', 'Automated notification #21 regarding your recent offer activity on Job Portal.', 'OFFER', DATE_SUB(NOW(), INTERVAL 7 DAY), NULL, 'SENT'),
  (52, 10, 'Subscription Update #22', 'Automated notification #22 regarding your recent subscription activity on Job Portal.', 'SUBSCRIPTION', DATE_SUB(NOW(), INTERVAL 8 DAY), DATE_SUB(NOW(), INTERVAL 3 DAY), 'SENT'),
  (53, 11, 'Support Update #23', 'Automated notification #23 regarding your recent support activity on Job Portal.', 'SUPPORT', DATE_SUB(NOW(), INTERVAL 9 DAY), NULL, 'PENDING'),
  (54, 12, 'System Update #24', 'Automated notification #24 regarding your recent system activity on Job Portal.', 'SYSTEM', DATE_SUB(NOW(), INTERVAL 10 DAY), NULL, 'FAILED'),
  (55, 1, 'Application Update #25', 'Automated notification #25 regarding your recent application activity on Job Portal.', 'APPLICATION', DATE_SUB(NOW(), INTERVAL 11 DAY), NULL, 'SENT'),
  (56, 2, 'Interview Update #26', 'Automated notification #26 regarding your recent interview activity on Job Portal.', 'INTERVIEW', DATE_SUB(NOW(), INTERVAL 12 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY), 'SENT'),
  (57, 3, 'Offer Update #27', 'Automated notification #27 regarding your recent offer activity on Job Portal.', 'OFFER', DATE_SUB(NOW(), INTERVAL 13 DAY), NULL, 'SENT'),
  (58, 4, 'Subscription Update #28', 'Automated notification #28 regarding your recent subscription activity on Job Portal.', 'SUBSCRIPTION', DATE_SUB(NOW(), INTERVAL 14 DAY), NULL, 'PENDING'),
  (59, 5, 'Support Update #29', 'Automated notification #29 regarding your recent support activity on Job Portal.', 'SUPPORT', DATE_SUB(NOW(), INTERVAL 15 DAY), NULL, 'FAILED'),
  (60, 6, 'System Update #30', 'Automated notification #30 regarding your recent system activity on Job Portal.', 'SYSTEM', DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY), 'SENT'),
  (6, 7, 'Application Update #31', 'Automated notification #31 regarding your recent application activity on Job Portal.', 'APPLICATION', DATE_SUB(NOW(), INTERVAL 2 DAY), NULL, 'SENT'),
  (7, 8, 'Interview Update #32', 'Automated notification #32 regarding your recent interview activity on Job Portal.', 'INTERVIEW', DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_SUB(NOW(), INTERVAL 3 DAY), 'SENT'),
  (8, 9, 'Offer Update #33', 'Automated notification #33 regarding your recent offer activity on Job Portal.', 'OFFER', DATE_SUB(NOW(), INTERVAL 4 DAY), NULL, 'PENDING'),
  (9, 10, 'Subscription Update #34', 'Automated notification #34 regarding your recent subscription activity on Job Portal.', 'SUBSCRIPTION', DATE_SUB(NOW(), INTERVAL 5 DAY), NULL, 'FAILED'),
  (10, 11, 'Support Update #35', 'Automated notification #35 regarding your recent support activity on Job Portal.', 'SUPPORT', DATE_SUB(NOW(), INTERVAL 6 DAY), NULL, 'SENT'),
  (11, 12, 'System Update #36', 'Automated notification #36 regarding your recent system activity on Job Portal.', 'SYSTEM', DATE_SUB(NOW(), INTERVAL 7 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY), 'SENT'),
  (12, 1, 'Application Update #37', 'Automated notification #37 regarding your recent application activity on Job Portal.', 'APPLICATION', DATE_SUB(NOW(), INTERVAL 8 DAY), NULL, 'SENT'),
  (13, 2, 'Interview Update #38', 'Automated notification #38 regarding your recent interview activity on Job Portal.', 'INTERVIEW', DATE_SUB(NOW(), INTERVAL 9 DAY), NULL, 'PENDING'),
  (14, 3, 'Offer Update #39', 'Automated notification #39 regarding your recent offer activity on Job Portal.', 'OFFER', DATE_SUB(NOW(), INTERVAL 10 DAY), NULL, 'FAILED'),
  (15, 4, 'Subscription Update #40', 'Automated notification #40 regarding your recent subscription activity on Job Portal.', 'SUBSCRIPTION', DATE_SUB(NOW(), INTERVAL 11 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY), 'SENT');

-- Support_Tickets (18)
INSERT INTO `Support_Tickets` (`user_id`, `assigned_to_user_id`, `payment_id`, `category`, `subject`, `priority`, `ticket_status`, `created_at`, `resolved_at`) VALUES
  (31, 3, 1, 'BILLING', 'Invoice PDF download for Seeker Pro', 'MEDIUM', 'RESOLVED', DATE_SUB(NOW(), INTERVAL 11 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY)),
  (6, 4, 12, 'BILLING', 'VAT receipt request for Employer Growth', 'HIGH', 'CLOSED', DATE_SUB(NOW(), INTERVAL 12 DAY), DATE_SUB(NOW(), INTERVAL 3 DAY)),
  (31, 5, 19, 'BILLING', 'Card payment declined during renewal', 'URGENT', 'IN_PROGRESS', DATE_SUB(NOW(), INTERVAL 13 DAY), NULL),
  (36, 3, 21, 'BILLING', 'Refund status inquiry for cancelled plan', 'HIGH', 'WAITING_USER', DATE_SUB(NOW(), INTERVAL 14 DAY), NULL),
  (38, 4, 22, 'BILLING', 'Failed wallet transaction retry', 'MEDIUM', 'OPEN', DATE_SUB(NOW(), INTERVAL 15 DAY), NULL),
  (8, 5, 14, 'BILLING', 'Upgrade from Growth to Enterprise plan', 'LOW', 'RESOLVED', DATE_SUB(NOW(), INTERVAL 16 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY)),
  (31, 3, NULL, 'ACCOUNT', 'Unable to update primary phone number', 'LOW', 'RESOLVED', DATE_SUB(NOW(), INTERVAL 17 DAY), DATE_SUB(NOW(), INTERVAL 3 DAY)),
  (35, 4, NULL, 'TECHNICAL', 'Resume PDF preview not loading on mobile', 'MEDIUM', 'IN_PROGRESS', DATE_SUB(NOW(), INTERVAL 18 DAY), NULL),
  (40, 5, NULL, 'ACCOUNT', 'Verification email not received', 'HIGH', 'WAITING_USER', DATE_SUB(NOW(), INTERVAL 19 DAY), NULL),
  (6, 3, NULL, 'TECHNICAL', 'Bulk shortlist export formatting issue', 'MEDIUM', 'RESOLVED', DATE_SUB(NOW(), INTERVAL 20 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY)),
  (8, 4, NULL, 'ACCOUNT', 'Add new branch office to company profile', 'LOW', 'CLOSED', DATE_SUB(NOW(), INTERVAL 21 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY)),
  (10, 5, NULL, 'TECHNICAL', 'Interview calendar invite timezone mismatch', 'HIGH', 'IN_PROGRESS', DATE_SUB(NOW(), INTERVAL 22 DAY), NULL),
  (25, NULL, NULL, 'OTHER', 'Agency verification badge guidelines', 'LOW', 'OPEN', DATE_SUB(NOW(), INTERVAL 23 DAY), NULL),
  (33, 3, NULL, 'TECHNICAL', 'Job alert email frequency settings', 'LOW', 'CLOSED', DATE_SUB(NOW(), INTERVAL 24 DAY), DATE_SUB(NOW(), INTERVAL 5 DAY)),
  (44, 4, NULL, 'ACCOUNT', 'Two-factor authentication recovery', 'URGENT', 'RESOLVED', DATE_SUB(NOW(), INTERVAL 25 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY)),
  (58, NULL, NULL, 'ACCOUNT', 'Reactivate pending verification account', 'MEDIUM', 'OPEN', DATE_SUB(NOW(), INTERVAL 26 DAY), NULL),
  (14, 5, NULL, 'OTHER', 'Company verification document review status', 'HIGH', 'IN_PROGRESS', DATE_SUB(NOW(), INTERVAL 27 DAY), NULL),
  (29, 3, NULL, 'OTHER', 'Freelance recruiter profile visibility', 'LOW', 'CLOSED', DATE_SUB(NOW(), INTERVAL 28 DAY), DATE_SUB(NOW(), INTERVAL 4 DAY));

-- Support_Ticket_Messages (40)
INSERT INTO `Support_Ticket_Messages` (`ticket_id`, `sender_user_id`, `message_body`, `is_internal_note`, `sent_at`) VALUES
  (1, 31, 'Hello support team, I need assistance regarding: Invoice PDF download for Seeker Pro.', 0, DATE_SUB(NOW(), INTERVAL 11 DAY)),
  (1, 3, 'Thanks for reaching out. We have reviewed your billing request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 9 DAY)),
  (1, 3, 'Internal check: verified payment ledger and subscription status in admin console.', 1, DATE_SUB(NOW(), INTERVAL 10 DAY)),
  (2, 6, 'Hello support team, I need assistance regarding: VAT receipt request for Employer Growth.', 0, DATE_SUB(NOW(), INTERVAL 12 DAY)),
  (2, 4, 'Thanks for reaching out. We have reviewed your billing request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 10 DAY)),
  (2, 4, 'Internal check: verified payment ledger and subscription status in admin console.', 1, DATE_SUB(NOW(), INTERVAL 11 DAY)),
  (3, 31, 'Hello support team, I need assistance regarding: Card payment declined during renewal.', 0, DATE_SUB(NOW(), INTERVAL 13 DAY)),
  (3, 5, 'Thanks for reaching out. We have reviewed your billing request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 11 DAY)),
  (3, 5, 'Internal check: verified payment ledger and subscription status in admin console.', 1, DATE_SUB(NOW(), INTERVAL 12 DAY)),
  (4, 36, 'Hello support team, I need assistance regarding: Refund status inquiry for cancelled plan.', 0, DATE_SUB(NOW(), INTERVAL 14 DAY)),
  (4, 3, 'Thanks for reaching out. We have reviewed your billing request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 12 DAY)),
  (4, 3, 'Internal check: verified payment ledger and subscription status in admin console.', 1, DATE_SUB(NOW(), INTERVAL 13 DAY)),
  (5, 38, 'Hello support team, I need assistance regarding: Failed wallet transaction retry.', 0, DATE_SUB(NOW(), INTERVAL 15 DAY)),
  (5, 4, 'Thanks for reaching out. We have reviewed your billing request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 13 DAY)),
  (6, 8, 'Hello support team, I need assistance regarding: Upgrade from Growth to Enterprise plan.', 0, DATE_SUB(NOW(), INTERVAL 16 DAY)),
  (6, 5, 'Thanks for reaching out. We have reviewed your billing request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 14 DAY)),
  (7, 31, 'Hello support team, I need assistance regarding: Unable to update primary phone number.', 0, DATE_SUB(NOW(), INTERVAL 17 DAY)),
  (7, 3, 'Thanks for reaching out. We have reviewed your account request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 15 DAY)),
  (8, 35, 'Hello support team, I need assistance regarding: Resume PDF preview not loading on mobile.', 0, DATE_SUB(NOW(), INTERVAL 18 DAY)),
  (8, 4, 'Thanks for reaching out. We have reviewed your technical request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 16 DAY)),
  (9, 40, 'Hello support team, I need assistance regarding: Verification email not received.', 0, DATE_SUB(NOW(), INTERVAL 19 DAY)),
  (9, 5, 'Thanks for reaching out. We have reviewed your account request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 17 DAY)),
  (10, 6, 'Hello support team, I need assistance regarding: Bulk shortlist export formatting issue.', 0, DATE_SUB(NOW(), INTERVAL 20 DAY)),
  (10, 3, 'Thanks for reaching out. We have reviewed your technical request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 18 DAY)),
  (11, 8, 'Hello support team, I need assistance regarding: Add new branch office to company profile.', 0, DATE_SUB(NOW(), INTERVAL 21 DAY)),
  (11, 4, 'Thanks for reaching out. We have reviewed your account request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 19 DAY)),
  (12, 10, 'Hello support team, I need assistance regarding: Interview calendar invite timezone mismatch.', 0, DATE_SUB(NOW(), INTERVAL 22 DAY)),
  (12, 5, 'Thanks for reaching out. We have reviewed your technical request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 20 DAY)),
  (13, 25, 'Hello support team, I need assistance regarding: Agency verification badge guidelines.', 0, DATE_SUB(NOW(), INTERVAL 23 DAY)),
  (13, 3, 'Thanks for reaching out. We have reviewed your other request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 21 DAY)),
  (14, 33, 'Hello support team, I need assistance regarding: Job alert email frequency settings.', 0, DATE_SUB(NOW(), INTERVAL 24 DAY)),
  (14, 3, 'Thanks for reaching out. We have reviewed your technical request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 22 DAY)),
  (15, 44, 'Hello support team, I need assistance regarding: Two-factor authentication recovery.', 0, DATE_SUB(NOW(), INTERVAL 25 DAY)),
  (15, 4, 'Thanks for reaching out. We have reviewed your account request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 23 DAY)),
  (16, 58, 'Hello support team, I need assistance regarding: Reactivate pending verification account.', 0, DATE_SUB(NOW(), INTERVAL 26 DAY)),
  (16, 3, 'Thanks for reaching out. We have reviewed your account request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 24 DAY)),
  (17, 14, 'Hello support team, I need assistance regarding: Company verification document review status.', 0, DATE_SUB(NOW(), INTERVAL 27 DAY)),
  (17, 5, 'Thanks for reaching out. We have reviewed your other request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 25 DAY)),
  (18, 29, 'Hello support team, I need assistance regarding: Freelance recruiter profile visibility.', 0, DATE_SUB(NOW(), INTERVAL 28 DAY)),
  (18, 3, 'Thanks for reaching out. We have reviewed your other request and updated your account accordingly.', 0, DATE_SUB(NOW(), INTERVAL 26 DAY));