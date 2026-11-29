CREATE TABLE IF NOT EXISTS participants (
  telegram_id BIGINT PRIMARY KEY,
  username TEXT,
  first_name TEXT,
  last_name TEXT,
  current_episode INTEGER NOT NULL DEFAULT 1 CHECK (current_episode BETWEEN 1 AND 24),
  current_route TEXT CHECK (current_route IN ('key', 'mushroom', 'bottle') OR current_route IS NULL),
  route_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  choices JSONB NOT NULL DEFAULT '{}'::jsonb,
  story_flags JSONB NOT NULL DEFAULT '{}'::jsonb,
  completed_tasks JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS submissions (
  id BIGSERIAL PRIMARY KEY,
  telegram_id BIGINT NOT NULL REFERENCES participants(telegram_id) ON DELETE CASCADE,
  task_no INTEGER NOT NULL CHECK (task_no BETWEEN 1 AND 12),
  note TEXT,
  image_url TEXT,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'approved', 'needs_revision')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (telegram_id, task_no)
);

CREATE INDEX IF NOT EXISTS submissions_status_idx ON submissions(status);
