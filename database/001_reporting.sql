-- Migration 001. Apply once to an empty database, as a migration owner.
BEGIN;
CREATE SCHEMA reporting;
REVOKE ALL ON SCHEMA reporting FROM PUBLIC;
SET LOCAL search_path = reporting, pg_catalog;
CREATE DOMAIN entity_key AS text CHECK (btrim(VALUE) <> '' AND VALUE <> '*');
CREATE TYPE user_role AS ENUM ('viewer','data_entry','reviewer','approver','administrator');
CREATE TYPE report_state AS ENUM ('draft','submitted','reviewed','returned','approved');

CREATE TABLE frameworks (
  id entity_key PRIMARY KEY, name_km text NOT NULL,
  start_year integer NOT NULL, end_year integer NOT NULL CHECK (end_year >= start_year)
);
CREATE TABLE programs (
  id entity_key PRIMARY KEY, framework_id entity_key NOT NULL REFERENCES frameworks,
  code text NOT NULL, name_km text NOT NULL,
  UNIQUE (framework_id, code), UNIQUE (framework_id, id)
);
CREATE TABLE subprograms (
  id entity_key PRIMARY KEY, program_id entity_key NOT NULL REFERENCES programs,
  code text NOT NULL, name_km text NOT NULL,
  UNIQUE (program_id, code), UNIQUE (program_id, id)
);
CREATE TABLE components (
  id entity_key PRIMARY KEY, subprogram_id entity_key NOT NULL REFERENCES subprograms,
  code text NOT NULL, name_km text NOT NULL,
  UNIQUE (subprogram_id, code), UNIQUE (subprogram_id, id)
);
CREATE TABLE indicators (
  id entity_key PRIMARY KEY, framework_id entity_key NOT NULL,
  program_id entity_key NOT NULL, subprogram_id entity_key, component_id entity_key,
  FOREIGN KEY (framework_id, program_id) REFERENCES programs(framework_id,id),
  FOREIGN KEY (program_id, subprogram_id) REFERENCES subprograms(program_id,id),
  FOREIGN KEY (subprogram_id, component_id) REFERENCES components(subprogram_id,id),
  CHECK (component_id IS NULL OR subprogram_id IS NOT NULL),
  UNIQUE (framework_id,id),
  name_km text NOT NULL CHECK (btrim(name_km) <> ''),
  source_url text NOT NULL, source_position integer CHECK (source_position > 0),
  legacy_id text, official_code text, category text, unit text,
  value_type text CHECK (value_type IN ('number','boolean')),
  direction text CHECK (direction IN ('higher','lower','none')),
  definition_km text, calculation_km text,
  allowed_dimensions jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(allowed_dimensions)='array'),
  minimum numeric, maximum numeric, CHECK (minimum <= maximum),
  verification_status text NOT NULL DEFAULT 'awaiting_verification'
    CHECK (verification_status IN ('awaiting_verification','verified')),
  CHECK (verification_status <> 'verified' OR
    (value_type IS NOT NULL AND (value_type='boolean' OR coalesce(btrim(unit),'') <> '')
     AND coalesce(btrim(definition_km),'') <> '' AND coalesce(btrim(calculation_km),'') <> ''))
);
CREATE INDEX indicator_scope ON indicators(program_id,subprogram_id,component_id);

-- Create parents first. Reparenting is a separate reviewed migration because
-- changing the tree changes all inherited permissions.
CREATE TABLE organizations (
  id entity_key PRIMARY KEY, name_km text NOT NULL,
  org_type text NOT NULL CHECK (org_type IN ('ministry','province','school','unit')),
  parent_id entity_key REFERENCES organizations, active boolean NOT NULL DEFAULT false,
  CHECK (parent_id IS DISTINCT FROM id),
  CHECK (org_type <> 'ministry' OR parent_id IS NULL),
  CHECK (org_type NOT IN ('school','province') OR parent_id IS NOT NULL)
);
CREATE INDEX org_parent ON organizations(parent_id);
CREATE FUNCTION protect_tree() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, reporting AS $$
BEGIN
  IF TG_OP='UPDATE' AND (OLD.id,OLD.parent_id) IS DISTINCT FROM (NEW.id,NEW.parent_id) THEN
    RAISE EXCEPTION 'Organization path is immutable';
  END IF;
  IF NEW.parent_id IS NOT NULL AND NOT EXISTS
    (SELECT FROM organizations WHERE id=NEW.parent_id AND org_type <> 'school') THEN
    RAISE EXCEPTION 'Insert an eligible parent first';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER organization_tree BEFORE INSERT OR UPDATE OF id,parent_id ON organizations
  FOR EACH ROW EXECUTE FUNCTION protect_tree();

