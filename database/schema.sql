-- ============================================================================
-- Haze Editorial — PostgreSQL / Relational Database Schema (DDL)
-- Sinkron dengan firebase-blueprint.json & TypeScript DTO (src/types/editorial.ts)
-- ============================================================================

CREATE TABLE IF NOT EXISTS roles (
  id VARCHAR(60) PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  description VARCHAR(300) NOT NULL DEFAULT '',
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admins (
  user_id VARCHAR(128) PRIMARY KEY,
  email VARCHAR(180) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(128) PRIMARY KEY,
  uid VARCHAR(128) NOT NULL UNIQUE,
  display_name VARCHAR(100) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  role_id VARCHAR(60) NOT NULL REFERENCES roles(id) ON UPDATE CASCADE,
  department VARCHAR(80) NOT NULL DEFAULT 'Editorial Desk',
  bio VARCHAR(500) NOT NULL DEFAULT '',
  avatar_url VARCHAR(300) NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'suspended')),
  articles_count INTEGER NOT NULL DEFAULT 0 CHECK (articles_count >= 0),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_private_pii (
  user_id VARCHAR(128) PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  owner_id VARCHAR(128) NOT NULL UNIQUE,
  encrypted_email VARCHAR(512) NOT NULL,
  encrypted_phone VARCHAR(512) NOT NULL DEFAULT '',
  encrypted_address VARCHAR(1024) NOT NULL DEFAULT '',
  encrypted_national_id VARCHAR(512) NOT NULL DEFAULT '',
  encryption_algo VARCHAR(32) NOT NULL DEFAULT 'AES-256-GCM',
  key_version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rubric_categories (
  id VARCHAR(128) PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  slug VARCHAR(100) NOT NULL UNIQUE,
  description VARCHAR(240) NOT NULL DEFAULT '',
  color_hex VARCHAR(16) NOT NULL DEFAULT '#10B981',
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS articles (
  id VARCHAR(128) PRIMARY KEY,
  author_id VARCHAR(128) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  author_name VARCHAR(100) NOT NULL,
  title VARCHAR(200) NOT NULL,
  slug VARCHAR(220) NOT NULL UNIQUE,
  category_id VARCHAR(128) REFERENCES rubric_categories(id) ON DELETE SET NULL,
  category VARCHAR(80) NOT NULL,
  category_slug VARCHAR(100) NOT NULL,
  excerpt VARCHAR(400) NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  cover_image VARCHAR(300) NOT NULL DEFAULT '',
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  seo_title VARCHAR(160) NOT NULL DEFAULT '',
  seo_description VARCHAR(320) NOT NULL DEFAULT '',
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'review', 'published', 'archived')),
  views INTEGER NOT NULL DEFAULT 0 CHECK (views >= 0),
  read_time_min INTEGER NOT NULL DEFAULT 1 CHECK (read_time_min >= 1 AND read_time_min <= 120),
  published_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS static_pages (
  id VARCHAR(128) PRIMARY KEY,
  author_id VARCHAR(128) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  author_name VARCHAR(100) NOT NULL,
  title VARCHAR(160) NOT NULL,
  slug VARCHAR(100) NOT NULL UNIQUE,
  meta_description VARCHAR(320) NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  template VARCHAR(30) NOT NULL DEFAULT 'standard' CHECK (template IN ('standard', 'editorial_info', 'legal')),
  show_in_menu BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS guides (
  id VARCHAR(128) PRIMARY KEY,
  slug VARCHAR(120) NOT NULL UNIQUE,
  title VARCHAR(160) NOT NULL,
  category VARCHAR(40) NOT NULL CHECK (category IN ('editorial', 'database', 'security', 'seo_ads', 'api')),
  summary VARCHAR(320) NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  target_role VARCHAR(60) NOT NULL DEFAULT 'all',
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  author_id VARCHAR(128) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  author_name VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gallery_assets (
  id VARCHAR(128) PRIMARY KEY,
  owner_id VARCHAR(128) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  owner_name VARCHAR(100) NOT NULL,
  title VARCHAR(120) NOT NULL,
  category VARCHAR(30) NOT NULL CHECK (category IN ('Editorial', 'Newsroom', 'Portraits', 'Events')),
  image_url VARCHAR(300) NOT NULL,
  alt_text VARCHAR(160) NOT NULL DEFAULT '',
  dimensions VARCHAR(40) NOT NULL DEFAULT '1600 x 1200',
  mime_type VARCHAR(60) NOT NULL DEFAULT 'image/jpeg',
  file_size_kb INTEGER NOT NULL DEFAULT 0 CHECK (file_size_kb >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ad_slots (
  id VARCHAR(128) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  format_type VARCHAR(20) NOT NULL CHECK (format_type IN ('html_size', 'manual_image')),
  placement VARCHAR(30) NOT NULL CHECK (placement IN ('header_banner', 'sidebar_rect', 'in_article', 'footer_banner')),
  size_preset VARCHAR(20) NOT NULL CHECK (size_preset IN ('728x90', '300x250', '336x280', '160x600', '320x100', '970x250', 'responsive', 'custom')),
  width INTEGER NOT NULL CHECK (width >= 100 AND width <= 1200),
  height INTEGER NOT NULL CHECK (height >= 50 AND height <= 900),
  responsive BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  adsense_client_id VARCHAR(32) NOT NULL DEFAULT '',
  adsense_slot_id VARCHAR(32) NOT NULL DEFAULT '',
  adsense_format VARCHAR(20) NOT NULL DEFAULT 'auto',
  full_width_responsive BOOLEAN NOT NULL DEFAULT TRUE,
  sanitized_html_snippet VARCHAR(600) NOT NULL DEFAULT '',
  image_url VARCHAR(300) NOT NULL DEFAULT '',
  target_url VARCHAR(500) NOT NULL DEFAULT '',
  alt_text VARCHAR(140) NOT NULL DEFAULT '',
  sponsor_label VARCHAR(40) NOT NULL DEFAULT 'Sponsored',
  impressions_count INTEGER NOT NULL DEFAULT 0 CHECK (impressions_count >= 0),
  clicks_count INTEGER NOT NULL DEFAULT 0 CHECK (clicks_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS site_header_settings (
  id VARCHAR(64) PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  gsc_verification_token VARCHAR(128) NOT NULL DEFAULT '',
  ga_measurement_id VARCHAR(32) NOT NULL DEFAULT '',
  adsense_client_id VARCHAR(32) NOT NULL DEFAULT '',
  custom_meta_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by VARCHAR(100) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS site_profiles (
  id VARCHAR(64) PRIMARY KEY,
  media_name VARCHAR(80) NOT NULL,
  tagline VARCHAR(160) NOT NULL DEFAULT '',
  logo_url VARCHAR(300) NOT NULL DEFAULT '',
  icon_url VARCHAR(300) NOT NULL DEFAULT '',
  header_menu JSONB NOT NULL DEFAULT '[]'::jsonb,
  page_menu JSONB NOT NULL DEFAULT '[]'::jsonb,
  contact_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  social_media JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by VARCHAR(100) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id VARCHAR(128) PRIMARY KEY,
  channel VARCHAR(40) NOT NULL CHECK (channel IN ('breaking-news', 'investigative', 'tech-desk', 'culture')),
  sender_id VARCHAR(128) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_name VARCHAR(100) NOT NULL,
  sender_role VARCHAR(60) NOT NULL,
  content VARCHAR(1000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mail_messages (
  id VARCHAR(128) PRIMARY KEY,
  owner_id VARCHAR(128) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  folder VARCHAR(20) NOT NULL CHECK (folder IN ('inbox', 'sent', 'archive')),
  from_name VARCHAR(100) NOT NULL,
  from_email VARCHAR(180) NOT NULL,
  to_email VARCHAR(180) NOT NULL,
  subject VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  unread BOOLEAN NOT NULL DEFAULT TRUE,
  priority VARCHAR(20) NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'urgent')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(128) PRIMARY KEY,
  recipient_id VARCHAR(128) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(20) NOT NULL CHECK (type IN ('article', 'user', 'security', 'chat', 'mail')),
  title VARCHAR(120) NOT NULL,
  message VARCHAR(300) NOT NULL,
  actor_name VARCHAR(100) NOT NULL DEFAULT 'System',
  read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for query optimization
CREATE INDEX IF NOT EXISTS idx_users_role_id ON users(role_id);
CREATE INDEX IF NOT EXISTS idx_articles_status_published_at ON articles(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_category_slug ON articles(category_slug);
CREATE INDEX IF NOT EXISTS idx_articles_author_id ON articles(author_id);
CREATE INDEX IF NOT EXISTS idx_static_pages_slug ON static_pages(slug);
CREATE INDEX IF NOT EXISTS idx_guides_category_sort ON guides(category, sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_ad_slots_placement_active ON ad_slots(placement, active);
CREATE INDEX IF NOT EXISTS idx_chat_messages_channel_created ON chat_messages(channel, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mail_messages_owner_folder ON mail_messages(owner_id, folder);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_read ON notifications(recipient_id, read);
