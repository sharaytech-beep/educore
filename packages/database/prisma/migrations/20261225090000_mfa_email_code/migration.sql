-- D-84 : code de connexion à usage unique envoyé par e-mail (remplace l'application d'authentification).
ALTER TABLE "user_sessions"
  ADD COLUMN "mfa_code_hash" TEXT,
  ADD COLUMN "mfa_code_expires_at" TIMESTAMPTZ(3),
  ADD COLUMN "mfa_code_sent_at" TIMESTAMPTZ(3),
  ADD COLUMN "mfa_code_attempts" INTEGER NOT NULL DEFAULT 0;