CREATE TABLE users (
  id entity_key PRIMARY KEY, identity_provider entity_key NOT NULL, subject_id entity_key NOT NULL,
  display_name text NOT NULL, active boolean NOT NULL DEFAULT false,
  UNIQUE (identity_provider,subject_id)
);
CREATE TABLE user_grants (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id entity_key NOT NULL REFERENCES users, role user_role NOT NULL,
  organization_id entity_key NOT NULL REFERENCES organizations,
  include_descendants boolean NOT NULL DEFAULT false,
  program_id entity_key NOT NULL REFERENCES programs, subprogram_id entity_key, component_id entity_key,
  FOREIGN KEY (program_id,subprogram_id) REFERENCES subprograms(program_id,id),
  FOREIGN KEY (subprogram_id,component_id) REFERENCES components(subprogram_id,id),
  CHECK (component_id IS NULL OR subprogram_id IS NOT NULL),
  granted_by entity_key NOT NULL REFERENCES users, granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz, revoked_by entity_key REFERENCES users,
  CHECK ((revoked_at IS NULL) = (revoked_by IS NULL)),
  CHECK (revoked_at >= granted_at), CHECK (user_id <> granted_by)
);
CREATE UNIQUE INDEX live_grant ON user_grants
  (user_id,program_id,organization_id,role,include_descendants,subprogram_id,component_id)
  NULLS NOT DISTINCT WHERE revoked_at IS NULL;

CREATE TABLE reporting_periods (
  framework_id entity_key REFERENCES frameworks, reporting_year integer,
  open_for_entry boolean NOT NULL DEFAULT false, closed_at timestamptz,
  PRIMARY KEY (framework_id,reporting_year),
  CHECK (NOT open_for_entry OR closed_at IS NULL)
);
CREATE FUNCTION check_year() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, reporting AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM frameworks WHERE id=NEW.framework_id
    AND NEW.reporting_year BETWEEN start_year AND end_year) THEN
    RAISE EXCEPTION 'Year outside framework';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER period_year BEFORE INSERT OR UPDATE ON reporting_periods
  FOR EACH ROW EXECUTE FUNCTION check_year();

-- One assignment identifies exactly one indicator + organization + reporting year.
CREATE TABLE assignments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  framework_id entity_key NOT NULL, reporting_year integer NOT NULL,
  indicator_id entity_key NOT NULL, organization_id entity_key NOT NULL REFERENCES organizations,
  active boolean NOT NULL DEFAULT false,
  FOREIGN KEY (framework_id,reporting_year) REFERENCES reporting_periods,
  FOREIGN KEY (framework_id,indicator_id) REFERENCES indicators(framework_id,id),
  UNIQUE (organization_id,reporting_year,indicator_id)
);
CREATE INDEX assignment_indicator ON assignments(indicator_id,reporting_year);
CREATE FUNCTION freeze_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Deactivate the assignment instead of changing its identity';
END $$;
CREATE TRIGGER assignment_identity BEFORE UPDATE OF id,framework_id,reporting_year,indicator_id,organization_id
  ON assignments FOR EACH ROW EXECUTE FUNCTION freeze_assignment();

CREATE TABLE observations (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  assignment_id bigint NOT NULL REFERENCES assignments,
  dimensions jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(dimensions)='object'),
  UNIQUE (assignment_id,dimensions),
  value jsonb CHECK (jsonb_typeof(value) IN ('number','boolean')),
  missing_reason text CHECK (missing_reason IN ('not_reported','not_available','not_applicable')),
  CHECK ((value IS NULL) = (missing_reason IS NOT NULL)),
  notes text CHECK (length(notes)<=10000),
  status report_state NOT NULL DEFAULT 'draft',
  created_by entity_key NOT NULL REFERENCES users, submitted_by entity_key REFERENCES users,
  reviewed_by entity_key REFERENCES users, approved_by entity_key REFERENCES users,
  return_reason text,
  CHECK (submitted_by = created_by),
  CHECK (reviewed_by <> created_by AND approved_by <> created_by AND approved_by <> reviewed_by),
  CHECK ((submitted_by IS NOT NULL) = (status <> 'draft')),
  CHECK ((reviewed_by IS NOT NULL) = (status IN ('reviewed','approved'))),
  CHECK ((approved_by IS NOT NULL) = (status='approved')),
  CHECK ((status='returned') = (return_reason IS NOT NULL) AND btrim(return_reason)<>''),
  revision integer NOT NULL DEFAULT 1 CHECK (revision>=1),
  changed_by entity_key NOT NULL REFERENCES users,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE targets (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  assignment_id bigint NOT NULL REFERENCES assignments,
  dimensions jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(dimensions)='object'),
  UNIQUE (assignment_id,dimensions),
  value jsonb NOT NULL CHECK (jsonb_typeof(value) IN ('number','boolean')),
  source_reference entity_key NOT NULL,
  revision integer NOT NULL DEFAULT 1 CHECK (revision>=1),
  created_by entity_key NOT NULL REFERENCES users,
  approved_by entity_key REFERENCES users, approved_at timestamptz,
  CHECK ((approved_by IS NULL) = (approved_at IS NULL) AND approved_by <> created_by)
);
CREATE TABLE evidence (
  id entity_key PRIMARY KEY, observation_id bigint NOT NULL REFERENCES observations,
  storage_key entity_key UNIQUE NOT NULL, original_name text NOT NULL,
  uploaded_by entity_key NOT NULL REFERENCES users, uploaded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX evidence_report ON evidence(observation_id);
CREATE TABLE audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  observation_id bigint NOT NULL REFERENCES observations, revision integer NOT NULL,
  actor_id entity_key NOT NULL REFERENCES users, happened_at timestamptz NOT NULL DEFAULT now(),
  before_data jsonb, after_data jsonb NOT NULL,
  UNIQUE (observation_id,revision)
);

