ALTER TABLE site_updates
  ADD COLUMN IF NOT EXISTS images jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'site_updates_images_array_check'
      AND conrelid = 'site_updates'::regclass
  ) THEN
    ALTER TABLE site_updates
      ADD CONSTRAINT site_updates_images_array_check
      CHECK (jsonb_typeof(images) = 'array');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS site_page_access (
  page_key varchar(40) PRIMARY KEY,
  label varchar(120) NOT NULL,
  path_pattern varchar(180) NOT NULL,
  restricted boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO site_page_access (page_key, label, path_pattern) VALUES
  ('home', 'Home', '/'),
  ('launcher', 'Launcher', '/launcher'),
  ('games', 'Games', '/games'),
  ('newswire', 'Newswire', '/newswire'),
  ('videos', 'Videos', '/videos'),
  ('soundtracks', 'Soundtracks', '/soundtracks'),
  ('whatsnew', 'What’s new', '/whatsnew'),
  ('careers', 'Careers', '/careers'),
  ('support', 'Support', '/support'),
  ('about', 'About', '/about'),
  ('specialthanks', 'Special Thanks', '/specialthanks'),
  ('search', 'Search', '/search'),
  ('presskit', 'Press Kit', '/presskit'),
  ('privacy', 'Privacy', '/privacy'),
  ('terms', 'Terms', '/terms'),
  ('cookies', 'Cookies', '/cookies'),
  ('accessibility', 'Accessibility', '/accessibility'),
  ('wishlist', 'Wishlist', '/wishlist'),
  ('library', 'Library', '/library'),
  ('account', 'Account', '/account'),
  ('publicProfile', 'Public profiles', '/profile/:username')
ON CONFLICT (page_key) DO UPDATE
  SET label = EXCLUDED.label,
      path_pattern = EXCLUDED.path_pattern;
