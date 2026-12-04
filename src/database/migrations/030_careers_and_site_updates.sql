
ALTER TABLE users ADD COLUMN IF NOT EXISTS career_verified_at timestamptz;

CREATE TABLE IF NOT EXISTS careers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug varchar(120) NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title varchar(180) NOT NULL,
  department varchar(100) NOT NULL,
  employment_type varchar(24) NOT NULL CHECK (employment_type IN ('full_time','part_time','contract','internship')),
  work_mode varchar(20) NOT NULL CHECK (work_mode IN ('remote','hybrid','on_site')),
  location varchar(160) NOT NULL,
  seniority varchar(40) NOT NULL,
  summary varchar(500) NOT NULL,
  description text NOT NULL,
  responsibilities text NOT NULL DEFAULT '',
  requirements text NOT NULL DEFAULT '',
  benefits text NOT NULL DEFAULT '',
  status varchar(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','closed')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS careers_public_idx ON careers (published_at DESC, id) WHERE status = 'published';

CREATE TABLE IF NOT EXISTS career_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES careers(id) ON DELETE RESTRICT,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  full_name varchar(180),
  email varchar(254),
  phone varchar(40),
  location varchar(160),
  linkedin_url text,
  portfolio_url text,
  github_url text,
  resume_url text,
  cover_letter text,
  experience text,
  privacy_notice_version varchar(40) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decision_email_sent_at timestamptz,
  anonymized_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS career_applications_user_job_uq
  ON career_applications(job_id, user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS career_applications_admin_idx
  ON career_applications(status, submitted_at DESC);

CREATE TABLE IF NOT EXISTS site_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug varchar(180) NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  version varchar(40) NOT NULL DEFAULT '',
  title varchar(180) NOT NULL,
  category varchar(24) NOT NULL CHECK (category IN ('added','changed','fixed','security','announcement')),
  summary varchar(500) NOT NULL DEFAULT '',
  body text NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS site_updates_public_idx ON site_updates (published_at DESC, id) WHERE status = 'published';
