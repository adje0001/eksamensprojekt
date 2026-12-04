# Index variants for "the 50 newest messages"

`index-variants.sql` measures four indexes for the app's main read query:

```sql
SELECT * FROM messages WHERE conversation_id = ...
ORDER BY created_at DESC LIMIT 50;
```

1. No index
2. `(conversation_id)`
3. `(conversation_id, created_at DESC)`: the index the app uses
4. `(created_at DESC, conversation_id)`: same columns, wrong order

Each variant runs with `EXPLAIN (ANALYZE, BUFFERS)` on two conversations:

- **Part A**: active conversation 13. About 5,000 messages, many of them new. The table holds exactly 100,045 rows (45 seed + 100,000 test messages, as in query 6a in `db/queries.sql`).
- **Part B**: a new "quiet" conversation with 5 messages that are one year old. This is where variant 4 is weak: its messages come last in a `created_at DESC` index. B4 runs a second time with `enable_seqscan = off` to show how much walking that index costs.

`index-variants-output.txt` is the full output of one run.

## How to run

From the repo root, with the dev database running:

```sh
docker compose up -d db
docker compose exec -T db psql -U chat_admin -d chatapp \
  < db/explain/index-variants.sql > db/explain/index-variants-output.txt
```

The test data, the test indexes and the dropped real index all live in one transaction that ends with `ROLLBACK`. `VACUUM` runs before and after, so dead rows from a rolled-back run do not double the table size and change the page counts. The ID sequences are not rolled back, because Postgres sequences are never transactional. So the quiet conversation gets a new ID on every run.

## Reading the numbers

`Buffers: shared hit=X read=Y` is the number of 8 kB pages read: `hit` from Postgres' cache, `read` from disk. Compare the sum X + Y.

- **Pages are stable.** The same data gives the same page counts on every run, whatever the hit/read split.
- **Times in ms vary** between runs and machines (cache, CPU load, Docker). Use them to compare variants within one run, not as exact values.
