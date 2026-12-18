-- ====================================================================
-- SQL UPDATE: Flexibele RLS-regels voor de To-Do lijst
-- Hiermee kan elk ingelogd teamlid taken bekijken, toevoegen,
-- afvinken en verwijderen, ongeacht wie de taak heeft aangemaakt.
-- ====================================================================

-- 1. Verwijder de oude, te strikte policies
DROP POLICY IF EXISTS "Eigenaar mag todo bijwerken" ON todos;
DROP POLICY IF EXISTS "Eigenaar mag todo verwijderen" ON todos;
DROP POLICY IF EXISTS "Ingelogde gebruikers mogen todos aanmaken" ON todos;
DROP POLICY IF EXISTS "Ingelogde gebruikers mogen todos zien" ON todos;

DROP POLICY IF EXISTS "Ingelogde gebruikers mogen todos bijwerken" ON todos;
DROP POLICY IF EXISTS "Ingelogde gebruikers mogen todos verwijderen" ON todos;

-- 2. Maak de nieuwe, flexibele en collaboratieve policies aan
-- Zien (SELECT): Iedereen die ingelogd is mag alle to-do's zien
CREATE POLICY "Ingelogde gebruikers mogen todos zien"
  ON todos FOR SELECT
  USING (auth.role() = 'authenticated');

-- Aanmaken (INSERT): Iedereen die ingelogd is mag to-do's toevoegen
CREATE POLICY "Ingelogde gebruikers mogen todos aanmaken"
  ON todos FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

-- Afvinken/Bijwerken (UPDATE): Iedereen die ingelogd is mag to-do's bewerken/afvinken
CREATE POLICY "Ingelogde gebruikers mogen todos bijwerken"
  ON todos FOR UPDATE
  USING (auth.role() = 'authenticated');

-- Verwijderen (DELETE): Iedereen die ingelogd is mag to-do's verwijderen
CREATE POLICY "Ingelogde gebruikers mogen todos verwijderen"
  ON todos FOR DELETE
  USING (auth.role() = 'authenticated');
