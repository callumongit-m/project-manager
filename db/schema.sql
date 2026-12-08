-- Schema for the Project Manager app (extends the provided content 'aproject.sql'):
-- same `users` and `projects` tables, plus constraints, indexes and a sessions table).

CREATE TABLE IF NOT EXISTS users (
  uid        INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username   VARCHAR(30)  NOT NULL,
  password   VARCHAR(255) NOT NULL,           -- bcrypt hash, never plaintext
  email      VARCHAR(254) NOT NULL,
  PRIMARY KEY (uid),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS projects (
  pid               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title             VARCHAR(100) NOT NULL,
  start_date        DATE         NOT NULL,
  end_date          DATE         NOT NULL,
  short_description VARCHAR(500) NOT NULL,
  phase             ENUM('design','development','testing','deployment','complete') NOT NULL,
  uid               INT UNSIGNED NOT NULL,
  PRIMARY KEY (pid),
  KEY idx_projects_start_date (start_date),
  KEY idx_projects_title (title),
  KEY idx_projects_uid (uid),
  CONSTRAINT fk_projects_user FOREIGN KEY (uid) REFERENCES users (uid) ON DELETE CASCADE,
  CONSTRAINT chk_projects_dates CHECK (end_date >= start_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- session storage (layout required by express-mysql-session).
CREATE TABLE IF NOT EXISTS sessions (
  session_id VARCHAR(128) NOT NULL,
  expires    INT UNSIGNED NOT NULL,
  data       MEDIUMTEXT,
  PRIMARY KEY (session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