-- Both actuals and targets use the same verified value definition.
CREATE FUNCTION check_measure() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, reporting AS $$
DECLARE
  item indicators%ROWTYPE;
  dim jsonb;
  remaining jsonb := NEW.dimensions;
BEGIN
  SELECT i.* INTO item FROM assignments a JOIN indicators i ON i.id=a.indicator_id
    JOIN organizations o ON o.id=a.organization_id
    WHERE a.id=NEW.assignment_id AND a.active AND o.active AND i.verification_status='verified'
    FOR SHARE OF a,i,o;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inactive assignment or unverified indicator'; END IF;
  IF NEW.value IS NOT NULL AND (jsonb_typeof(NEW.value) <> item.value_type OR
    (item.value_type='number' AND
      (NEW.value < to_jsonb(item.minimum) OR NEW.value > to_jsonb(item.maximum)))) THEN
    RAISE EXCEPTION 'Invalid measure';
  END IF;
  FOR dim IN SELECT jsonb_array_elements(item.allowed_dimensions) LOOP
    IF (jsonb_typeof(dim->'key')='string' AND jsonb_typeof(dim->'values')='array'
        AND jsonb_typeof(remaining->(dim->>'key'))='string'
        AND (dim->'values') ? (remaining->>(dim->>'key'))) IS NOT TRUE THEN
      RAISE EXCEPTION 'Missing or invalid dimension';
    END IF;
    remaining := remaining - (dim->>'key');
  END LOOP;
  IF remaining <> '{}' THEN RAISE EXCEPTION 'Unexpected dimension'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER observation_measure BEFORE INSERT OR UPDATE ON observations
  FOR EACH ROW EXECUTE FUNCTION check_measure();
CREATE TRIGGER target_measure BEFORE INSERT OR UPDATE ON targets
  FOR EACH ROW EXECUTE FUNCTION check_measure();

CREATE FUNCTION check_workflow() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, reporting AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM assignments a JOIN reporting_periods p USING (framework_id,reporting_year)
    WHERE a.id=NEW.assignment_id AND p.open_for_entry FOR SHARE OF p) THEN
    RAISE EXCEPTION 'Reporting period closed';
  END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.status <> 'draft' OR NEW.revision <> 1 OR NEW.changed_by <> NEW.created_by THEN
      RAISE EXCEPTION 'Start with an owned draft';
    END IF;
  ELSE
    IF (NEW.id,NEW.assignment_id,NEW.dimensions,NEW.created_by) IS DISTINCT FROM
       (OLD.id,OLD.assignment_id,OLD.dimensions,OLD.created_by) OR NEW.revision <> OLD.revision+1 THEN
      RAISE EXCEPTION 'Invalid report identity or revision';
    END IF;
    IF (NEW.value,NEW.missing_reason,NEW.notes) IS DISTINCT FROM (OLD.value,OLD.missing_reason,OLD.notes)
      AND NOT (OLD.status IN ('draft','returned') AND NEW.status=OLD.status) THEN
      RAISE EXCEPTION 'Only a separate draft or returned edit may change data';
    END IF;
    IF NOT (
      (OLD.status IN ('draft','returned') AND NEW.status IN (OLD.status,'submitted')
        AND NEW.changed_by=OLD.created_by
        AND (NEW.status='submitted' OR NEW.return_reason IS NOT DISTINCT FROM OLD.return_reason))
      OR (OLD.status='submitted' AND NEW.status='reviewed' AND NEW.changed_by=NEW.reviewed_by)
      OR (OLD.status='reviewed' AND NEW.status='approved' AND NEW.reviewed_by=OLD.reviewed_by
        AND NEW.changed_by=NEW.approved_by)
      OR (OLD.status IN ('submitted','reviewed') AND NEW.status='returned' AND NEW.changed_by<>OLD.created_by)
    ) THEN RAISE EXCEPTION 'Invalid workflow transition'; END IF;
  END IF;
  NEW.changed_at := clock_timestamp();
  RETURN NEW;
END $$;
CREATE TRIGGER observation_workflow BEFORE INSERT OR UPDATE ON observations
  FOR EACH ROW EXECUTE FUNCTION check_workflow();

CREATE FUNCTION record_revision() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, reporting AS $$
BEGIN
  INSERT INTO audit_events(observation_id,revision,actor_id,happened_at,before_data,after_data)
    VALUES(NEW.id,NEW.revision,NEW.changed_by,NEW.changed_at,to_jsonb(OLD),to_jsonb(NEW));
  RETURN NULL;
END $$;
CREATE TRIGGER observation_history AFTER INSERT OR UPDATE ON observations
  FOR EACH ROW EXECUTE FUNCTION record_revision();
REVOKE ALL ON ALL TABLES IN SCHEMA reporting FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA reporting FROM PUBLIC;
COMMIT;
