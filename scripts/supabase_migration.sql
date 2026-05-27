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
  fen text NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  pgn text NOT NULL DEFAULT '',
  white_player_id uuid NOT NULL REFERENCES players (id),
  black_player_id uuid NOT NULL REFERENCES players (id),
  status text NOT NULL DEFAULT 'active',
  winner_id uuid REFERENCES players (id),
  result text,
  turn text NOT NULL DEFAULT 'w',
  updated_at timestamptz NOT NULL DEFAULT now()
);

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

CREATE INDEX IF NOT EXISTS idx_game_sessions_type_status ON game_sessions (game_type, status);
CREATE INDEX IF NOT EXISTS idx_chess_moves_session ON chess_moves (session_id, move_number);
CREATE INDEX IF NOT EXISTS idx_player_stats_player ON player_stats (player_id, game_type);

INSERT INTO players (slug, display_name)
VALUES ('ansh', 'Ansh'), ('anisha', 'Anisha')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO player_stats (player_id, game_type)
SELECT p.id, 'chess'
FROM players p
WHERE p.slug IN ('ansh', 'anisha')
ON CONFLICT (player_id, game_type) DO NOTHING;
