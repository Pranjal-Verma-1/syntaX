CREATE TABLE analysis_quota (
  bucket TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  hits INTEGER NOT NULL CHECK (hits > 0),
  PRIMARY KEY (bucket, expires_at)
);
--> statement-breakpoint
CREATE INDEX analysis_quota_expiry ON analysis_quota (expires_at);
