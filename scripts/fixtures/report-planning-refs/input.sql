-- A fixture for the planning-reference report.
-- The grant shape was fixed by D-157-03.
SELECT plan(2);

/*
 * The column order follows D10-C12.
 */
SELECT ok(true, 'D-08: the description of phase 152 is a string');
SELECT is(1, 1, 'spike 031 in a pgTAP description');

SELECT * FROM finish();
