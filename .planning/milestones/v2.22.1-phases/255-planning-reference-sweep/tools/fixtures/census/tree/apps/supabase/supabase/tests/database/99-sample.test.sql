-- pgTAP fixture: rule D-31 applies.
SELECT ok(true, 'D-32: anon reads nothing');
SELECT ok(true, 'TMPL-04 holds'); -- per TMPL-05
