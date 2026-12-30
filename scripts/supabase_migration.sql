-- Chess With Girlfriend — run in Supabase SQL Editor

CREATE TABLE IF NOT EXISTS players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  display_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS game_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_type text NOT NULL DEFAULT 'chess',
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE TABLE IF NOT EXISTS chess_games (
  session_id uuid PRIMARY KEY REFERENCES game_sessions (id) ON DELETE CASCADE,
  title text,
  starting_fen text NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  is_chess960 boolean NOT NULL DEFAULT false,
  creator_id uuid REFERENCES players (id),
  fen text NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  pgn text NOT NULL DEFAULT '',
  white_player_id uuid NOT NULL REFERENCES players (id),
  black_player_id uuid NOT NULL REFERENCES players (id),
  status text NOT NULL DEFAULT 'active',
  winner_id uuid REFERENCES players (id),
  result text,
  turn text NOT NULL DEFAULT 'w',
  time_control text,
  initial_time_ms int,
  increment_ms int,
  white_time_ms int,
  black_time_ms int,
  turn_started_at timestamptz,
  clock_paused boolean NOT NULL DEFAULT false,
  clock_paused_by uuid REFERENCES players (id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Upgrade existing chess_games tables safely (idempotent)
ALTER TABLE chess_games ADD COLUMN IF NOT EXISTS title text;
ALTER TABLE chess_games ADD COLUMN IF NOT EXISTS starting_fen text NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
ALTER TABLE chess_games ADD COLUMN IF NOT EXISTS is_chess960 boolean NOT NULL DEFAULT false;
ALTER TABLE chess_games ADD COLUMN IF NOT EXISTS creator_id uuid REFERENCES players (id);
ALTER TABLE chess_games ADD COLUMN IF NOT EXISTS time_control text;
ALTER TABLE chess_games ADD COLUMN IF NOT EXISTS initial_time_ms int;
ALTER TABLE chess_games ADD COLUMN IF NOT EXISTS increment_ms int;
ALTER TABLE chess_games ADD COLUMN IF NOT EXISTS white_time_ms int;
ALTER TABLE chess_games ADD COLUMN IF NOT EXISTS black_time_ms int;
ALTER TABLE chess_games ADD COLUMN IF NOT EXISTS turn_started_at timestamptz;
ALTER TABLE chess_games ADD COLUMN IF NOT EXISTS clock_paused boolean NOT NULL DEFAULT false;
ALTER TABLE chess_games ADD COLUMN IF NOT EXISTS clock_paused_by uuid REFERENCES players (id);

CREATE TABLE IF NOT EXISTS chess_moves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES game_sessions (id) ON DELETE CASCADE,
  move_number int NOT NULL,
  player_id uuid NOT NULL REFERENCES players (id),
  san text NOT NULL,
  fen_after text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS player_stats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  game_type text NOT NULL DEFAULT 'chess',
  wins int NOT NULL DEFAULT 0,
  losses int NOT NULL DEFAULT 0,
  draws int NOT NULL DEFAULT 0,
  current_streak int NOT NULL DEFAULT 0,
  best_streak int NOT NULL DEFAULT 0,
  total_moves int NOT NULL DEFAULT 0,
  takebacks_used int NOT NULL DEFAULT 0,
  extras jsonb NOT NULL DEFAULT '{}',
  UNIQUE (player_id, game_type)
);

CREATE TABLE IF NOT EXISTS dev_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content text NOT NULL,
  category text NOT NULL DEFAULT 'reminder',
  author_slug text NOT NULL DEFAULT 'ansh',
  done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE dev_notes ADD COLUMN IF NOT EXISTS author_slug text NOT NULL DEFAULT 'ansh';

CREATE INDEX IF NOT EXISTS idx_game_sessions_type_status ON game_sessions (game_type, status);
CREATE INDEX IF NOT EXISTS idx_chess_moves_session ON chess_moves (session_id, move_number);
CREATE INDEX IF NOT EXISTS idx_player_stats_player ON player_stats (player_id, game_type);
CREATE INDEX IF NOT EXISTS idx_dev_notes_done_created ON dev_notes (done, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dev_notes_author_created ON dev_notes (author_slug, created_at DESC);

INSERT INTO players (slug, display_name)
VALUES ('ansh', 'Ansh'), ('anisha', 'Anisha')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO player_stats (player_id, game_type)
SELECT p.id, 'chess'
FROM players p
WHERE p.slug IN ('ansh', 'anisha')
ON CONFLICT (player_id, game_type) DO NOTHING;

-- Daily Intellectual Read (Phase 1)
CREATE TABLE IF NOT EXISTS article_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  feed_url text NOT NULL,
  source_type text NOT NULL DEFAULT 'rss',
  paywall_status text NOT NULL DEFAULT 'free',
  length_tier text NOT NULL DEFAULT 'medium',
  default_topics text[] NOT NULL DEFAULT '{}',
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reading_interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL UNIQUE,
  weight double precision NOT NULL DEFAULT 1.0,
  added_by_slug text NOT NULL DEFAULT 'system',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS article_candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url text NOT NULL UNIQUE,
  title text NOT NULL,
  author text,
  source_name text NOT NULL,
  published_at timestamptz,
  excerpt text,
  image_url text,
  read_time_mins int,
  matched_topics text[] NOT NULL DEFAULT '{}',
  paywall_flag boolean NOT NULL DEFAULT false,
  curation_score double precision,
  ingested_at timestamptz NOT NULL DEFAULT now(),
  used_in_daily boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS daily_reads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  read_date date NOT NULL UNIQUE,
  article_id uuid NOT NULL REFERENCES article_candidates (id) ON DELETE RESTRICT,
  why_picked text,
  discussion_prompts jsonb NOT NULL DEFAULT '[]'::jsonb,
  runner_up_ids uuid[] NOT NULL DEFAULT '{}',
  runner_ups_data jsonb NOT NULL DEFAULT '[]'::jsonb,
  swapped_count int NOT NULL DEFAULT 0,
  picked_by text NOT NULL DEFAULT 'curator',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS daily_read_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  daily_read_id uuid NOT NULL REFERENCES daily_reads (id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  rating smallint CHECK (rating IN (-1, 0, 1)),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (daily_read_id, player_id)
);

CREATE TABLE IF NOT EXISTS reading_preferences (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  timezone text NOT NULL DEFAULT 'America/Los_Angeles',
  weekend_longform boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_article_candidates_unused_pub
  ON article_candidates (used_in_daily, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_article_candidates_unused_ingested
  ON article_candidates (used_in_daily, ingested_at);
CREATE INDEX IF NOT EXISTS idx_daily_reads_date
  ON daily_reads (read_date DESC);

INSERT INTO reading_preferences (id, timezone, weekend_longform)
VALUES (1, 'America/Los_Angeles', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO reading_interests (topic, weight, added_by_slug)
VALUES
  ('Gen Z & social shifts', 1.4, 'system'),
  ('Modern dating & relationships', 1.3, 'system'),
  ('Nightlife, drinking & third places', 1.3, 'system'),
  ('Economics of everyday life', 1.2, 'system'),
  ('Education, teaching & work', 1.3, 'system'),
  ('Psychology & modern culture', 1.1, 'system')
ON CONFLICT (topic) DO NOTHING;
