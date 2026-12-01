-- ============================================================================
-- Streak abuse guards
-- ============================================================================
-- A user backfilled 19 fake reading days (dated before their account existed)
-- by passing arbitrary dates to increment_reading_log. The same hole exists on
-- every table that feeds streaks, because clients write them directly:
--   * reading_log          — any date, any chapter count
--   * reading_activity     — any date
--   * streak_freeze_uses   — any date, and the token was only decremented by a
--                            separate RPC the client could simply skip
--
-- These BEFORE triggers apply to end users only (auth.role() = 'authenticated');
-- service-role/admin maintenance is unaffected. The client sends its local
-- date, which is within ±1 day of UTC current_date everywhere on Earth.
-- ============================================================================
BEGIN;

-- ── reading_log ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._guard_reading_log()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.role() = 'authenticated' THEN
    IF NEW.date < current_date - 1 OR NEW.date > current_date + 1 THEN
      RAISE EXCEPTION 'reading_log: date % is outside the allowed window', NEW.date
        USING ERRCODE = 'check_violation';
    END IF;
    -- 1,189 chapters is the whole Bible; anything above that in one day is fake.
    NEW.chapters_read := LEAST(GREATEST(COALESCE(NEW.chapters_read, 0), 0), 1189);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_reading_log ON public.reading_log;
CREATE TRIGGER trg_guard_reading_log
  BEFORE INSERT OR UPDATE ON public.reading_log
  FOR EACH ROW EXECUTE FUNCTION public._guard_reading_log();

-- ── reading_activity ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._guard_reading_activity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.role() = 'authenticated'
     AND (NEW.activity_date < current_date - 1 OR NEW.activity_date > current_date + 1) THEN
    RAISE EXCEPTION 'reading_activity: date % is outside the allowed window', NEW.activity_date
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_reading_activity ON public.reading_activity;
CREATE TRIGGER trg_guard_reading_activity
  BEFORE INSERT OR UPDATE ON public.reading_activity
  FOR EACH ROW EXECUTE FUNCTION public._guard_reading_activity();

-- ── streak_freeze_uses ─────────────────────────────────────────────────────
-- Spending a token now happens atomically with the insert. A freeze covers a
-- missed recent day: local "yesterday" is between UTC current_date - 2 and
-- current_date depending on timezone.
CREATE OR REPLACE FUNCTION public._guard_streak_freeze()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tokens int;
BEGIN
  IF auth.role() <> 'authenticated' THEN RETURN NEW; END IF;

  IF NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'streak_freeze_uses: can only freeze your own streak'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.used_date < current_date - 2 OR NEW.used_date > current_date THEN
    RAISE EXCEPTION 'streak_freeze_uses: date % is outside the allowed window', NEW.used_date
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT freeze_tokens INTO v_tokens FROM public.profiles WHERE id = NEW.user_id FOR UPDATE;
  IF COALESCE(v_tokens, 0) <= 0 THEN
    RAISE EXCEPTION 'streak_freeze_uses: no freeze tokens left'
      USING ERRCODE = 'check_violation';
  END IF;
  UPDATE public.profiles SET freeze_tokens = v_tokens - 1 WHERE id = NEW.user_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_streak_freeze ON public.streak_freeze_uses;
CREATE TRIGGER trg_guard_streak_freeze
  BEFORE INSERT ON public.streak_freeze_uses
  FOR EACH ROW EXECUTE FUNCTION public._guard_streak_freeze();

-- The insert trigger now spends the token. Keep the old RPC as a no-op so
-- clients still running the previous bundle don't double-decrement (it also
-- accepted any p_user_id, letting anyone burn someone else's tokens).
CREATE OR REPLACE FUNCTION public.decrement_freeze_token(p_user_id uuid)
RETURNS void
LANGUAGE sql
SET search_path = public, pg_temp
AS $$ SELECT NULL::void; $$;

COMMIT;

-- ============================================================================
-- ROLLBACK:
--   DROP TRIGGER IF EXISTS trg_guard_reading_log ON public.reading_log;
--   DROP TRIGGER IF EXISTS trg_guard_reading_activity ON public.reading_activity;
--   DROP TRIGGER IF EXISTS trg_guard_streak_freeze ON public.streak_freeze_uses;
--   DROP FUNCTION IF EXISTS public._guard_reading_log(), public._guard_reading_activity(),
--     public._guard_streak_freeze();
--   and restore decrement_freeze_token's previous body (pg_get_functiondef
--   before applying this migration).
-- ============================================================================
