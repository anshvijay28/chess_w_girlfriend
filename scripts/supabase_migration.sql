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
  session_id uuid PRIMARY KEY CONSTRAINT tango_games_session_id_fkey REFERENCES game_sessions (id) ON DELETE CASCADE,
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

-- ============================================================================
-- LinkedIn Tango 6x6 Versus & Solo Mode
-- ============================================================================

CREATE TABLE IF NOT EXISTS tango_games (
  session_id uuid PRIMARY KEY CONSTRAINT tango_games_session_id_fkey REFERENCES game_sessions (id) ON DELETE CASCADE,
  title text,
  mode text NOT NULL DEFAULT 'versus' CHECK (mode IN ('versus', 'solo')),
  difficulty text NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  status text NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'countdown', 'active', 'settling', 'finished', 'abandoned')),
  version int NOT NULL DEFAULT 1,
  seed text,
  puzzle jsonb NOT NULL,
  solution text NOT NULL,
  player1_id uuid NOT NULL REFERENCES players (id),
  player2_id uuid REFERENCES players (id),
  countdown_ms int NOT NULL DEFAULT 4000,
  starts_at timestamptz,
  actual_started_at timestamptz,
  settle_at timestamptz,
  finished_at timestamptz,
  p1_ready boolean NOT NULL DEFAULT false,
  p2_ready boolean NOT NULL DEFAULT false,
  p1_ready_at timestamptz,
  p2_ready_at timestamptz,
  p1_last_seen_at timestamptz,
  p2_last_seen_at timestamptz,
  p1_board_fetched_at timestamptz,
  p2_board_fetched_at timestamptz,
  p1_filled_count smallint NOT NULL DEFAULT 0,
  p2_filled_count smallint NOT NULL DEFAULT 0,
  p1_finished_at timestamptz,
  p2_finished_at timestamptz,
  p1_elapsed_ms int,
  p2_elapsed_ms int,
  p1_client_elapsed_ms int,
  p2_client_elapsed_ms int,
  p1_server_elapsed_ms int,
  p2_server_elapsed_ms int,
  p1_timing_source text CHECK (p1_timing_source IN ('client_verified', 'server_clamped')),
  p2_timing_source text CHECK (p2_timing_source IN ('client_verified', 'server_clamped')),
  p1_forfeited boolean NOT NULL DEFAULT false,
  p2_forfeited boolean NOT NULL DEFAULT false,
  winner_id uuid REFERENCES players (id),
  result text CHECK (result IN ('p1_win', 'p2_win', 'draw', 'solo_complete', 'abandoned')),
  margin_ms int,
  stats_recorded boolean NOT NULL DEFAULT false,
  rematch_session_id uuid REFERENCES game_sessions (id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tango_games_status_updated
  ON tango_games (status, updated_at DESC);

INSERT INTO player_stats (player_id, game_type)
SELECT p.id, 'tango'
FROM players p
WHERE p.slug IN ('ansh', 'anisha')
ON CONFLICT (player_id, game_type) DO NOTHING;

-- Helper: update a player's personal Tango solve time stats (best_time_ms / total_solves / avg_time_ms)
CREATE OR REPLACE FUNCTION _tango_record_player_solve_time(
  p_player_id uuid,
  p_elapsed_ms int
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_extras jsonb;
  v_best int;
  v_solves int;
  v_total_ms bigint;
  v_new_best int;
  v_new_solves int;
  v_new_total_ms bigint;
BEGIN
  IF p_player_id IS NULL OR p_elapsed_ms IS NULL OR p_elapsed_ms <= 0 THEN
    RETURN;
  END IF;

  INSERT INTO player_stats (player_id, game_type)
  VALUES (p_player_id, 'tango')
  ON CONFLICT (player_id, game_type) DO NOTHING;

  SELECT extras INTO v_extras
  FROM player_stats
  WHERE player_id = p_player_id AND game_type = 'tango'
  FOR UPDATE;

  v_extras := COALESCE(v_extras, '{}'::jsonb);
  v_best := NULLIF(v_extras ->> 'best_time_ms', '')::int;
  v_solves := COALESCE(NULLIF(v_extras ->> 'total_solves', '')::int, 0);
  v_total_ms := COALESCE(NULLIF(v_extras ->> 'total_solve_ms', '')::bigint, 0);

  v_new_best := CASE WHEN v_best IS NULL THEN p_elapsed_ms ELSE LEAST(v_best, p_elapsed_ms) END;
  v_new_solves := v_solves + 1;
  v_new_total_ms := v_total_ms + p_elapsed_ms;

  UPDATE player_stats
  SET extras = v_extras || jsonb_build_object(
    'best_time_ms', v_new_best,
    'total_solves', v_new_solves,
    'total_solve_ms', v_new_total_ms,
    'avg_time_ms', round(v_new_total_ms::numeric / v_new_solves)::int
  )
  WHERE player_id = p_player_id AND game_type = 'tango';
END;
$$;

-- Internal helper: finalize an already FOR-UPDATE-locked tango_games row and update player_stats exactly once.
CREATE OR REPLACE FUNCTION _tango_finalize_locked(p_session_id uuid)
RETURNS tango_games
LANGUAGE plpgsql
AS $$
DECLARE
  v_game tango_games%ROWTYPE;
  v_now timestamptz := clock_timestamp();
  v_winner_id uuid := NULL;
  v_loser_id uuid := NULL;
  v_result text := NULL;
  v_margin_ms int := NULL;
  v_p1_finished boolean;
  v_p2_finished boolean;
  v_lock_first uuid;
  v_lock_second uuid;
  v_winner_stats player_stats%ROWTYPE;
  v_loser_stats player_stats%ROWTYPE;
  v_new_streak int;
BEGIN
  SELECT * INTO v_game
  FROM tango_games
  WHERE session_id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match not found';
  END IF;

  IF v_game.status IN ('finished', 'abandoned') THEN
    RETURN v_game;
  END IF;

  v_p1_finished := (v_game.p1_finished_at IS NOT NULL AND NOT v_game.p1_forfeited);
  v_p2_finished := (v_game.p2_finished_at IS NOT NULL AND NOT v_game.p2_forfeited);

  IF v_game.mode = 'solo' THEN
    IF v_p1_finished THEN
      v_result := 'solo_complete';
      v_winner_id := v_game.player1_id;
    ELSE
      v_result := 'abandoned';
      v_winner_id := NULL;
    END IF;
  ELSE
    IF v_p1_finished AND v_p2_finished THEN
      IF v_game.p1_elapsed_ms < v_game.p2_elapsed_ms THEN
        v_winner_id := v_game.player1_id;
        v_loser_id := v_game.player2_id;
        v_result := 'p1_win';
        v_margin_ms := v_game.p2_elapsed_ms - v_game.p1_elapsed_ms;
      ELSIF v_game.p2_elapsed_ms < v_game.p1_elapsed_ms THEN
        v_winner_id := v_game.player2_id;
        v_loser_id := v_game.player1_id;
        v_result := 'p2_win';
        v_margin_ms := v_game.p1_elapsed_ms - v_game.p2_elapsed_ms;
      ELSE
        v_winner_id := NULL;
        v_result := 'draw';
        v_margin_ms := 0;
      END IF;
    ELSIF v_p1_finished THEN
      v_winner_id := v_game.player1_id;
      v_loser_id := v_game.player2_id;
      v_result := 'p1_win';
    ELSIF v_p2_finished THEN
      v_winner_id := v_game.player2_id;
      v_loser_id := v_game.player1_id;
      v_result := 'p2_win';
    ELSIF v_game.p1_forfeited AND NOT v_game.p2_forfeited THEN
      v_winner_id := v_game.player2_id;
      v_loser_id := v_game.player1_id;
      v_result := 'p2_win';
    ELSIF v_game.p2_forfeited AND NOT v_game.p1_forfeited THEN
      v_winner_id := v_game.player1_id;
      v_loser_id := v_game.player2_id;
      v_result := 'p1_win';
    ELSE
      v_winner_id := NULL;
      v_result := 'abandoned';
    END IF;
  END IF;

  -- Record H2H player_stats strictly once for ranked versus outcomes
  IF v_game.mode = 'versus'
     AND NOT v_game.stats_recorded
     AND v_result IN ('p1_win', 'p2_win', 'draw')
     AND v_game.player2_id IS NOT NULL THEN

    INSERT INTO player_stats (player_id, game_type)
    VALUES (v_game.player1_id, 'tango'), (v_game.player2_id, 'tango')
    ON CONFLICT (player_id, game_type) DO NOTHING;

    -- Lock both player_stats rows in deterministic UUID order to prevent deadlocks
    IF v_game.player1_id < v_game.player2_id THEN
      v_lock_first := v_game.player1_id;
      v_lock_second := v_game.player2_id;
    ELSE
      v_lock_first := v_game.player2_id;
      v_lock_second := v_game.player1_id;
    END IF;

    PERFORM 1 FROM player_stats WHERE player_id = v_lock_first AND game_type = 'tango' FOR UPDATE;
    PERFORM 1 FROM player_stats WHERE player_id = v_lock_second AND game_type = 'tango' FOR UPDATE;

    IF v_result = 'draw' THEN
      UPDATE player_stats
      SET draws = draws + 1,
          current_streak = 0
      WHERE player_id IN (v_game.player1_id, v_game.player2_id)
        AND game_type = 'tango';
    ELSE
      SELECT * INTO v_winner_stats
      FROM player_stats
      WHERE player_id = v_winner_id AND game_type = 'tango';

      v_new_streak := CASE
        WHEN v_winner_stats.current_streak >= 0 THEN v_winner_stats.current_streak + 1
        ELSE 1
      END;

      UPDATE player_stats
      SET wins = wins + 1,
          current_streak = v_new_streak,
          best_streak = GREATEST(best_streak, v_new_streak),
          extras = COALESCE(extras, '{}'::jsonb) || jsonb_build_object('last_win_at', v_now)
      WHERE id = v_winner_stats.id;

      SELECT * INTO v_loser_stats
      FROM player_stats
      WHERE player_id = v_loser_id AND game_type = 'tango';

      UPDATE player_stats
      SET losses = losses + 1,
          current_streak = CASE
            WHEN current_streak <= 0 THEN current_streak - 1
            ELSE -1
          END
      WHERE id = v_loser_stats.id;
    END IF;

    IF v_p1_finished THEN
      PERFORM _tango_record_player_solve_time(v_game.player1_id, v_game.p1_elapsed_ms);
    END IF;
    IF v_p2_finished THEN
      PERFORM _tango_record_player_solve_time(v_game.player2_id, v_game.p2_elapsed_ms);
    END IF;
  END IF;

  UPDATE tango_games
  SET status = CASE WHEN v_result = 'abandoned' THEN 'abandoned' ELSE 'finished' END,
      winner_id = v_winner_id,
      result = v_result,
      margin_ms = v_margin_ms,
      stats_recorded = CASE
        WHEN v_game.mode = 'versus' AND v_result IN ('p1_win', 'p2_win', 'draw') THEN true
        ELSE stats_recorded
      END,
      finished_at = COALESCE(finished_at, v_now),
      version = version + 1,
      updated_at = v_now
  WHERE session_id = p_session_id
  RETURNING * INTO v_game;

  UPDATE game_sessions
  SET status = CASE WHEN v_result = 'abandoned' THEN 'abandoned' ELSE 'finished' END,
      finished_at = COALESCE(finished_at, v_now)
  WHERE id = p_session_id;

  RETURN v_game;
END;
$$;

-- RPC 1: Atomic ready-up & countdown transition
CREATE OR REPLACE FUNCTION rpc_tango_set_ready(
  p_session_id uuid,
  p_player_id uuid,
  p_ready boolean,
  p_countdown_ms int DEFAULT 4000
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_game tango_games%ROWTYPE;
  v_now timestamptz := clock_timestamp();
  v_is_p1 boolean;
  v_p1_ready boolean;
  v_p2_ready boolean;
BEGIN
  SELECT * INTO v_game
  FROM tango_games
  WHERE session_id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;

  IF p_player_id = v_game.player1_id THEN
    v_is_p1 := true;
  ELSIF p_player_id = v_game.player2_id THEN
    v_is_p1 := false;
  ELSE
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;

  -- Idempotent if already past waiting
  IF v_game.status <> 'waiting' THEN
    RETURN jsonb_build_object(
      'ok', true,
      'server_now_ms', floor(extract(epoch FROM v_now) * 1000)::bigint,
      'match', to_jsonb(v_game)
    );
  END IF;

  v_p1_ready := CASE WHEN v_is_p1 THEN p_ready ELSE v_game.p1_ready END;
  v_p2_ready := CASE WHEN NOT v_is_p1 THEN p_ready ELSE v_game.p2_ready END;

  IF v_game.mode = 'versus' AND v_p1_ready AND v_p2_ready THEN
    UPDATE tango_games
    SET p1_ready = true,
        p2_ready = true,
        p1_ready_at = CASE WHEN v_is_p1 THEN v_now ELSE COALESCE(p1_ready_at, v_now) END,
        p2_ready_at = CASE WHEN NOT v_is_p1 THEN v_now ELSE COALESCE(p2_ready_at, v_now) END,
        p1_last_seen_at = CASE WHEN v_is_p1 THEN v_now ELSE p1_last_seen_at END,
        p2_last_seen_at = CASE WHEN NOT v_is_p1 THEN v_now ELSE p2_last_seen_at END,
        status = 'countdown',
        countdown_ms = p_countdown_ms,
        starts_at = v_now + make_interval(secs => (p_countdown_ms / 1000.0)::double precision),
        version = version + 1,
        updated_at = v_now
    WHERE session_id = p_session_id
    RETURNING * INTO v_game;
  ELSE
    UPDATE tango_games
    SET p1_ready = v_p1_ready,
        p2_ready = v_p2_ready,
        p1_ready_at = CASE WHEN v_is_p1 THEN (CASE WHEN p_ready THEN v_now ELSE NULL END) ELSE p1_ready_at END,
        p2_ready_at = CASE WHEN NOT v_is_p1 THEN (CASE WHEN p_ready THEN v_now ELSE NULL END) ELSE p2_ready_at END,
        p1_last_seen_at = CASE WHEN v_is_p1 THEN v_now ELSE p1_last_seen_at END,
        p2_last_seen_at = CASE WHEN NOT v_is_p1 THEN v_now ELSE p2_last_seen_at END,
        version = version + 1,
        updated_at = v_now
    WHERE session_id = p_session_id
    RETURNING * INTO v_game;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'server_now_ms', floor(extract(epoch FROM v_now) * 1000)::bigint,
    'match', to_jsonb(v_game)
  );
END;
$$;

-- RPC 2: Atomic T=0 board reveal & immutable per-player board_fetched_at stamp
CREATE OR REPLACE FUNCTION rpc_tango_reveal_board(
  p_session_id uuid,
  p_player_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_game tango_games%ROWTYPE;
  v_now timestamptz := clock_timestamp();
  v_is_p1 boolean;
  v_remaining_ms int;
  v_fetched_at timestamptz;
BEGIN
  SELECT * INTO v_game
  FROM tango_games
  WHERE session_id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;

  IF p_player_id = v_game.player1_id THEN
    v_is_p1 := true;
  ELSIF p_player_id = v_game.player2_id THEN
    v_is_p1 := false;
  ELSE
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;

  IF v_game.status = 'waiting' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_started');
  END IF;

  IF v_game.status = 'abandoned' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'abandoned');
  END IF;

  -- Strictly withhold board while server clock < starts_at
  IF v_game.status = 'countdown' AND v_game.starts_at IS NOT NULL AND v_now < v_game.starts_at THEN
    v_remaining_ms := GREATEST(1, ceil(extract(epoch FROM (v_game.starts_at - v_now)) * 1000)::int);
    RETURN jsonb_build_object(
      'ok', true,
      'revealed', false,
      'retry_after_ms', v_remaining_ms,
      'server_now_ms', floor(extract(epoch FROM v_now) * 1000)::bigint,
      'board_fetched_at_ms', NULL,
      'match', to_jsonb(v_game)
    );
  END IF;

  -- Transition countdown -> active and stamp board_fetched_at at most once
  UPDATE tango_games
  SET status = CASE WHEN status = 'countdown' THEN 'active' ELSE status END,
      actual_started_at = CASE WHEN status = 'countdown' THEN COALESCE(actual_started_at, v_now) ELSE actual_started_at END,
      p1_board_fetched_at = CASE WHEN v_is_p1 THEN COALESCE(p1_board_fetched_at, v_now) ELSE p1_board_fetched_at END,
      p2_board_fetched_at = CASE WHEN NOT v_is_p1 THEN COALESCE(p2_board_fetched_at, v_now) ELSE p2_board_fetched_at END,
      p1_last_seen_at = CASE WHEN v_is_p1 THEN v_now ELSE p1_last_seen_at END,
      p2_last_seen_at = CASE WHEN NOT v_is_p1 THEN v_now ELSE p2_last_seen_at END,
      version = CASE WHEN status = 'countdown' THEN version + 1 ELSE version END,
      updated_at = v_now
  WHERE session_id = p_session_id
  RETURNING * INTO v_game;

  v_fetched_at := CASE WHEN v_is_p1 THEN v_game.p1_board_fetched_at ELSE v_game.p2_board_fetched_at END;

  RETURN jsonb_build_object(
    'ok', true,
    'revealed', true,
    'retry_after_ms', NULL,
    'server_now_ms', floor(extract(epoch FROM v_now) * 1000)::bigint,
    'board_fetched_at_ms', floor(extract(epoch FROM v_fetched_at) * 1000)::bigint,
    'match', to_jsonb(v_game)
  );
END;
$$;

-- RPC 3: Atomic solution verification, hybrid timing bounds, 2.5s settlement window, idempotent retries
CREATE OR REPLACE FUNCTION rpc_tango_submit_solution(
  p_session_id uuid,
  p_player_id uuid,
  p_grid text,
  p_client_elapsed_ms int DEFAULT NULL,
  p_settlement_ms int DEFAULT 2500
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_game tango_games%ROWTYPE;
  v_now timestamptz := clock_timestamp();
  v_is_p1 boolean;
  v_already_finished boolean;
  v_caller_forfeited boolean;
  v_board_fetched_at timestamptz;
  v_effective_start timestamptz;
  v_server_elapsed_ms int;
  v_official_elapsed_ms int;
  v_timing_source text;
  v_opponent_finished boolean;
  v_opponent_forfeited boolean;
  v_winner_elapsed_ms int;
  v_post_margin_ms int;
BEGIN
  SELECT * INTO v_game
  FROM tango_games
  WHERE session_id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;

  IF p_player_id = v_game.player1_id THEN
    v_is_p1 := true;
    v_caller_forfeited := v_game.p1_forfeited;
    v_already_finished := (v_game.p1_finished_at IS NOT NULL AND NOT v_game.p1_forfeited);
    v_board_fetched_at := v_game.p1_board_fetched_at;
    v_opponent_finished := (v_game.p2_finished_at IS NOT NULL AND NOT v_game.p2_forfeited);
    v_opponent_forfeited := v_game.p2_forfeited;
  ELSIF p_player_id = v_game.player2_id THEN
    v_is_p1 := false;
    v_caller_forfeited := v_game.p2_forfeited;
    v_already_finished := (v_game.p2_finished_at IS NOT NULL AND NOT v_game.p2_forfeited);
    v_board_fetched_at := v_game.p2_board_fetched_at;
    v_opponent_finished := (v_game.p1_finished_at IS NOT NULL AND NOT v_game.p1_forfeited);
    v_opponent_forfeited := v_game.p1_forfeited;
  ELSE
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;

  IF v_caller_forfeited THEN
    RETURN jsonb_build_object('ok', false, 'error', 'already_forfeited');
  END IF;

  -- Idempotent return on duplicate submission / network retry
  IF v_already_finished THEN
    RETURN jsonb_build_object(
      'ok', true,
      'idempotent', true,
      'server_now_ms', floor(extract(epoch FROM v_now) * 1000)::bigint,
      'match', to_jsonb(v_game)
    );
  END IF;

  IF v_game.status NOT IN ('active', 'settling', 'finished') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_active');
  END IF;

  IF p_grid IS NULL OR p_grid <> v_game.solution THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_solution');
  END IF;

  -- Clamp start compensation to [starts_at, starts_at + 3s]
  v_effective_start := COALESCE(v_game.starts_at, v_game.actual_started_at, v_now);
  IF v_board_fetched_at IS NOT NULL THEN
    v_effective_start := LEAST(
      GREATEST(v_board_fetched_at, v_effective_start),
      v_effective_start + interval '3 seconds'
    );
  END IF;

  v_server_elapsed_ms := GREATEST(1, round(extract(epoch FROM (v_now - v_effective_start)) * 1000)::int);

  -- Hybrid monotonic client bound: accept client_elapsed_ms within [server - 3000ms, server + 100ms] and >= 500ms
  IF p_client_elapsed_ms IS NOT NULL
     AND p_client_elapsed_ms >= 500
     AND p_client_elapsed_ms <= v_server_elapsed_ms + 100
     AND p_client_elapsed_ms >= v_server_elapsed_ms - 3000 THEN
    v_official_elapsed_ms := LEAST(p_client_elapsed_ms, v_server_elapsed_ms);
    v_timing_source := 'client_verified';
  ELSE
    v_official_elapsed_ms := v_server_elapsed_ms;
    v_timing_source := 'server_clamped';
  END IF;

  -- Stamp this player's verified completion
  IF v_is_p1 THEN
    UPDATE tango_games
    SET p1_finished_at = v_now,
        p1_elapsed_ms = v_official_elapsed_ms,
        p1_client_elapsed_ms = p_client_elapsed_ms,
        p1_server_elapsed_ms = v_server_elapsed_ms,
        p1_timing_source = v_timing_source,
        p1_filled_count = 36,
        p1_last_seen_at = v_now,
        version = version + 1,
        updated_at = v_now
    WHERE session_id = p_session_id
    RETURNING * INTO v_game;
  ELSE
    UPDATE tango_games
    SET p2_finished_at = v_now,
        p2_elapsed_ms = v_official_elapsed_ms,
        p2_client_elapsed_ms = p_client_elapsed_ms,
        p2_server_elapsed_ms = v_server_elapsed_ms,
        p2_timing_source = v_timing_source,
        p2_filled_count = 36,
        p2_last_seen_at = v_now,
        version = version + 1,
        updated_at = v_now
    WHERE session_id = p_session_id
    RETURNING * INTO v_game;
  END IF;

  -- Case A: Runner-up (or winner after opponent forfeit) kept solving after match finished
  IF v_game.status = 'finished' THEN
    IF v_game.mode = 'versus' THEN
      PERFORM _tango_record_player_solve_time(p_player_id, v_official_elapsed_ms);
      IF v_game.winner_id IS DISTINCT FROM p_player_id THEN
        IF v_game.winner_id = v_game.player1_id THEN
          v_winner_elapsed_ms := v_game.p1_elapsed_ms;
        ELSIF v_game.winner_id = v_game.player2_id THEN
          v_winner_elapsed_ms := v_game.p2_elapsed_ms;
        END IF;
        IF v_winner_elapsed_ms IS NOT NULL AND v_game.margin_ms IS NULL THEN
          v_post_margin_ms := GREATEST(0, v_official_elapsed_ms - v_winner_elapsed_ms);
          UPDATE tango_games
          SET margin_ms = v_post_margin_ms,
              version = version + 1,
              updated_at = v_now
          WHERE session_id = p_session_id
          RETURNING * INTO v_game;
        END IF;
      END IF;
    END IF;
    RETURN jsonb_build_object(
      'ok', true,
      'server_now_ms', floor(extract(epoch FROM v_now) * 1000)::bigint,
      'match', to_jsonb(v_game)
    );
  END IF;

  -- Case B: Solo mode, second finisher, or opponent already forfeited -> finalize immediately
  IF v_game.mode = 'solo' OR v_opponent_finished OR v_opponent_forfeited THEN
    v_game := _tango_finalize_locked(p_session_id);
  ELSE
    -- Case C: First finisher in versus -> open 2.5s settlement window for in-flight LTE submissions
    UPDATE tango_games
    SET status = 'settling',
        settle_at = v_now + make_interval(secs => (p_settlement_ms / 1000.0)::double precision),
        version = version + 1,
        updated_at = v_now
    WHERE session_id = p_session_id
    RETURNING * INTO v_game;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'server_now_ms', floor(extract(epoch FROM v_now) * 1000)::bigint,
    'match', to_jsonb(v_game)
  );
END;
$$;

-- RPC 4: Idempotent settlement finalizer once settle_at has passed
CREATE OR REPLACE FUNCTION rpc_tango_try_settle(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_game tango_games%ROWTYPE;
  v_now timestamptz := clock_timestamp();
BEGIN
  SELECT * INTO v_game
  FROM tango_games
  WHERE session_id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;

  IF v_game.status = 'settling' AND v_game.settle_at IS NOT NULL AND v_now >= v_game.settle_at THEN
    v_game := _tango_finalize_locked(p_session_id);
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'server_now_ms', floor(extract(epoch FROM v_now) * 1000)::bigint,
    'match', to_jsonb(v_game)
  );
END;
$$;

-- RPC 5: Atomic forfeit / cancel
CREATE OR REPLACE FUNCTION rpc_tango_forfeit(
  p_session_id uuid,
  p_player_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_game tango_games%ROWTYPE;
  v_now timestamptz := clock_timestamp();
  v_is_p1 boolean;
BEGIN
  SELECT * INTO v_game
  FROM tango_games
  WHERE session_id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;

  IF p_player_id = v_game.player1_id THEN
    v_is_p1 := true;
  ELSIF p_player_id = v_game.player2_id THEN
    v_is_p1 := false;
  ELSE
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;

  IF v_game.status = 'abandoned' THEN
    RETURN jsonb_build_object(
      'ok', true,
      'server_now_ms', floor(extract(epoch FROM v_now) * 1000)::bigint,
      'match', to_jsonb(v_game)
    );
  END IF;

  -- Waiting / countdown: cancel cleanly without recording H2H stats
  IF v_game.status IN ('waiting', 'countdown') THEN
    UPDATE tango_games
    SET status = 'abandoned',
        result = 'abandoned',
        finished_at = v_now,
        version = version + 1,
        updated_at = v_now
    WHERE session_id = p_session_id
    RETURNING * INTO v_game;

    UPDATE game_sessions
    SET status = 'abandoned', finished_at = v_now
    WHERE id = p_session_id;

    RETURN jsonb_build_object(
      'ok', true,
      'server_now_ms', floor(extract(epoch FROM v_now) * 1000)::bigint,
      'match', to_jsonb(v_game)
    );
  END IF;

  -- Already finished: runner-up choosing to stop & view solution (no change to winner/stats)
  IF v_game.status = 'finished' THEN
    IF v_is_p1 AND v_game.p1_finished_at IS NULL AND NOT v_game.p1_forfeited THEN
      UPDATE tango_games
      SET p1_forfeited = true, version = version + 1, updated_at = v_now
      WHERE session_id = p_session_id
      RETURNING * INTO v_game;
    ELSIF NOT v_is_p1 AND v_game.p2_finished_at IS NULL AND NOT v_game.p2_forfeited THEN
      UPDATE tango_games
      SET p2_forfeited = true, version = version + 1, updated_at = v_now
      WHERE session_id = p_session_id
      RETURNING * INTO v_game;
    END IF;
    RETURN jsonb_build_object(
      'ok', true,
      'server_now_ms', floor(extract(epoch FROM v_now) * 1000)::bigint,
      'match', to_jsonb(v_game)
    );
  END IF;

  -- Idempotent no-op if caller already completed the board (e.g., during settling)
  IF (v_is_p1 AND v_game.p1_finished_at IS NOT NULL AND NOT v_game.p1_forfeited)
     OR (NOT v_is_p1 AND v_game.p2_finished_at IS NOT NULL AND NOT v_game.p2_forfeited) THEN
    RETURN jsonb_build_object(
      'ok', true,
      'server_now_ms', floor(extract(epoch FROM v_now) * 1000)::bigint,
      'match', to_jsonb(v_game)
    );
  END IF;

  -- Active or settling: mark caller forfeited and finalize immediately
  IF v_is_p1 THEN
    UPDATE tango_games
    SET p1_forfeited = true,
        p1_finished_at = COALESCE(p1_finished_at, v_now),
        updated_at = v_now
    WHERE session_id = p_session_id;
  ELSE
    UPDATE tango_games
    SET p2_forfeited = true,
        p2_finished_at = COALESCE(p2_finished_at, v_now),
        updated_at = v_now
    WHERE session_id = p_session_id;
  END IF;

  v_game := _tango_finalize_locked(p_session_id);

  RETURN jsonb_build_object(
    'ok', true,
    'server_now_ms', floor(extract(epoch FROM v_now) * 1000)::bigint,
    'match', to_jsonb(v_game)
  );
END;
$$;

-- RPC 6: Atomic idempotent rematch linker (prevents duplicate lobbies on simultaneous Rematch clicks)
CREATE OR REPLACE FUNCTION rpc_tango_link_rematch(
  p_session_id uuid,
  p_new_session_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_game tango_games%ROWTYPE;
  v_now timestamptz := clock_timestamp();
BEGIN
  SELECT * INTO v_game
  FROM tango_games
  WHERE session_id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;

  IF v_game.rematch_session_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', true,
      'linked', false,
      'rematch_session_id', v_game.rematch_session_id
    );
  END IF;

  UPDATE tango_games
  SET rematch_session_id = p_new_session_id,
      version = version + 1,
      updated_at = v_now
  WHERE session_id = p_session_id;

  RETURN jsonb_build_object(
    'ok', true,
    'linked', true,
    'rematch_session_id', p_new_session_id
  );
END;
$$;

-- ============================================================================
-- Shared Wishlists (Ansh & Anisha)
-- ============================================================================

CREATE TABLE IF NOT EXISTS wishlist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_slug text NOT NULL CHECK (owner_slug IN ('ansh', 'anisha')),
  title text NOT NULL,
  url text,
  price text,
  notes text,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  purchased boolean NOT NULL DEFAULT false,
  purchased_at timestamptz,
  received boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wishlist_items_owner_received_created
  ON wishlist_items (owner_slug, received, created_at DESC);

NOTIFY pgrst, 'reload schema';
