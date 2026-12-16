CREATE FUNCTION f() RETURNS text AS $$
-- in a body
SELECT 1;
$$ LANGUAGE sql;
