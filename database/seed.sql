-- ============================================================================
-- Haze Editorial — Idempotent Database Seed SQL
-- Jalankan setelah database/schema.sql (aman dijalankan berulang kali)
-- ============================================================================

BEGIN;

-- 1. Roles & RBAC Matrix
INSERT INTO roles (id, name, description, permissions, is_system, created_at, updated_at)
VALUES
  (
    'super_admin',
    'Super Admin',
    'Tata kelola penuh platform, pengawasan kunci enkripsi AES-256-GCM, dan kontrol kebijakan RBAC.',
    '["users:read","users:write","users:delete","users:decrypt_pii","roles:read","roles:manage","articles:read","articles:write","articles:publish","gallery:manage","analytics:read","chat:send","mail:send","settings:manage","seo:manage","ads:manage"]'::jsonb,
    TRUE,
    NOW(),
    NOW()
  ),
  (
    'managing_editor',
    'Managing Editor',
    'Menyetujui draf editorial, menerbitkan berita, mengelola SEO/iklan, dan mengawasi kontributor.',
    '["users:read","users:write","users:decrypt_pii","roles:read","articles:read","articles:write","articles:publish","gallery:manage","analytics:read","chat:send","mail:send","settings:manage","seo:manage","ads:manage"]'::jsonb,
    TRUE,
    NOW(),
    NOW()
  ),
  (
    'senior_journalist',
    'Senior Journalist',
    'Menulis liputan investigasi, mengunggah media redaksi, dan menerbitkan artikel meja liputan.',
    '["users:read","articles:read","articles:write","articles:publish","gallery:manage","analytics:read","chat:send","mail:send","settings:manage"]'::jsonb,
    TRUE,
    NOW(),
    NOW()
  ),
  (
    'contributor',
    'Contributor',
    'Mengirim draf artikel untuk ditinjau editor dan berkolaborasi di kanal redaksi.',
    '["articles:read","articles:write","chat:send","mail:send","settings:manage"]'::jsonb,
    TRUE,
    NOW(),
    NOW()
  ),
  (
    'subscriber',
    'Subscriber',
    'Profil pembaca terautentikasi dengan akses berita terbit dan pengaturan akun.',
    '["articles:read","settings:manage"]'::jsonb,
    TRUE,
    NOW(),
    NOW()
  )
ON CONFLICT (id) DO NOTHING;

