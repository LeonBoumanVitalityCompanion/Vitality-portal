-- SQL Script om accounts aan te maken voor collega's
-- Dit script voegt de gebruikers toe aan de authenticatie-tabel van Supabase.
-- Het wachtwoord voor iedereen is: Vitality2027!

INSERT INTO auth.users (
  instance_id, 
  id, 
  aud, 
  role, 
  email, 
  encrypted_password, 
  email_confirmed_at, 
  recovery_sent_at, 
  last_sign_in_at, 
  raw_app_meta_data, 
  raw_user_meta_data, 
  created_at, 
  updated_at, 
  confirmation_token, 
  email_change, 
  email_change_token_new, 
  recovery_token
)
VALUES
  (
    '00000000-0000-0000-0000-000000000000', 
    gen_random_uuid(), 
    'authenticated', 
    'authenticated', 
    'n.kwetters@vitalitycompanion.com', 
    crypt('Vitality2027!', gen_salt('bf')), 
    now(), 
    NULL, 
    NULL, 
    '{"provider":"email","providers":["email"]}', 
    '{"full_name":"N. Kwetters"}', 
    now(), 
    now(), 
    '', 
    '', 
    '', 
    ''
  ),
  (
    '00000000-0000-0000-0000-000000000000', 
    gen_random_uuid(), 
    'authenticated', 
    'authenticated', 
    'k.sack@vitalitycompanion.com', 
    crypt('Vitality2027!', gen_salt('bf')), 
    now(), 
    NULL, 
    NULL, 
    '{"provider":"email","providers":["email"]}', 
    '{"full_name":"K. Sack"}', 
    now(), 
    now(), 
    '', 
    '', 
    '', 
    ''
  ),
  (
    '00000000-0000-0000-0000-000000000000', 
    gen_random_uuid(), 
    'authenticated', 
    'authenticated', 
    'r.menneken@vitalitycompanion.com', 
    crypt('Vitality2027!', gen_salt('bf')), 
    now(), 
    NULL, 
    NULL, 
    '{"provider":"email","providers":["email"]}', 
    '{"full_name":"R. Menneken"}', 
    now(), 
    now(), 
    '', 
    '', 
    '', 
    ''
  );

-- OPMERKING: De 'profiles' tabel wordt automatisch bijgewerkt door de trigger 
-- die we in de vorige stap hebben aangemaakt. Iedereen zal bij de eerste 
-- inlog gevraagd worden hun wachtwoord te wijzigen.
