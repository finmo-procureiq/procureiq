-- 007: stores the Google refresh token used by the weekly keep-alive job.
-- RLS on with NO policies = only the server (service role) can read/write it. Never exposed to the browser.
CREATE TABLE IF NOT EXISTS google_keepalive (
  id            INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  refresh_token TEXT NOT NULL,
  connected_by  TEXT,
  connected_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_ok_at    TIMESTAMPTZ,
  last_status   TEXT
);
ALTER TABLE google_keepalive ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON google_keepalive FROM anon, authenticated;
