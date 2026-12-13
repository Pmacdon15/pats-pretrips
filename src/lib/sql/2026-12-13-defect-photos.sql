-- Defect photos: pictures a driver takes of what they found, kept in a
-- private Vercel Blob store (docs/defect-photos.md). The database keeps the
-- row; the image itself lives in Blob under `pathname` and is only ever
-- served through /api/photos/{id} to the driver who took it. Run once
-- against the database; it's safe to run again.
CREATE TABLE IF NOT EXISTS pt_defect_photos (
    id SERIAL PRIMARY KEY,
    trip_id INT NOT NULL REFERENCES PTTrips (tripId) ON DELETE CASCADE,
    driver_email VARCHAR(255) NOT NULL,
    clerk_user_id VARCHAR(64),
    -- The defect it shows, when the driver picked one; null for a general photo.
    defect VARCHAR(60),
    -- Where the JPEG is in the private Blob store.
    pathname TEXT NOT NULL,
    content_type VARCHAR(40) NOT NULL DEFAULT 'image/jpeg',
    size INT NOT NULL,
    original_size INT,
    width INT,
    height INT,
    -- "web" or the AI app that added it.
    source VARCHAR(60) NOT NULL DEFAULT 'web',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS pt_defect_photos_trip_idx
    ON pt_defect_photos (trip_id, id);
CREATE INDEX IF NOT EXISTS pt_defect_photos_driver_idx
    ON pt_defect_photos (driver_email);

-- Where defect photos go when a pre-trip is emailed: 'both' (the PDF and the
-- email), 'pdf', 'email' or 'none'. For a driver and for an organization.
-- Until this has run, photos go in both and the setting can't be changed.
ALTER TABLE pt_email_settings
    ADD COLUMN IF NOT EXISTS defect_photos VARCHAR(10) NOT NULL DEFAULT 'both';
ALTER TABLE pt_org_email_settings
    ADD COLUMN IF NOT EXISTS defect_photos VARCHAR(10) NOT NULL DEFAULT 'both';
