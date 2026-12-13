-- Adds the supplier "Description of Services" field.
-- Nullable at DB level so existing suppliers stay valid; the app enforces it on new suppliers.
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS description TEXT;
