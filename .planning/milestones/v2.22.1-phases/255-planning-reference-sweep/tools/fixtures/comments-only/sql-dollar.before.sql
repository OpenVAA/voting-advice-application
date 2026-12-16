CREATE FUNCTION f() RETURNS text AS $$
-- D-08 in a body
SELECT 1;
$$ LANGUAGE sql;
