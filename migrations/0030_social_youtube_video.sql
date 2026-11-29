-- Migration 0030: Optional YouTube video URL on events and posts for lightweight click-to-load embeds & VideoObject JSON-LD
ALTER TABLE events ADD COLUMN youtube_url TEXT NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN youtube_url TEXT NOT NULL DEFAULT '';
