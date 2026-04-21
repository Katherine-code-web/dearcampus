-- Add composite unique constraint to support upsert on (unitid, cip_code, credential_level)
-- First, drop the existing primary key on cip_code (if it exists as single-column PK)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_schema = 'public' AND table_name = 'field_of_study' AND constraint_type = 'PRIMARY KEY'
  ) THEN
    EXECUTE 'ALTER TABLE public.field_of_study DROP CONSTRAINT ' ||
      (SELECT constraint_name FROM information_schema.table_constraints
       WHERE table_schema='public' AND table_name='field_of_study' AND constraint_type='PRIMARY KEY' LIMIT 1);
  END IF;
END $$;

ALTER TABLE public.field_of_study
  ADD CONSTRAINT field_of_study_pkey PRIMARY KEY (unitid, cip_code, credential_level);

-- Enable RLS with public read (no user auth in this app)
ALTER TABLE public.field_of_study ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Field of study is publicly readable" ON public.field_of_study;
CREATE POLICY "Field of study is publicly readable"
  ON public.field_of_study FOR SELECT
  USING (true);
