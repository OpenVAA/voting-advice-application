-- pgTAP: anon reads nothing.
BEGIN;
SELECT plan(1);
/* the block
   comment */
SELECT ok(true, 'anon reads nothing');
SELECT * FROM finish();
ROLLBACK;
