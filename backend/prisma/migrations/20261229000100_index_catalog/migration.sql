BEGIN;

CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;

-- The indexed function uses the stock, fixed unaccent rules. Reindex the
-- catalog search indexes if those dictionary rules are ever changed.
CREATE FUNCTION catalog_search_key(value text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
RETURN lower(btrim(public.unaccent('public.unaccent'::regdictionary, normalize(value, NFD))));

CREATE INDEX products_display_order_idx ON products (name, brand, id);
CREATE INDEX products_group_ranking_idx ON products ("groupId", price, id, name);
CREATE INDEX products_category_search_idx ON products (catalog_search_key(category));
CREATE INDEX products_text_search_idx ON products USING gin (
    (catalog_search_key(name || ' ' || brand || ' ' || size || ' ' || category)) public.gin_trgm_ops
);

COMMIT;
