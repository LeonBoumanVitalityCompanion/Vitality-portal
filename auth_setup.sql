-- 1. Maak de profielen tabel aan
CREATE TABLE IF NOT EXISTS profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  full_name TEXT,
  avatar_url TEXT,
  must_change_password BOOLEAN DEFAULT TRUE,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Zet Row Level Security (RLS) aan
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- 3. Maak policies (wie mag wat doen)
-- Eerst oude policies verwijderen om fouten te voorkomen
DROP POLICY IF EXISTS "Profiles are viewable by everyone." ON profiles;
DROP POLICY IF EXISTS "Profiles are viewable by authenticated users" ON profiles;
DROP POLICY IF EXISTS "Users can insert their own profile." ON profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON profiles;
DROP POLICY IF EXISTS "Users can delete their own profile" ON profiles;

-- Iedereen die is ingelogd mag alle profielen zien (voor team-overzicht)
CREATE POLICY "Profiles are viewable by authenticated users" ON profiles
  FOR SELECT TO authenticated USING (true);

-- Gebruikers mogen alleen hun eigen profiel aanmaken/aanpassen
CREATE POLICY "Users can insert their own profile" ON profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update their own profile" ON profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id);

-- (Optioneel) Gebruikers mogen hun eigen profiel verwijderen als hun account wordt verwijderd
CREATE POLICY "Users can delete their own profile" ON profiles
  FOR DELETE TO authenticated USING (auth.uid() = id);

-- 4. Automatische profiel-creatie bij nieuwe gebruikers
-- Functie die een profiel aanmaakt
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, must_change_password)
  VALUES (new.id, new.raw_user_meta_data->>'full_name', true);
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger die de functie aanroept na een 'signup' in auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 5. Seed bestaande gebruikers (Heel belangrijk!)
-- Dit zorgt ervoor dat jij en je huidige collega's ook een profiel krijgen
INSERT INTO public.profiles (id, full_name, must_change_password)
SELECT id, raw_user_meta_data->>'full_name', true
FROM auth.users
ON CONFLICT (id) DO NOTHING;
