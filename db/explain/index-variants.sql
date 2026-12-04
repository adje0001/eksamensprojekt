-- Compare four index variants for the app's main read query:
-- "the 50 newest messages in one conversation".
--
-- Run as chat_admin (see README.md). All changes run in one transaction
-- that ends with ROLLBACK, so the dev data is unchanged afterwards.
-- CREATE INDEX and DROP INDEX are transactional in Postgres.

\set ON_ERROR_STOP on
\pset pager off

-- Rolled-back rows from an earlier run stay in the table as dead rows and
-- double its size. VACUUM removes them, so page counts are the same every run.
-- (VACUUM cannot run inside a transaction, so it comes before BEGIN.)
VACUUM messages;

BEGIN;

-- 1. Test data: 100,000 messages spread over the 20 conversations,
--    the same way as query 6a in db/queries.sql (about 5,000 per conversation).
--    With the 45 seed messages that gives 100,045 rows.
INSERT INTO messages (conversation_id, sender_id, body, created_at)
SELECT c, p.user_id, 'Testbesked ' || g, now() - (g || ' minutes')::interval
FROM generate_series(1, 100000) AS g
CROSS JOIN LATERAL (SELECT (g % 20) + 1 AS c) AS conv
CROSS JOIN LATERAL (
    SELECT user_id FROM conversation_participants
    WHERE conversation_id = conv.c
    ORDER BY user_id LIMIT 1
) AS p;

-- Update the planner's statistics, so it knows the table is now large.
ANALYZE messages;

SELECT count(*) AS total_messages,
       pg_relation_size('messages') / 8192 AS table_pages
FROM messages;

-- 2. Remove the real index, so each variant is measured on its own.
DROP INDEX idx_messages_conversation_created;

-- How to read the output: "Buffers: shared hit=X read=Y" is pages read
-- (hit = from cache, read = from disk). X + Y is the number to compare.
-- Times vary between runs, page counts do not.

\echo
\echo '############ Part A: active conversation 13 (about 5,000 messages, many new) ############'

\echo
\echo '=== A1: no index ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM messages WHERE conversation_id = 13
ORDER BY created_at DESC LIMIT 50;

-- Finds the conversation's rows, but they must still be sorted by created_at.
CREATE INDEX idx_test ON messages (conversation_id);
\echo '=== A2: (conversation_id) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM messages WHERE conversation_id = 13
ORDER BY created_at DESC LIMIT 50;
DROP INDEX idx_test;

-- The app's index: rows for one conversation are already newest first,
-- so the scan stops after 50 rows.
CREATE INDEX idx_test ON messages (conversation_id, created_at DESC);
\echo '=== A3: (conversation_id, created_at DESC) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM messages WHERE conversation_id = 13
ORDER BY created_at DESC LIMIT 50;
DROP INDEX idx_test;

-- Wrong column order: sorted by time across all conversations. Postgres walks
-- it newest first and skips other conversations. Cheap here, because
-- conversation 13 has many new messages near the start of the index.
CREATE INDEX idx_test ON messages (created_at DESC, conversation_id);
\echo '=== A4: (created_at DESC, conversation_id) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM messages WHERE conversation_id = 13
ORDER BY created_at DESC LIMIT 50;
DROP INDEX idx_test;

-- 3. A quiet conversation: 5 messages, all one year old, so they come
--    last in a created_at DESC index. Added after part A, so part A runs
--    on exactly 100,045 rows.
INSERT INTO conversations (title, is_group, created_by)
VALUES ('Stille samtale', false, 1)
RETURNING id AS quiet_id \gset

INSERT INTO messages (conversation_id, sender_id, body, created_at)
SELECT :quiet_id, 1, 'Gammel besked ' || g,
       now() - interval '1 year' - (g || ' minutes')::interval
FROM generate_series(1, 5) AS g;

ANALYZE messages;

\echo
\echo '############ Part B: quiet conversation (5 messages, one year old) ############'

\echo
\echo '=== B1: no index ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM messages WHERE conversation_id = :quiet_id
ORDER BY created_at DESC LIMIT 50;

CREATE INDEX idx_test ON messages (conversation_id);
\echo '=== B2: (conversation_id) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM messages WHERE conversation_id = :quiet_id
ORDER BY created_at DESC LIMIT 50;
DROP INDEX idx_test;

CREATE INDEX idx_test ON messages (conversation_id, created_at DESC);
\echo '=== B3: (conversation_id, created_at DESC) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM messages WHERE conversation_id = :quiet_id
ORDER BY created_at DESC LIMIT 50;
DROP INDEX idx_test;

-- The weak spot of variant 4: the 5 old messages are at the end of the index,
-- so it would have to walk almost all of it. The planner sees this and
-- chooses a Seq Scan of the whole table instead.
CREATE INDEX idx_test ON messages (created_at DESC, conversation_id);
\echo '=== B4: (created_at DESC, conversation_id) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM messages WHERE conversation_id = :quiet_id
ORDER BY created_at DESC LIMIT 50;

-- Same, but with Seq Scan turned off, to show what using the index costs.
SET LOCAL enable_seqscan = off;
\echo '=== B4 forced: (created_at DESC, conversation_id), enable_seqscan = off ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM messages WHERE conversation_id = :quiet_id
ORDER BY created_at DESC LIMIT 50;
RESET enable_seqscan;

-- Size of the variant 4 index and the table, to compare with the pages above.
SELECT pg_relation_size('idx_test') / 8192 AS index_pages,
       pg_relation_size('messages') / 8192 AS table_pages;

-- 4. Undo the test data, the test indexes and the dropped real index.
ROLLBACK;

-- Remove the dead rows the rollback left behind.
VACUUM messages;
