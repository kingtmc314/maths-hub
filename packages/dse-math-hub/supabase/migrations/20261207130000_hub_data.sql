-- Apply through Supabase migrations only after project approval.
-- No source data, credentials, ciphertext, or private catalogue is embedded here.
BEGIN;

CREATE TABLE public.hub_statistics (
  id text PRIMARY KEY DEFAULT 'current' CHECK (id = 'current'),
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.hub_question_performance (
  paper text NOT NULL CHECK (paper IN ('paper1', 'paper2', 'm2')),
  year integer NOT NULL CHECK (year BETWEEN 2000 AND 2099),
  question text NOT NULL,
  source_index integer NOT NULL CHECK (source_index >= 0),
  original_row jsonb NOT NULL CHECK (jsonb_typeof(original_row) = 'object'),
  "full" numeric,
  mean numeric,
  pct numeric NOT NULL CHECK (pct BETWEEN 0 AND 100),
  ans text CHECK (ans IN ('A', 'B', 'C', 'D')),
  a_rate numeric,
  b_rate numeric,
  c_rate numeric,
  d_rate numeric,
  PRIMARY KEY (paper, year, question),
  UNIQUE (paper, year, source_index)
);

CREATE TABLE public.hub_resources (
  id text PRIMARY KEY,
  subject text NOT NULL,
  language text NOT NULL,
  year text NOT NULL, -- Keep source values such as TOPIC, PP and SP verbatim.
  kind text NOT NULL,
  status text NOT NULL,
  metadata jsonb NOT NULL CHECK (jsonb_typeof(metadata) = 'object')
);

CREATE TABLE public.hub_vault_config (
  id text PRIMARY KEY DEFAULT 'current' CHECK (id = 'current'),
  config jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    jsonb_typeof(config) = 'object'
    AND config ?& ARRAY['salt', 'iterations', 'catalogIv', 'catalogUrl']
    AND (config - ARRAY['salt', 'iterations', 'catalogIv', 'catalogUrl']) = '{}'::jsonb
    AND jsonb_typeof(config->'salt') = 'string'
    AND (config->>'salt') ~ '^[A-Za-z0-9+/]{22,86}={0,2}$'
    AND jsonb_typeof(config->'iterations') = 'number'
    AND (config->>'iterations') ~ '^[0-9]+$'
    AND (config->>'iterations')::numeric = 600000
    AND jsonb_typeof(config->'catalogIv') = 'string'
    AND (config->>'catalogIv') ~ '^[A-Za-z0-9+/]{16}$'
    AND jsonb_typeof(config->'catalogUrl') = 'string'
    AND (config->>'catalogUrl') ~ '^/api/cipher\?asset=catalogue-[0-9a-f]{64}\.bin$'
  )
);

CREATE TABLE public.hub_assets (
  name text PRIMARY KEY CHECK (name ~ '^(pdf|catalogue)-[0-9a-f]{64}\.bin$'),
  github_url text NOT NULL CHECK (
    github_url ~ '^https://(raw\.githubusercontent\.com|github\.com)/[^?#[:space:]]+\.bin$'
  ),
  cipher_sha256 text NOT NULL CHECK (cipher_sha256 ~ '^[0-9a-f]{64}$'),
  bytes bigint NOT NULL CHECK (bytes >= 16),
  CHECK (name IN ('pdf-' || cipher_sha256 || '.bin', 'catalogue-' || cipher_sha256 || '.bin'))
);

ALTER TABLE public.hub_statistics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_question_performance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_vault_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_assets ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.hub_statistics, public.hub_question_performance,
  public.hub_resources, public.hub_vault_config, public.hub_assets
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.hub_statistics, public.hub_question_performance,
  public.hub_vault_config, public.hub_assets TO anon, authenticated;
GRANT ALL ON public.hub_statistics, public.hub_question_performance,
  public.hub_resources, public.hub_vault_config, public.hub_assets TO service_role;

CREATE POLICY hub_statistics_public_read ON public.hub_statistics
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY hub_question_performance_public_read ON public.hub_question_performance
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY hub_vault_config_public_read ON public.hub_vault_config
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY hub_assets_public_read ON public.hub_assets
  FOR SELECT TO anon, authenticated USING (true);
-- Intentionally NO hub_resources policy and NO client write policy anywhere.

