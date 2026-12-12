-- 65-identity-mask.test.sql: the identifier mask and the placeholder-address rule
--
-- `private.mask_identity_value (value, spec)` shows an identifier with its middle masked and never raises: under the default spec `{ "keepStart": 7, "keepEnd": 1, "mask": "***" }` a Finnish personal identity code keeps its date part, its century sign and its check character. A NULL or blank value gives `''`, a value too short to keep both ends and mask at least one character gives the mask alone, and every malformed spec or spec field falls back to its default. `private.is_placeholder_email` holds the rule of the Edge Functions' `isPlaceholderEmail`. Descriptions begin with `IDENTITY-MASK: ` and `PLACEHOLDER: `.
--
-- Depends on:
-- - 507-admin-contestant-rpcs.sql (private.mask_identity_value, private.is_placeholder_email)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (41);

SELECT
  is (
    private.mask_identity_value ('010190-123X', NULL),
    '010190-***X',
    'IDENTITY-MASK: the default spec keeps the first seven and the last character'
  );

-- Every century sign keeps its place among the first seven characters.
SELECT
  is (
    private.mask_identity_value ('010190' || s || '123K', NULL),
    '010190' || s || '***K',
    'IDENTITY-MASK: a code with the century sign ' || s || ' keeps its first seven and last characters'
  )
FROM
  unnest(
    ARRAY[
      '+',
      '-',
      'A',
      'B',
      'C',
      'D',
      'E',
      'F',
      'U',
      'V',
      'W',
      'X',
      'Y'
    ]
  ) AS s;

SELECT
  is (
    private.mask_identity_value (NULL, NULL),
    '',
    'IDENTITY-MASK: NULL gives the empty string'
  );

SELECT
  is (
    private.mask_identity_value ('', NULL),
    '',
    'IDENTITY-MASK: the empty string gives the empty string'
  );

SELECT
  is (
    private.mask_identity_value ('   ', NULL),
    '',
    'IDENTITY-MASK: a blank value gives the empty string'
  );

SELECT
  is (
    private.mask_identity_value ('1', NULL),
    '***',
    'IDENTITY-MASK: one character gives the mask alone'
  );

SELECT
  is (
    private.mask_identity_value ('12345678', NULL),
    '***',
    'IDENTITY-MASK: exactly keepStart + keepEnd characters give the mask alone'
  );

SELECT
  is (
    private.mask_identity_value ('123456789', NULL),
    '1234567***9',
    'IDENTITY-MASK: keepStart + keepEnd + 1 characters mask the one between'
  );

SELECT
  is (
    private.mask_identity_value (repeat('a', 30) || '0123456789', NULL),
    'aaaaaaa***9',
    'IDENTITY-MASK: a 40-character opaque value keeps seven and one'
  );

SELECT
  is (
    private.mask_identity_value ('S' || repeat('x', 998) || 'E', NULL),
    'Sxxxxxx***E',
    'IDENTITY-MASK: a 1000-character value keeps seven and one'
  );

SELECT
  is (
    private.mask_identity_value ('äöåäöåäöåäöå', NULL),
    'äöåäöåä***å',
    'IDENTITY-MASK: a multibyte value is cut by characters, not bytes'
  );

SELECT
  lives_ok (
    $$SELECT private.mask_identity_value ('010190-123X', '[]'), private.mask_identity_value ('010190-123X', '"x"'), private.mask_identity_value ('010190-123X', '{"keepStart": "7"}'), private.mask_identity_value ('010190-123X', '{"keepStart": -5, "keepEnd": 1e9}'), private.mask_identity_value ('010190-123X', '{"mask": 12}'), private.mask_identity_value ('010190-123X', '{"keepStart": 1e400, "mask": null}')$$,
    'IDENTITY-MASK: no malformed spec raises'
  );

SELECT
  is (
    private.mask_identity_value ('010190-123X', '[]'),
    '010190-***X',
    'IDENTITY-MASK: an array spec falls back to the default'
  );

SELECT
  is (
    private.mask_identity_value ('010190-123X', '"x"'),
    '010190-***X',
    'IDENTITY-MASK: a string spec falls back to the default'
  );

SELECT
  is (
    private.mask_identity_value ('010190-123X', '{"keepStart": "7"}'),
    '010190-***X',
    'IDENTITY-MASK: a keepStart that is a string falls back to 7'
  );

SELECT
  is (
    private.mask_identity_value (
      '010190-123X',
      '{"keepStart": -5, "keepEnd": 1e9}'
    ),
    '***',
    'IDENTITY-MASK: keepStart and keepEnd are clamped to 0 and 64'
  );

SELECT
  is (
    private.mask_identity_value ('010190-123X', '{"mask": 12}'),
    '010190-***X',
    'IDENTITY-MASK: a mask that is a number falls back to ***'
  );

SELECT
  is (
    private.mask_identity_value ('010190-123X', '{"mask": "................."}'),
    '010190-***X',
    'IDENTITY-MASK: a mask longer than 16 characters falls back to ***'
  );

SELECT
  is (
    private.mask_identity_value (
      '010190-123X',
      '{"keepStart": 2.9, "keepEnd": 2, "mask": "•••"}'
    ),
    '01•••3X',
    'IDENTITY-MASK: a valid spec is used, its numbers floored'
  );

SELECT
  is (
    private.is_placeholder_email (a),
    expected,
    'PLACEHOLDER: ' || COALESCE(quote_literal(a), 'NULL') || ' is ' || CASE
      WHEN expected THEN ''
      ELSE 'not '
    END || 'a placeholder address'
  )
FROM
  (
    VALUES
      ('abc@bank-auth.placeholder', true),
      ('ABC@BANK-AUTH.PLACEHOLDER', true),
      ('  abc@bank-auth.placeholder  ', true),
      ('a@b@bank-auth.placeholder', true),
      ('person@example.org', false),
      ('abc@bank-auth.placeholder.example.org', false),
      ('abc@sub.bank-auth.placeholder', false),
      ('abc@xbank-auth.placeholder', false),
      ('@bank-auth.placeholder', false),
      (NULL, false)
  ) AS t (a, expected);

SELECT
  *
FROM
  finish ();

ROLLBACK;
