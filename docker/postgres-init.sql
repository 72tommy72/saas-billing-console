-- Runs once, when the Postgres volume is first created.
-- The e2e suite refuses to run against any database whose name lacks "test".
CREATE DATABASE saas_test;