CREATE FUNCTION public.hub_replace_statistics(data jsonb, sha256 text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_data jsonb := data;
  v_sha text := sha256;
  v_required_object text[] := ARRAY[
    'paper1', 'paper2', 'm2', 'paper2_summary', 'paper1_topics', 'paper2_topics',
    'm2_topics', 'paper1_pdfs', 'paper2_pdfs', 'm2_pdfs', 'mathseasy_links', 'available_years'
  ];
  v_required_array text[] := ARRAY['cutoff', 'm2_cutoff', 'syllabus'];
  v_key text;
  v_paper text;
  v_year record;
  v_item record;
  v_row jsonb;
  v_question text;
  v_seen text[];
  v_years jsonb;
  v_metric text;
  v_count integer := 0;
  v_expected jsonb;
BEGIN
  IF v_data IS NULL OR jsonb_typeof(v_data) <> 'object'
     OR v_sha IS NULL OR v_sha !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'invalid statistics object or source-byte SHA-256' USING ERRCODE = '22023';
  END IF;
  IF (v_data - (v_required_object || v_required_array)) <> '{}'::jsonb THEN
    RAISE EXCEPTION 'unknown statistics root field; update contract explicitly' USING ERRCODE = '22023';
  END IF;
  FOREACH v_key IN ARRAY v_required_object LOOP
    IF jsonb_typeof(v_data->v_key) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'statistics field % must be an object', v_key USING ERRCODE = '22023';
    END IF;
  END LOOP;
  FOREACH v_key IN ARRAY v_required_array LOOP
    IF jsonb_typeof(v_data->v_key) IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'statistics field % must be an array', v_key USING ERRCODE = '22023';
    END IF;
    FOR v_item IN SELECT value FROM jsonb_array_elements(v_data->v_key) LIMIT 100001 LOOP
      IF jsonb_typeof(v_item.value) <> 'object' THEN
        RAISE EXCEPTION 'statistics array % must contain objects', v_key USING ERRCODE = '22023';
      END IF;
    END LOOP;
    IF jsonb_array_length(v_data->v_key) > 100000 THEN
      RAISE EXCEPTION 'statistics array % exceeds 100000 items', v_key USING ERRCODE = '22023';
    END IF;
  END LOOP;

  FOREACH v_paper IN ARRAY ARRAY['paper1', 'paper2', 'm2'] LOOP
    IF (v_data->v_paper) = '{}'::jsonb THEN
      RAISE EXCEPTION '% has no years', v_paper USING ERRCODE = '22023';
    END IF;
    v_years := '[]'::jsonb;
    FOR v_year IN SELECT key, value FROM jsonb_each(v_data->v_paper) ORDER BY key LIMIT 101 LOOP
      IF v_year.key !~ '^20[0-9]{2}$' OR jsonb_typeof(v_year.value) <> 'array'
         OR jsonb_array_length(v_year.value) = 0 OR jsonb_array_length(v_year.value) > 10000 THEN
        RAISE EXCEPTION 'invalid % year/rows: %', v_paper, v_year.key USING ERRCODE = '22023';
      END IF;
      v_years := v_years || jsonb_build_array(v_year.key);
      v_seen := ARRAY[]::text[];
      v_expected := '{}'::jsonb;
      FOR v_item IN
        SELECT value, ordinality FROM jsonb_array_elements(v_year.value) WITH ORDINALITY LIMIT 10000
      LOOP
        v_row := v_item.value;
        IF jsonb_typeof(v_row) <> 'object' THEN
          RAISE EXCEPTION 'question must be an object' USING ERRCODE = '22023';
        END IF;
        v_question := v_row->>'q';
        IF v_paper = 'paper2' THEN
          IF jsonb_typeof(v_row->'q') IS DISTINCT FROM 'number'
             OR v_question !~ '^[1-9][0-9]*$'
             OR jsonb_typeof(v_row->'ans') IS DISTINCT FROM 'string'
             OR (v_row->>'ans') NOT IN ('A', 'B', 'C', 'D') THEN
            RAISE EXCEPTION 'invalid MC question/answer at %', v_year.key USING ERRCODE = '22023';
          END IF;
          FOREACH v_metric IN ARRAY ARRAY['A', 'B', 'C', 'D'] LOOP
            IF jsonb_typeof(v_row->v_metric) IS DISTINCT FROM 'number'
               OR (v_row->>v_metric)::numeric NOT BETWEEN 0 AND 100 THEN
              RAISE EXCEPTION 'invalid MC option rate %', v_metric USING ERRCODE = '22023';
            END IF;
          END LOOP;
          v_expected := v_expected || jsonb_build_object(v_question,
            jsonb_build_object('ans', v_row->'ans', 'rate', v_row->(v_row->>'ans')));
        ELSE
          IF jsonb_typeof(v_row->'q') IS DISTINCT FROM 'string'
             OR v_question !~ '^[1-9][0-9]*(\([a-z0-9]+\))*$' THEN
            RAISE EXCEPTION 'invalid scored question label' USING ERRCODE = '22023';
          END IF;
          FOREACH v_metric IN ARRAY ARRAY['full', 'mean', 'pct'] LOOP
            IF jsonb_typeof(v_row->v_metric) IS DISTINCT FROM 'number' THEN
              RAISE EXCEPTION 'invalid scored metric %', v_metric USING ERRCODE = '22023';
            END IF;
          END LOOP;
          IF (v_row->>'full')::numeric <= 0 OR (v_row->>'mean')::numeric < 0
             OR (v_row->>'mean')::numeric > (v_row->>'full')::numeric
             OR (v_row->>'pct')::numeric NOT BETWEEN 0 AND 100 THEN
            RAISE EXCEPTION 'scored metric outside range' USING ERRCODE = '22023';
          END IF;
        END IF;
        IF v_question = ANY(v_seen) THEN
          RAISE EXCEPTION 'duplicate question in %/%: %', v_paper, v_year.key, v_question USING ERRCODE = '22023';
        END IF;
        v_seen := array_append(v_seen, v_question);
        v_count := v_count + 1;
        IF v_count > 100000 THEN
          RAISE EXCEPTION 'statistics exceed 100000 questions' USING ERRCODE = '22023';
        END IF;
      END LOOP;
      IF v_paper = 'paper2' AND (v_data->'paper2_summary'->v_year.key) IS DISTINCT FROM v_expected THEN
        RAISE EXCEPTION 'paper2_summary disagrees with source rows for %', v_year.key USING ERRCODE = '22023';
      END IF;
    END LOOP;
    IF (v_data->'available_years'->v_paper) IS DISTINCT FROM v_years THEN
      RAISE EXCEPTION 'available_years disagrees with %', v_paper USING ERRCODE = '22023';
    END IF;
  END LOOP;
  IF ((v_data->'available_years') - ARRAY['paper1', 'paper2', 'm2']) <> '{}'::jsonb
     OR ((v_data->'paper2_summary') - ARRAY(SELECT key FROM jsonb_each(v_data->'paper2') LIMIT 100)) <> '{}'::jsonb THEN
    RAISE EXCEPTION 'unexpected available_years or paper2_summary key' USING ERRCODE = '22023';
  END IF;

  -- Serialize complete replacements, including concurrent imports/retries.
  PERFORM pg_advisory_xact_lock(7246814321098::bigint);
  INSERT INTO public.hub_statistics (id, data, sha256, updated_at)
    SELECT 'current', v_data, v_sha, now() LIMIT 1
    ON CONFLICT (id) DO UPDATE
      SET data = EXCLUDED.data, sha256 = EXCLUDED.sha256, updated_at = EXCLUDED.updated_at;
  -- PostgreSQL has no DELETE LIMIT; a full delete is intentional for replacement.
  DELETE FROM public.hub_question_performance;
  FOREACH v_paper IN ARRAY ARRAY['paper1', 'paper2', 'm2'] LOOP
    INSERT INTO public.hub_question_performance
      (paper, year, question, source_index, original_row, "full", mean, pct, ans, a_rate, b_rate, c_rate, d_rate)
    SELECT v_paper, years.key::integer, rows.value->>'q', (rows.ordinality - 1)::integer, rows.value,
      CASE WHEN v_paper <> 'paper2' THEN (rows.value->>'full')::numeric END,
      CASE WHEN v_paper <> 'paper2' THEN (rows.value->>'mean')::numeric END,
      CASE WHEN v_paper = 'paper2' THEN (rows.value->>(rows.value->>'ans'))::numeric
        ELSE (rows.value->>'pct')::numeric END,
      CASE WHEN v_paper = 'paper2' THEN rows.value->>'ans' END,
      CASE WHEN v_paper = 'paper2' THEN (rows.value->>'A')::numeric END,
      CASE WHEN v_paper = 'paper2' THEN (rows.value->>'B')::numeric END,
      CASE WHEN v_paper = 'paper2' THEN (rows.value->>'C')::numeric END,
      CASE WHEN v_paper = 'paper2' THEN (rows.value->>'D')::numeric END
    FROM jsonb_each(v_data->v_paper) AS years(key, value)
    CROSS JOIN LATERAL jsonb_array_elements(years.value) WITH ORDINALITY AS rows(value, ordinality)
    LIMIT 100000;
  END LOOP;
  RETURN jsonb_build_object('id', 'current', 'sha256', v_sha, 'questions', v_count);
END;
$function$;

REVOKE ALL ON FUNCTION public.hub_replace_statistics(jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hub_replace_statistics(jsonb, text) TO service_role;
COMMENT ON FUNCTION public.hub_replace_statistics(jsonb, text) IS
  'Service-only atomic snapshot and exact source-row projection. SHA-256 describes original JSON file bytes, not PostgreSQL jsonb serialization.';
COMMENT ON TABLE public.hub_resources IS
  'Private sanitized catalogue metadata only; service role access, no browser policies.';
COMMENT ON TABLE public.hub_assets IS
  'Public ciphertext locations only. Names derive from ciphertext SHA-256, never document titles or plaintext hashes.';
COMMIT;
