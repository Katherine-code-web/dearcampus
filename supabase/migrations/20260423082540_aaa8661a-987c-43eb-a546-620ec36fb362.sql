
-- =========================================================
-- 1. calibration_config: versioned tier-classifier parameters
-- =========================================================
CREATE TABLE public.calibration_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version text NOT NULL UNIQUE,
  arm text NOT NULL DEFAULT 'control',
  is_active boolean NOT NULL DEFAULT false,
  params jsonb NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_calibration_config_active ON public.calibration_config (is_active) WHERE is_active = true;
CREATE INDEX idx_calibration_config_arm ON public.calibration_config (arm);

ALTER TABLE public.calibration_config ENABLE ROW LEVEL SECURITY;

-- Active config is publicly readable so the client can fetch it on boot.
CREATE POLICY "Calibration config is publicly readable"
  ON public.calibration_config
  FOR SELECT
  USING (true);

-- No public writes — only service role (edge fns / admin) may modify.

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_calibration_config_updated_at
  BEFORE UPDATE ON public.calibration_config
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed the three A/B arms.
INSERT INTO public.calibration_config (version, arm, is_active, params, notes) VALUES
  ('v1-control-2026-04', 'control', true, '{
    "internationalPenalty": 0.75,
    "competitiveMajorPenalty": 0.85,
    "competitiveMajors": ["Computer Science & IT", "Engineering", "Business/Management & MBA"],
    "safetyThreshold": 0.55,
    "targetMinThreshold": 0.30,
    "targetMaxThreshold": 0.54,
    "eliteNeverSafetyAdmitCutoff": 0.20,
    "selectiveIntlNeverSafetyCutoff": 0.35,
    "profileFitWeight": 0.50,
    "admitRateWeight": 0.50
  }'::jsonb, 'Baseline calibration matching shipped defaults.'),
  ('v1-conservative-2026-04', 'conservative', false, '{
    "internationalPenalty": 0.70,
    "competitiveMajorPenalty": 0.80,
    "competitiveMajors": ["Computer Science & IT", "Engineering", "Business/Management & MBA"],
    "safetyThreshold": 0.55,
    "targetMinThreshold": 0.30,
    "targetMaxThreshold": 0.54,
    "eliteNeverSafetyAdmitCutoff": 0.20,
    "selectiveIntlNeverSafetyCutoff": 0.35,
    "profileFitWeight": 0.50,
    "admitRateWeight": 0.50
  }'::jsonb, 'Stronger international + competitive-major penalties.'),
  ('v1-balanced-plus-2026-04', 'balanced_plus', false, '{
    "internationalPenalty": 0.80,
    "competitiveMajorPenalty": 0.88,
    "competitiveMajors": ["Computer Science & IT", "Engineering", "Business/Management & MBA"],
    "safetyThreshold": 0.55,
    "targetMinThreshold": 0.30,
    "targetMaxThreshold": 0.54,
    "eliteNeverSafetyAdmitCutoff": 0.20,
    "selectiveIntlNeverSafetyCutoff": 0.35,
    "profileFitWeight": 0.50,
    "admitRateWeight": 0.50
  }'::jsonb, 'Lighter penalties — more inclusive Safety/Target labeling.');

-- =========================================================
-- 2. match_events: privacy-safe telemetry
-- =========================================================
CREATE TABLE public.match_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id text NOT NULL,
  event_type text NOT NULL,
  experiment_arm text NOT NULL DEFAULT 'control',
  config_version text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_match_events_request_id ON public.match_events (request_id);
CREATE INDEX idx_match_events_event_type ON public.match_events (event_type);
CREATE INDEX idx_match_events_arm ON public.match_events (experiment_arm);
CREATE INDEX idx_match_events_created_at ON public.match_events (created_at DESC);

ALTER TABLE public.match_events ENABLE ROW LEVEL SECURITY;

-- Anyone (incl. anon) may insert telemetry; payload must remain PII-free
-- (enforced client-side + by code review — this table is append-only).
CREATE POLICY "Anyone can insert match events"
  ON public.match_events
  FOR INSERT
  WITH CHECK (true);

-- Reads are restricted to service role for aggregation jobs only.
-- No SELECT policy → no one can read via anon/auth client.