-- 2. Users & Admins
INSERT INTO users (id, uid, display_name, email, role_id, department, bio, avatar_url, status, articles_count, last_active_at, created_at, updated_at)
VALUES
  ('usr_admin', 'usr_admin', 'Aceh Market Admin', 'acehmarket.kontak@gmail.com', 'super_admin', 'Editorial Governance', 'Administrator utama platform Haze Editorial.', '/src/assets/images/avatar_editor_chief_1795834434021.jpg', 'active', 5, NOW(), NOW(), NOW()),
  ('usr_nadia', 'usr_nadia', 'Nadia Kusuma', 'nadia.kusuma@haze.press', 'managing_editor', 'National Desk', 'Managing Editor memimpin transformasi digital dan jurnalisme data investigasi.', '/src/assets/images/avatar_editor_chief_1795834434021.jpg', 'active', 42, NOW(), NOW(), NOW()),
  ('usr_rafael', 'usr_rafael', 'Rafael Santoso', 'rafael.santoso@haze.press', 'senior_journalist', 'Technology & Policy', 'Koresponden senior untuk tata kelola AI, keamanan siber, dan startup Asia Tenggara.', '', 'active', 29, NOW(), NOW(), NOW()),
  ('usr_clara', 'usr_clara', 'Clara Wijaya', 'clara.wijaya@haze.press', 'senior_journalist', 'Investigative Unit', 'Jurnalis data khusus transparansi pengadaan publik dan kebijakan iklim.', '', 'active', 19, NOW(), NOW(), NOW()),
  ('usr_dimas', 'usr_dimas', 'Dimas Pratama', 'dimas.pratama@haze.press', 'contributor', 'Culture & Media', 'Kolumnis budaya dan produser podcast media independen.', '', 'invited', 8, NOW(), NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO admins (user_id, email, created_at)
VALUES ('usr_admin', 'acehmarket.kontak@gmail.com', NOW())
ON CONFLICT (user_id) DO NOTHING;

-- 3. Isolated Encrypted PII (Ciphertext AES-256-GCM placeholder format)
INSERT INTO user_private_pii (user_id, owner_id, encrypted_email, encrypted_phone, encrypted_address, encrypted_national_id, encryption_algo, key_version, updated_at)
VALUES
  ('usr_admin', 'usr_admin', 'enc:v1:seed0001:tag0001:admin_email_ciphertext', 'enc:v1:seed0001:tag0001:admin_phone_ciphertext', 'enc:v1:seed0001:tag0001:admin_addr_ciphertext', 'enc:v1:seed0001:tag0001:admin_nid_ciphertext', 'AES-256-GCM', 1, NOW()),
  ('usr_nadia', 'usr_nadia', 'enc:v1:seed0002:tag0002:nadia_email_ciphertext', 'enc:v1:seed0002:tag0002:nadia_phone_ciphertext', 'enc:v1:seed0002:tag0002:nadia_addr_ciphertext', 'enc:v1:seed0002:tag0002:nadia_nid_ciphertext', 'AES-256-GCM', 1, NOW()),
  ('usr_rafael', 'usr_rafael', 'enc:v1:seed0003:tag0003:rafael_email_ciphertext', 'enc:v1:seed0003:tag0003:rafael_phone_ciphertext', 'enc:v1:seed0003:tag0003:rafael_addr_ciphertext', 'enc:v1:seed0003:tag0003:rafael_nid_ciphertext', 'AES-256-GCM', 1, NOW()),
  ('usr_clara', 'usr_clara', 'enc:v1:seed0004:tag0004:clara_email_ciphertext', 'enc:v1:seed0004:tag0004:clara_phone_ciphertext', 'enc:v1:seed0004:tag0004:clara_addr_ciphertext', 'enc:v1:seed0004:tag0004:clara_nid_ciphertext', 'AES-256-GCM', 1, NOW()),
  ('usr_dimas', 'usr_dimas', 'enc:v1:seed0005:tag0005:dimas_email_ciphertext', 'enc:v1:seed0005:tag0005:dimas_phone_ciphertext', 'enc:v1:seed0005:tag0005:dimas_addr_ciphertext', 'enc:v1:seed0005:tag0005:dimas_nid_ciphertext', 'AES-256-GCM', 1, NOW())
ON CONFLICT (user_id) DO NOTHING;

-- 4. Rubric Categories
INSERT INTO rubric_categories (id, name, slug, description, color_hex, sort_order, is_active, created_at, updated_at)
VALUES
  ('cat_breaking', 'Breaking News', 'breaking-news', 'Laporan cepat peristiwa terkini dan pembaruan redaksi mendesak.', '#EF4444', 1, TRUE, NOW(), NOW()),
  ('cat_tech', 'Technology', 'technology', 'Liputan infrastruktur digital, kecerdasan buatan, dan keamanan siber.', '#10B981', 2, TRUE, NOW(), NOW()),
  ('cat_investigative', 'Investigative', 'investigative', 'Jurnalisme data mendalam, transparansi publik, dan liputan investigasi.', '#0EA5E9', 3, TRUE, NOW(), NOW()),
  ('cat_policy', 'Policy', 'policy', 'Analisis regulasi media, kebijakan publik, dan tata kelola digital.', '#8B5CF6', 4, TRUE, NOW(), NOW()),
  ('cat_culture', 'Culture', 'culture', 'Ekosistem media independen, podcast, dan budaya digital.', '#F59E0B', 5, TRUE, NOW(), NOW()),
  ('cat_opinion', 'Opinion', 'opinion', 'Tajuk rencana, esai kolomnis, dan sudut pandang pakar.', '#64748B', 6, TRUE, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

-- 5. Editorial Articles
INSERT INTO articles (id, author_id, author_name, title, slug, category_id, category, category_slug, excerpt, body, cover_image, tags, seo_title, seo_description, is_featured, status, views, read_time_min, published_at, created_at, updated_at)
VALUES
  (
    'art_101',
    'usr_nadia',
    'Nadia Kusuma',
    'Arsitektur Microservices untuk Portal Berita Skala Nasional',
    'arsitektur-microservices-portal-berita-skala-nasional',
    'cat_tech',
    'Technology',
    'technology',
    'Bagaimana pemisahan layanan autentikasi, CMS redaksi, dan gateway notifikasi WebSocket menjaga uptime saat breaking news.',
    '<p>Portal berita modern menghadapi lonjakan trafik hingga sepuluh kali lipat saat peristiwa besar terjadi. Dengan memisahkan layanan Auth, Manajemen Pengguna, Redaksi Artikel, dan Notifikasi Real-time ke dalam modul terstruktur, tim teknik dapat melakukan scaling secara independen.</p>',
    '/src/assets/images/gallery_newsroom_desk_1795834434436.jpg',
    '["microservices","arsitektur","keamanan-data"]'::jsonb,
    'Arsitektur Microservices Portal Berita | Haze Editorial',
    'Panduan arsitektur backend media skala nasional dengan enkripsi AES-256-GCM dan WebSocket.',
    TRUE,
    'published',
    27420,
    6,
    NOW(),
    NOW(),
    NOW()
  ),
  (
    'art_102',
    'usr_clara',
    'Clara Wijaya',
    'Kedaulatan Data Jurnalis: Enkripsi PII & Keamanan Sumber',
    'kedaulatan-data-jurnalis-enkripsi-pii',
    'cat_investigative',
    'Investigative',
    'investigative',
    'Standar perlindungan identitas narasumber dan koresponden lapangan melalui enkripsi tingkat kolom dan audit RBAC.',
    '<p>Keamanan data pribadi jurnalis dan narasumber merupakan fondasi kebebasan pers digital. Sistem redaksi memisahkan profil publik penulis dari data PII sensitif dengan enkripsi AES-256-GCM.</p>',
    '/src/assets/images/gallery_press_summit_1795834434700.jpg',
    '["investigasi","enkripsi-pii","kebebasan-pers"]'::jsonb,
    'Kedaulatan Data Jurnalis & Enkripsi PII',
    'Standar keamanan data pribadi koresponden menggunakan AES-256-GCM dan RBAC.',
    TRUE,
    'published',
    22180,
    8,
    NOW(),
    NOW(),
    NOW()
  ),
  (
    'art_103',
    'usr_rafael',
    'Rafael Santoso',
    'Transformasi Ruang Redaksi Hibrida dan Kolaborasi Real-Time',
    'transformasi-ruang-redaksi-hibrida-real-time',
    'cat_policy',
    'Policy',
    'policy',
    'Mengukur efektivitas kanal WebSocket dan pembaruan status naskah instan di 14 biro daerah.',
    '<p>Koordinasi antara reporter lapangan, editor desk, dan tim multimedia membutuhkan latensi komunikasi di bawah satu detik melalui kanal WebSocket terintegrasi.</p>',
    '/src/assets/images/gallery_city_architecture_1795834433947.jpg',
    '["redaksi-hibrida","websocket","kolaborasi"]'::jsonb,
    'Ruang Redaksi Hibrida Real-Time',
    'Kolaborasi lintas biro daerah menggunakan notifikasi WebSocket.',
    FALSE,
    'published',
    15890,
    5,
    NOW(),
    NOW(),
    NOW()
  ),
  (
    'art_104',
    'usr_dimas',
    'Dimas Pratama',
    'Kebangkitan Podcast Investigasi di Ekosistem Media Independen',
    'kebangkitan-podcast-investigasi-media-independen',
    'cat_culture',
    'Culture',
    'culture',
    'Liputan audio mendalam kini menjadi kanal retensi pembaca muda tertinggi sepanjang 2026.',
    '<p>Ruang studio audio kini berdampingan langsung dengan meja redaksi teks dan menghasilkan tingkat penyelesaian baca 42% lebih tinggi.</p>',
    '/src/assets/images/gallery_studio_podcast_1795834434264.jpg',
    '["podcast","media-independen","audio"]'::jsonb,
    'Kebangkitan Podcast Investigasi 2026',
    'Tren retensi pembaca muda melalui format audio dan wawancara mendalam.',
    FALSE,
    'review',
    4120,
    4,
    NULL,
    NOW(),
    NOW()
  )
ON CONFLICT (id) DO NOTHING;

-- 6. Static Pages
INSERT INTO static_pages (id, author_id, author_name, title, slug, meta_description, body, template, show_in_menu, sort_order, status, published_at, created_at, updated_at)
VALUES
  (
    'page_about',
    'usr_nadia',
    'Nadia Kusuma',
    'Tentang Redaksi Haze Editorial',
    'tentang-redaksi',
    'Profil ruang redaksi, standar verifikasi berita, dan arsitektur keamanan Haze Editorial.',
    '<h2>Tentang Kami</h2><p>Haze Editorial adalah platform pemberitaan independen yang mengutamakan akurasi jurnalistik dan perlindungan data kontributor berbasis enkripsi <strong>AES-256-GCM</strong>.</p>',
    'editorial_info',
    TRUE,
    1,
    'published',
    NOW(),
    NOW(),
    NOW()
  ),
  (
    'page_cyber_guidelines',
    'usr_nadia',
    'Nadia Kusuma',
    'Pedoman Pemberitaan Media Siber',
    'pedoman-media-siber',
    'Kode etik, mekanisme hak jawab, dan verifikasi fakta sesuai standar pers nasional.',
    '<h2>Standar Verifikasi &amp; Hak Jawab</h2><p>Setiap berita yang diterbitkan melewati proses pemeriksaan fakta berlapis oleh Managing Editor sebelum siaran publik.</p>',
    'legal',
    TRUE,
    2,
    'published',
    NOW(),
    NOW(),
    NOW()
  ),
  (
    'page_guide_editorial',
    'usr_admin',
    'Aceh Market Admin',
    'Panduan Operasional & Database Redaksi',
    'panduan-redaksi',
    'Dokumentasi alur penulisan berita, manajemen rubrik, enkripsi PII, serta struktur field database.',
    '<h2>Panduan Cepat Redaksi</h2><p>Gunakan menu Editor untuk menulis naskah, Table Builder untuk membuat tabel data responsif, serta halaman Panduan &amp; SQL untuk melihat kamus field database dan skrip seed.</p>',
    'editorial_info',
    TRUE,
    3,
    'published',
    NOW(),
    NOW(),
    NOW()
  )
ON CONFLICT (id) DO NOTHING;

-- 7. Guides (Laman Panduan Knowledge Base)
INSERT INTO guides (id, slug, title, category, summary, body, target_role, sort_order, is_published, author_id, author_name, created_at, updated_at)
VALUES
  (
    'guide_editorial_workflow',
    'alur-kerja-penulisan-dan-penerbitan',
    'Alur Kerja Penulisan, Review, dan Penerbitan Berita',
    'editorial',
    'Panduan langkah demi langkah dari pembuatan draf, pemilihan rubrik & slug, penyisipan tabel, hingga status published.',
    '<h3>1. Membuat &amp; Mengelola Draf</h3><p>Buka menu <strong>Newsroom Apps → Editor</strong>, isi judul berita, pilih rubrik aktif, tambahkan maksimal 10 tag topik, lalu tulis naskah menggunakan editor WYSIWYG. Kontributor menyimpan naskah dengan status <code>draft</code> atau <code>review</code>.</p><h3>2. Pemeriksaan &amp; Penerbitan</h3><p>Managing Editor atau Senior Journalist meninjau naskah, melengkapi gambar sampul dari Galeri, lalu menekan tombol <strong>Terbitkan</strong>. Setiap pembaruan status memicu notifikasi real-time ke ruang redaksi.</p>',
    'all',
    1,
    TRUE,
    'usr_admin',
    'Aceh Market Admin',
    NOW(),
    NOW()
  ),
  (
    'guide_database_schema',
    'struktur-database-dan-seed-sql',
    'Struktur Field Database, Firestore Blueprint & Seed SQL',
    'database',
    'Penjelasan pemetaan 15 entitas database antara Cloud Firestore dan skema SQL relasional lengkap dengan skrip seed idempoten.',
    '<h3>Sinkronisasi Firestore &amp; SQL</h3><p>Seluruh entitas aplikasi didefinisikan secara konsisten pada <code>firebase-blueprint.json</code>, divalidasi oleh <code>firestore.rules</code>, serta tersedia dalam bentuk DDL <code>database/schema.sql</code> dan data awal <code>database/seed.sql</code>.</p><ul><li><strong>Pemisahan PII:</strong> Profil publik disimpan di <code>users</code>, sedangkan data sensitif disimpan terenkripsi pada <code>user_private_pii</code> (atau subkoleksi <code>users/{uid}/private/pii</code>).</li><li><strong>Seed Idempoten:</strong> Seluruh perintah <code>INSERT</code> memakai <code>ON CONFLICT DO NOTHING</code> sehingga aman dijalankan berulang kali.</li></ul>',
    'super_admin',
    2,
    TRUE,
    'usr_admin',
    'Aceh Market Admin',
    NOW(),
    NOW()
  ),
  (
    'guide_rbac_pii',
    'keamanan-rbac-dan-enkripsi-pii',
    'Keamanan RBAC & Enkripsi PII AES-256-GCM',
    'security',
    'Cara kerja 16 permission granular, pemisahan data sensitif, dan mekanisme dekripsi khusus admin/editor terotorisasi.',
    '<h3>Prinsip Zero-Trust &amp; Enkripsi</h3><p>Setiap nomor telepon, alamat domisili, dan nomor kartu pers dienkripsi dengan algoritma <strong>AES-256-GCM</strong> sebelum disimpan. Halaman Users hanya menampilkan versi tersamar (masked), dan hanya pemegang izin <code>users:decrypt_pii</code> yang dapat membuka data asli disertai pencatatan audit.</p>',
    'managing_editor',
    3,
    TRUE,
    'usr_nadia',
    'Nadia Kusuma',
    NOW(),
    NOW()
  ),
  (
    'guide_seo_ads',
    'optimasi-header-seo-dan-slot-iklan',
    'Konfigurasi Header SEO, Identitas Media & Slot AdSense',
    'seo_ads',
    'Panduan memasang Google Search Console, GA4, AdSense Client ID, menu navigasi, dan slot iklan terukur.',
    '<h3>Integrasi Tag &lt;head&gt; Aman</h3><p>Masuk ke <strong>Settings → Header SEO</strong> untuk memasukkan token verifikasi Google Search Console, Measurement ID Google Analytics, dan Publisher ID AdSense tanpa menyisipkan skrip berbahaya. Slot iklan dapat diatur melalui <strong>Newsroom Apps → AdSense &amp; Ads</strong>.</p>',
    'managing_editor',
    4,
    TRUE,
    'usr_nadia',
    'Nadia Kusuma',
    NOW(),
    NOW()
  ),
  (
    'guide_api_ws',
    'integrasi-rest-api-swagger-dan-websocket',
    'Integrasi REST API (OpenAPI 3.0) & Kanal WebSocket',
    'api',
    'Panduan autentikasi Bearer token untuk microservice /api/v1/* dan langganan event real-time pada endpoint /ws.',
    '<h3>Endpoint &amp; Autentikasi</h3><p>Seluruh endpoint API menerima token JWT internal maupun Firebase ID Token melalui header <code>Authorization: Bearer &lt;token&gt;</code>. Dokumentasi interaktif dapat diuji langsung melalui menu <strong>Developer → API Docs</strong> atau <code>/api-docs</code>.</p>',
    'super_admin',
    5,
    TRUE,
    'usr_rafael',
    'Rafael Santoso',
    NOW(),
    NOW()
  )
ON CONFLICT (id) DO NOTHING;

-- 8. Gallery Assets
INSERT INTO gallery_assets (id, owner_id, owner_name, title, category, image_url, alt_text, dimensions, mime_type, file_size_kb, created_at)
VALUES
  ('gal_1', 'usr_nadia', 'Nadia Kusuma', 'Morning Newsroom Briefing Desk', 'Newsroom', '/src/assets/images/gallery_newsroom_desk_1795834434436.jpg', 'Meja rapat redaksi pagi hari', '1600 x 1200', 'image/jpeg', 245, NOW()),
  ('gal_2', 'usr_clara', 'Clara Wijaya', 'Global Journalism & Trust Summit', 'Events', '/src/assets/images/gallery_press_summit_1795834434700.jpg', 'Konferensi jurnalisme global 2026', '1600 x 1200', 'image/jpeg', 310, NOW()),
  ('gal_3', 'usr_rafael', 'Rafael Santoso', 'Axis Media Headquarters Facade', 'Editorial', '/src/assets/images/gallery_city_architecture_1795834433947.jpg', 'Fasad gedung kantor pusat media', '1600 x 1200', 'image/jpeg', 280, NOW()),
  ('gal_4', 'usr_dimas', 'Dimas Pratama', 'Investigative Broadcast Studio', 'Newsroom', '/src/assets/images/gallery_studio_podcast_1795834434264.jpg', 'Studio siaran dan podcast investigasi', '1600 x 1200', 'image/jpeg', 260, NOW()),
  ('gal_5', 'usr_nadia', 'Nadia Kusuma', 'Managing Editor Portrait', 'Portraits', '/src/assets/images/avatar_editor_chief_1795834434021.jpg', 'Potret pemimpin redaksi', '1024 x 1024', 'image/jpeg', 142, NOW())
ON CONFLICT (id) DO NOTHING;

-- 9. Ad Slots
INSERT INTO ad_slots (id, name, format_type, placement, size_preset, width, height, responsive, active, adsense_client_id, adsense_slot_id, adsense_format, full_width_responsive, sanitized_html_snippet, image_url, target_url, alt_text, sponsor_label, impressions_count, clicks_count, created_at, updated_at)
VALUES
  ('ad_slot_sidebar_300x250', 'Sidebar Newsroom Summit 300x250', 'manual_image', 'sidebar_rect', '300x250', 300, 250, FALSE, TRUE, '', '', 'display', FALSE, '', '/src/assets/images/gallery_press_summit_1795834434700.jpg', 'https://haze.press/events/journalism-summit', 'Global Journalism & Trust Summit 2026', 'Editorial Partner', 14820, 412, NOW(), NOW()),
  ('ad_slot_header_728x90', 'Header Leaderboard 728x90', 'html_size', 'header_banner', '728x90', 728, 90, TRUE, FALSE, 'ca-pub-0000000000000000', '1234567890', 'horizontal', TRUE, '<ins class="adsbygoogle" style="display:inline-block;width:728px;height:90px"></ins>', '', '', 'Header Leaderboard AdSense Slot', 'Advertisement', 0, 0, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

-- 10. Site Header Settings & Site Profile
INSERT INTO site_header_settings (id, enabled, gsc_verification_token, ga_measurement_id, adsense_client_id, custom_meta_tags, updated_by, updated_at)
VALUES
  ('header_config', TRUE, '', '', '', '[]'::jsonb, 'System Seed', NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO site_profiles (id, media_name, tagline, logo_url, icon_url, header_menu, page_menu, contact_info, social_media, updated_by, updated_at)
VALUES
  (
    'default',
    'Haze Editorial',
    'Jurnalisme Data, Kebijakan Publik & Teknologi Terpercaya',
    '/src/assets/images/gallery_newsroom_desk_1795834434436.jpg',
    '/src/assets/images/avatar_editor_chief_1795834434021.jpg',
    '[{"id":"hmenu_home","label":"Beranda","url":"/","openInNewTab":false,"active":true},{"id":"hmenu_breaking","label":"Breaking News","url":"/rubrik/breaking-news","openInNewTab":false,"active":true},{"id":"hmenu_tech","label":"Technology","url":"/rubrik/technology","openInNewTab":false,"active":true}]'::jsonb,
    '[{"id":"pmenu_about","label":"Tentang Redaksi","url":"/halaman/tentang-redaksi","openInNewTab":false,"active":true},{"id":"pmenu_guide","label":"Panduan Redaksi","url":"/halaman/panduan-redaksi","openInNewTab":false,"active":true}]'::jsonb,
    '{"address":"Jl. Jend. Sudirman Kav. 45, Gedung Pers Lantai 6","city":"Jakarta Selatan","postalCode":"12930","phone":"+62 21 5550 8820","whatsapp":"+62 811 9000 4421","email":"kontak@haze.press","editorialEmail":"redaksi@haze.press","workingHours":"Senin - Jumat, 08:00 - 18:00 WIB"}'::jsonb,
    '[{"id":"soc_ig","platform":"Instagram","handle":"@haze.editorial","url":"https://instagram.com/haze.editorial","active":true},{"id":"soc_x","platform":"X (Twitter)","handle":"@hazeeditorial","url":"https://x.com/hazeeditorial","active":true}]'::jsonb,
    'System Seed',
    NOW()
  )
ON CONFLICT (id) DO NOTHING;

-- 11. Chat, Mail & Notifications
INSERT INTO chat_messages (id, channel, sender_id, sender_name, sender_role, content, created_at)
VALUES
  ('msg_1', 'breaking-news', 'usr_nadia', 'Nadia Kusuma', 'Managing Editor', 'Selamat pagi tim, mohon pastikan draf Ekonomi Digital sudah melewati fact-check sebelum pukul 14:00.', NOW()),
  ('msg_2', 'breaking-news', 'usr_rafael', 'Rafael Santoso', 'Senior Journalist', 'Siap Mbak Nadia, kutipan narasumber kementerian sudah terverifikasi dan gambar sampul sudah dipilih dari Galeri.', NOW()),
  ('msg_3', 'investigative', 'usr_clara', 'Clara Wijaya', 'Senior Journalist', 'Dataset pengadaan publik Q3 sudah kami enkripsi dan siap ditinjau di kanal review.', NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO mail_messages (id, owner_id, folder, from_name, from_email, to_email, subject, body, unread, priority, created_at)
VALUES
  ('mail_1', 'usr_admin', 'inbox', 'Dewan Pers Digital', 'sekretariat@dewanpers.or.id', 'redaksi@haze.press', 'Undangan Forum Keamanan Data Redaksi 2026', 'Yth. Pemimpin Redaksi, kami mengundang tim teknis dan editorial Haze Editorial untuk memaparkan implementasi enkripsi PII pada simposium nasional.', TRUE, 'urgent', NOW()),
  ('mail_2', 'usr_nadia', 'inbox', 'Clara Wijaya', 'clara.wijaya@haze.press', 'nadia.kusuma@haze.press', 'Permohonan Review Naskah: Enkripsi PII Jurnalis', 'Halo Nadia, draf laporan investigasi mengenai standar perlindungan data jurnalis sudah siap diterbitkan.', FALSE, 'normal', NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO notifications (id, recipient_id, type, title, message, actor_name, read, created_at)
VALUES
  ('not_1', 'usr_admin', 'article', 'Artikel Baru Diterbitkan', 'Nadia Kusuma menerbitkan "Arsitektur Microservices untuk Portal Berita Skala Nasional".', 'Nadia Kusuma', FALSE, NOW()),
  ('not_2', 'usr_admin', 'security', 'Enkripsi PII Aktif', 'Seluruh kredensial pers dan kontak kontributor diamankan dengan AES-256-GCM.', 'Security Gateway', FALSE, NOW())
ON CONFLICT (id) DO NOTHING;

COMMIT;
