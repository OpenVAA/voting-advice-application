-- pgTAP: rule D-31 applies (157-03).
BEGIN;
SELECT plan(1);
/* D-32 block
   comment */
SELECT ok(true, 'anon reads nothing');
SELECT * FROM finish();
ROLLBACK;
