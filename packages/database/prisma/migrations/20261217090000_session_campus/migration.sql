-- Module 05 : campus choisi dans le header, mémorisé dans la session (null = tous les campus).
ALTER TABLE "user_sessions" ADD COLUMN "active_campus_id" UUID;
