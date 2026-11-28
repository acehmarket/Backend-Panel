import fs from 'node:fs';
import path from 'node:path';
import {
  decryptSensitive,
  encryptSensitive,
  maskEmail,
  maskNationalId,
  maskPhone,
} from './cryptoService.ts';
import { ALL_PERMISSIONS } from './rbacService.ts';
import type { AdSlotRecord, SiteHeaderSettings } from './headerAdService.ts';
import {
  createDefaultSiteProfileSettings,
  type SiteProfileSettings,
} from './siteProfileService.ts';

export interface RoleRecord {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  userCount?: number;
  updatedAt: string;
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  roleId: string;
  department: string;
  bio: string;
  avatarUrl: string;
  status: 'active' | 'invited' | 'suspended';
  passwordHash: string;
  encryptedPhone: string;
  encryptedAddress: string;
  encryptedNationalId: string;
  articlesCount: number;
  lastActiveAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUserDto {
  id: string;
  name: string;
  email: string;
  maskedEmail: string;
  roleId: string;
  roleName: string;
  department: string;
  bio: string;
  avatarUrl: string;
  status: 'active' | 'invited' | 'suspended';
  maskedPhone: string;
  maskedAddress: string;
  maskedNationalId: string;
  isEncryptedAtRest: boolean;
  articlesCount: number;
  lastActiveAt: string;
  createdAt: string;
}

export interface ArticleRecord {
  id: string;
  title: string;
  slug: string;
  category: string;
  categorySlug?: string;
  excerpt: string;
  body: string;
  coverImage: string;
  tags: string[];
  authorId: string;
  authorName: string;
  status: 'draft' | 'review' | 'published' | 'archived';
  views: number;
  readTimeMin: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  articlesCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface StaticPageRecord {
  id: string;
  title: string;
  slug: string;
  metaDescription: string;
  body: string;
  template: 'standard' | 'editorial_info' | 'legal';
  showInMenu: boolean;
  status: 'draft' | 'published';
  authorId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface ChatMessageRecord {
  id: string;
  channel: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  content: string;
  createdAt: string;
}

export interface MailMessageRecord {
  id: string;
  folder: 'inbox' | 'sent' | 'archive';
  fromName: string;
  fromEmail: string;
  toEmail: string;
  subject: string;
  body: string;
  unread: boolean;
  priority: 'normal' | 'urgent';
  createdAt: string;
}

export interface GalleryItemRecord {
  id: string;
  title: string;
  category: 'Editorial' | 'Newsroom' | 'Portraits' | 'Events';
  imageUrl: string;
  ownerId: string;
  ownerName: string;
  dimensions: string;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  type: 'article' | 'user' | 'security' | 'chat' | 'mail';
  title: string;
  message: string;
  actorName: string;
  read: boolean;
  createdAt: string;
}

interface StoreState {
  adminClaimed: boolean;
  roles: RoleRecord[];
  users: UserRecord[];
  articles: ArticleRecord[];
  categories: CategoryRecord[];
  pages: StaticPageRecord[];
  chatMessages: ChatMessageRecord[];
  mailMessages: MailMessageRecord[];
  gallery: GalleryItemRecord[];
  notifications: NotificationRecord[];
  headerSettings: SiteHeaderSettings;
  siteProfile: SiteProfileSettings;
  adSlots: AdSlotRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'editorial-store.json');

function createInitialState(): StoreState {
  const now = new Date().toISOString();
  const roles: RoleRecord[] = [
    {
      id: 'super_admin',
      name: 'Super Admin',
      description: 'Full platform governance, encryption key oversight, and RBAC policy control.',
      permissions: [...ALL_PERMISSIONS],
      updatedAt: now,
    },
    {
      id: 'managing_editor',
      name: 'Managing Editor',
      description: 'Approves editorial drafts, publishes stories, and manages newsroom contributors.',
      permissions: [
        'users:read',
        'users:write',
        'users:decrypt_pii',
        'roles:read',
        'articles:read',
        'articles:write',
        'articles:publish',
        'gallery:manage',
        'analytics:read',
        'chat:send',
        'mail:send',
        'settings:manage',
        'seo:manage',
        'ads:manage',
      ],
      updatedAt: now,
    },
    {
      id: 'senior_journalist',
      name: 'Senior Journalist',
      description: 'Authors investigative pieces, uploads newsroom media, and collaborates in channels.',
      permissions: [
        'users:read',
        'articles:read',
        'articles:write',
        'articles:publish',
        'gallery:manage',
        'analytics:read',
        'chat:send',
        'mail:send',
        'settings:manage',
      ],
      updatedAt: now,
    },
    {
      id: 'contributor',
      name: 'Contributor',
      description: 'Submits article drafts for editorial review and participates in desk chat.',
      permissions: [
        'articles:read',
        'articles:write',
        'chat:send',
        'mail:send',
        'settings:manage',
      ],
      updatedAt: now,
    },
    {
      id: 'subscriber',
      name: 'Subscriber',
      description: 'Authenticated reader profile with access to published stories and personal settings.',
      permissions: ['articles:read', 'settings:manage'],
      updatedAt: now,
    },
  ];

  const users: UserRecord[] = [
    {
      id: 'usr_nadia',
      name: 'Nadia Kusuma',
      email: 'nadia.kusuma@haze.press',
      roleId: 'managing_editor',
      department: 'National Desk',
      bio: 'Managing Editor leading digital transformation and investigative data journalism.',
      avatarUrl: '/src/assets/images/avatar_editor_chief_1795834434021.jpg',
      status: 'active',
      passwordHash: '',
      encryptedPhone: encryptSensitive('+62 811 8902 4410'),
      encryptedAddress: encryptSensitive('Jl. Kebon Sirih No. 48, Jakarta Pusat'),
      encryptedNationalId: encryptSensitive('PRESS-ID-2026-0041'),
      articlesCount: 42,
      lastActiveAt: now,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'usr_rafael',
      name: 'Rafael Santoso',
      email: 'rafael.santoso@haze.press',
      roleId: 'senior_journalist',
      department: 'Technology & Policy',
      bio: 'Senior correspondent covering AI governance, cybersecurity, and Southeast Asian startups.',
      avatarUrl: '',
      status: 'active',
      passwordHash: '',
      encryptedPhone: encryptSensitive('+62 812 7731 9920'),
      encryptedAddress: encryptSensitive('Jl. Senopati No. 19, Jakarta Selatan'),
      encryptedNationalId: encryptSensitive('PRESS-ID-2026-0118'),
      articlesCount: 29,
      lastActiveAt: now,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'usr_clara',
      name: 'Clara Wijaya',
      email: 'clara.wijaya@haze.press',
      roleId: 'senior_journalist',
      department: 'Investigative Unit',
      bio: 'Data journalist specializing in public procurement transparency and climate policy.',
      avatarUrl: '',
      status: 'active',
      passwordHash: '',
      encryptedPhone: encryptSensitive('+62 813 4421 0081'),
      encryptedAddress: encryptSensitive('Jl. Dago Pakar Barat No. 12, Bandung'),
      encryptedNationalId: encryptSensitive('PRESS-ID-2026-0189'),
      articlesCount: 19,
      lastActiveAt: now,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'usr_dimas',
      name: 'Dimas Pratama',
      email: 'dimas.pratama@haze.press',
      roleId: 'contributor',
      department: 'Culture & Media',
      bio: 'Culture columnist and podcast producer documenting independent media.',
      avatarUrl: '',
      status: 'invited',
      passwordHash: '',
      encryptedPhone: encryptSensitive('+62 856 3309 1122'),
      encryptedAddress: encryptSensitive('Jl. Kaliurang Km 5, Yogyakarta'),
      encryptedNationalId: encryptSensitive('PRESS-ID-2026-0244'),
      articlesCount: 8,
      lastActiveAt: now,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const articles: ArticleRecord[] = [
    {
      id: 'art_101',
      title: 'Arsitektur Microservices untuk Portal Berita Skala Nasional',
      slug: 'arsitektur-microservices-portal-berita-skala-nasional',
      category: 'Technology',
      excerpt:
        'Bagaimana pemisahan layanan autentikasi, CMS redaksi, dan gateway notifikasi WebSocket menjaga uptime saat breaking news.',
      body: '<p>Portal berita modern menghadapi lonjakan trafik hingga sepuluh kali lipat saat peristiwa besar terjadi. Dengan memisahkan layanan Auth, Manajemen Pengguna, Redaksi Artikel, dan Notifikasi Real-time ke dalam modul terstruktur, tim teknik dapat melakukan scaling secara independen tanpa mengganggu proses penulisan jurnalis di ruang redaksi.</p><p>Setiap data sensitif kontributor dienkripsi menggunakan <strong>AES-256-GCM</strong> sebelum disimpan ke database, sementara akses endpoint dilindungi oleh token JWT berumur pendek dan kontrol akses berbasis peran (RBAC).</p>',
      coverImage: '/src/assets/images/gallery_newsroom_desk_1795834434436.jpg',
      tags: ['microservices', 'arsitektur', 'keamanan-data'],
      authorId: 'usr_nadia',
      authorName: 'Nadia Kusuma',
      status: 'published',
      views: 27420,
      readTimeMin: 6,
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
    },
    {
      id: 'art_102',
      title: 'Kedaulatan Data Jurnalis: Enkripsi PII & Keamanan Sumber',
      slug: 'kedaulatan-data-jurnalis-enkripsi-pii',
      category: 'Investigative',
      excerpt:
        'Standar perlindungan identitas narasumber dan koresponden lapangan melalui enkripsi tingkat kolom dan audit RBAC.',
      body: '<p>Keamanan data pribadi jurnalis dan narasumber merupakan fondasi kebebasan pers digital. Sistem redaksi wajib memisahkan profil publik penulis dari data sensitif seperti nomor telepon, alamat domisili, dan nomor kartu pers.</p><blockquote>Perlindungan PII bukan sekadar fitur kepatuhan, melainkan perisai keselamatan reporter di lapangan.</blockquote><p>Melalui enkripsi simetris terautentikasi <strong>AES-256-GCM</strong> serta pembatasan hak dekripsi hanya kepada Managing Editor atau Super Admin, risiko kebocoran PII dapat ditekan secara signifikan.</p>',
      coverImage: '/src/assets/images/gallery_press_summit_1795834434700.jpg',
      tags: ['investigasi', 'enkripsi-pii', 'kebebasan-pers'],
      authorId: 'usr_clara',
      authorName: 'Clara Wijaya',
      status: 'published',
      views: 22180,
      readTimeMin: 8,
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
    },
    {
      id: 'art_103',
      title: 'Transformasi Ruang Redaksi Hibrida dan Kolaborasi Real-Time',
      slug: 'transformasi-ruang-redaksi-hibrida-real-time',
      category: 'Policy',
      excerpt:
        'Mengukur efektivitas kanal WebSocket dan pembaruan status naskah instan di 14 biro daerah.',
      body: '<p>Koordinasi antara reporter lapangan, editor desk, dan tim multimedia membutuhkan latensi komunikasi di bawah satu detik. Integrasi WebSocket ke dalam CMS memungkinkan editor menerima notifikasi seketika saat draf investigasi selesai diunggah atau saat berita utama diterbitkan.</p>',
      coverImage: '/src/assets/images/gallery_city_architecture_1795834433947.jpg',
      tags: ['redaksi-hibrida', 'websocket', 'kolaborasi'],
      authorId: 'usr_rafael',
      authorName: 'Rafael Santoso',
      status: 'published',
      views: 15890,
      readTimeMin: 5,
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
    },
    {
      id: 'art_104',
      title: 'Kebangkitan Podcast Investigasi di Ekosistem Media Independen',
      slug: 'kebangkitan-podcast-investigasi-media-independen',
      category: 'Culture',
      excerpt:
        'Liputan audio mendalam kini menjadi kanal retensi pembaca muda tertinggi sepanjang 2026.',
      body: '<p>Ruang studio audio kini berdampingan langsung dengan meja redaksi teks. Artikel panjang yang dipadukan dengan wawancara audio eksklusif mencatat tingkat penyelesaian baca <strong>42% lebih tinggi</strong> dibandingkan format tradisional.</p>',
      coverImage: '/src/assets/images/gallery_studio_podcast_1795834434264.jpg',
      tags: ['podcast', 'media-independen', 'audio'],
      authorId: 'usr_dimas',
      authorName: 'Dimas Pratama',
      status: 'review',
      views: 4120,
      readTimeMin: 4,
      createdAt: now,
      updatedAt: now,
      publishedAt: null,
    },
  ];

  const chatMessages: ChatMessageRecord[] = [
    {
      id: 'msg_1',
      channel: 'breaking-news',
      senderId: 'usr_nadia',
      senderName: 'Nadia Kusuma',
      senderRole: 'Managing Editor',
      content: 'Selamat pagi tim, mohon pastikan draf Ekonomi Digital sudah melewati fact-check sebelum pukul 14:00.',
      createdAt: now,
    },
    {
      id: 'msg_2',
      channel: 'breaking-news',
      senderId: 'usr_rafael',
      senderName: 'Rafael Santoso',
      senderRole: 'Senior Journalist',
      content: 'Siap Mbak Nadia, kutipan narasumber kementerian sudah terverifikasi dan gambar sampul sudah dipilih dari Galeri.',
      createdAt: now,
    },
    {
      id: 'msg_3',
      channel: 'investigative',
      senderId: 'usr_clara',
      senderName: 'Clara Wijaya',
      senderRole: 'Senior Journalist',
      content: 'Dataset pengadaan publik Q3 sudah kami enkripsi dan siap ditinjau di kanal review.',
      createdAt: now,
    },
  ];

  const mailMessages: MailMessageRecord[] = [
    {
      id: 'mail_1',
      folder: 'inbox',
      fromName: 'Dewan Pers Digital',
      fromEmail: 'sekretariat@dewanpers.or.id',
      toEmail: 'redaksi@haze.press',
      subject: 'Undangan Forum Keamanan Data Redaksi 2026',
      body: 'Yth. Pemimpin Redaksi, kami mengundang tim teknis dan editorial Haze Editorial untuk memaparkan implementasi enkripsi PII dan arsitektur microservices pada simposium nasional pekan depan.',
      unread: true,
      priority: 'urgent',
      createdAt: now,
    },
    {
      id: 'mail_2',
      folder: 'inbox',
      fromName: 'Clara Wijaya',
      fromEmail: 'clara.wijaya@haze.press',
      toEmail: 'nadia.kusuma@haze.press',
      subject: 'Permohonan Review Naskah: Enkripsi PII Jurnalis',
      body: 'Halo Nadia, draf laporan investigasi mengenai standar perlindungan data jurnalis sudah siap untuk diterbitkan. Silakan cek melalui menu Editor.',
      unread: false,
      priority: 'normal',
      createdAt: now,
    },
  ];

  const gallery: GalleryItemRecord[] = [
    {
      id: 'gal_1',
      title: 'Morning Newsroom Briefing Desk',
      category: 'Newsroom',
      imageUrl: '/src/assets/images/gallery_newsroom_desk_1795834434436.jpg',
      ownerId: 'usr_nadia',
      ownerName: 'Nadia Kusuma',
      dimensions: '1600 × 1200',
      createdAt: now,
    },
    {
      id: 'gal_2',
      title: 'Global Journalism & Trust Summit',
      category: 'Events',
      imageUrl: '/src/assets/images/gallery_press_summit_1795834434700.jpg',
      ownerId: 'usr_clara',
      ownerName: 'Clara Wijaya',
      dimensions: '1600 × 1200',
      createdAt: now,
    },
    {
      id: 'gal_3',
      title: 'Axis Media Headquarters Facade',
      category: 'Editorial',
      imageUrl: '/src/assets/images/gallery_city_architecture_1795834433947.jpg',
      ownerId: 'usr_rafael',
      ownerName: 'Rafael Santoso',
      dimensions: '1600 × 1200',
      createdAt: now,
    },
    {
      id: 'gal_4',
      title: 'Investigative Broadcast Studio',
      category: 'Newsroom',
      imageUrl: '/src/assets/images/gallery_studio_podcast_1795834434264.jpg',
      ownerId: 'usr_dimas',
      ownerName: 'Dimas Pratama',
      dimensions: '1600 × 1200',
      createdAt: now,
    },
    {
      id: 'gal_5',
      title: 'Managing Editor Portrait',
      category: 'Portraits',
      imageUrl: '/src/assets/images/avatar_editor_chief_1795834434021.jpg',
      ownerId: 'usr_nadia',
      ownerName: 'Nadia Kusuma',
      dimensions: '1024 × 1024',
      createdAt: now,
    },
  ];

  const notifications: NotificationRecord[] = [
    {
      id: 'not_1',
      type: 'article',
      title: 'Artikel Baru Diterbitkan',
      message: 'Nadia Kusuma menerbitkan "Arsitektur Microservices untuk Portal Berita".',
      actorName: 'Nadia Kusuma',
      read: false,
      createdAt: now,
    },
    {
      id: 'not_2',
      type: 'security',
      title: 'Enkripsi PII Aktif',
      message: 'Seluruh kredensial pers dan kontak kontributor diamankan dengan AES-256-GCM.',
      actorName: 'Security Gateway',
      read: false,
      createdAt: now,
    },
    {
      id: 'not_3',
      type: 'mail',
      title: 'Surat Masuk Prioritas',
      message: 'Dewan Pers Digital mengirim undangan Forum Keamanan Data Redaksi.',
      actorName: 'Dewan Pers Digital',
      read: true,
      createdAt: now,
    },
  ];

  const headerSettings: SiteHeaderSettings = {
    enabled: true,
    gscVerificationToken: '',
    gaMeasurementId: '',
    adsenseClientId: '',
    customMetaTags: [],
    updatedAt: now,
    updatedBy: 'System Default',
  };

  const adSlots: AdSlotRecord[] = [
    {
      id: 'ad_slot_sidebar_300x250',
      name: 'Sidebar Newsroom Summit 300×250',
      formatType: 'manual_image',
      placement: 'sidebar_rect',
      sizePreset: '300x250',
      width: 300,
      height: 250,
      responsive: false,
      active: true,
      adsenseClientId: '',
      adsenseSlotId: '',
      adsenseFormat: 'display',
      fullWidthResponsive: false,
      sanitizedHtmlSnippet: '',
      imageUrl: '/src/assets/images/gallery_press_summit_1795834434700.jpg',
      targetUrl: 'https://haze.press/events/journalism-summit',
      altText: 'Global Journalism & Trust Summit 2026',
      sponsorLabel: 'Editorial Partner',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const categories: CategoryRecord[] = [
    {
      id: 'cat_breaking',
      name: 'Breaking News',
      slug: 'breaking-news',
      description: 'Laporan cepat peristiwa terkini dan pembaruan redaksi mendesak.',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cat_tech',
      name: 'Technology',
      slug: 'technology',
      description: 'Liputan infrastruktur digital, kecerdasan buatan, dan keamanan siber.',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cat_investigative',
      name: 'Investigative',
      slug: 'investigative',
      description: 'Jurnalisme data mendalam, transparansi publik, dan liputan investigasi.',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cat_policy',
      name: 'Policy',
      slug: 'policy',
      description: 'Analisis regulasi media, kebijakan publik, dan tata kelola digital.',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cat_culture',
      name: 'Culture',
      slug: 'culture',
      description: 'Ekosistem media independen, podcast, dan budaya digital.',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cat_opinion',
      name: 'Opinion',
      slug: 'opinion',
      description: 'Tajuk rencana, esai kolomnis, dan sudut pandang pakar.',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const pages: StaticPageRecord[] = [
    {
      id: 'page_about',
      title: 'Tentang Redaksi Haze Editorial',
      slug: 'tentang-redaksi',
      metaDescription: 'Profil ruang redaksi, standar verifikasi berita, dan arsitektur keamanan Haze Editorial.',
      body: '<h2>Tentang Kami</h2><p>Haze Editorial adalah platform pemberitaan independen yang mengutamakan akurasi jurnalistik dan perlindungan data kontributor berbasis enkripsi <strong>AES-256-GCM</strong>.</p><table><thead><tr><th>Divisi</th><th>Fokus Liputan</th><th>Kontak Desk</th></tr></thead><tbody><tr><td>Nasional &amp; Kebijakan</td><td>Regulasi publik &amp; tata kelola</td><td>nasional@haze.press</td></tr><tr><td>Teknologi &amp; Investigasi</td><td>Keamanan siber &amp; data terbuka</td><td>investigasi@haze.press</td></tr></tbody></table>',
      template: 'editorial_info',
      showInMenu: true,
      status: 'published',
      authorId: 'usr_nadia',
      authorName: 'Nadia Kusuma',
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
    },
    {
      id: 'page_cyber_guidelines',
      title: 'Pedoman Pemberitaan Media Siber',
      slug: 'pedoman-media-siber',
      metaDescription: 'Kode etik, mekanisme hak jawab, dan verifikasi fakta sesuai standar pers nasional.',
      body: '<h2>Standar Verifikasi &amp; Hak Jawab</h2><p>Setiap berita yang diterbitkan melewati proses pemeriksaan fakta berlapis oleh Managing Editor sebelum siaran publik.</p><ul><li>Pemisahan tegas antara fakta berita dan opini kolomnis.</li><li>Hak koreksi dan hak jawab diproses maksimal 2×24 jam.</li></ul>',
      template: 'legal',
      showInMenu: true,
      status: 'published',
      authorId: 'usr_nadia',
      authorName: 'Nadia Kusuma',
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
    },
  ];

  const siteProfile = createDefaultSiteProfileSettings(now);

  return {
    adminClaimed: false,
    roles,
    users,
    articles,
    categories,
    pages,
    chatMessages,
    mailMessages,
    gallery,
    notifications,
    headerSettings,
    siteProfile,
    adSlots,
  };
}

class EditorialDataStore {
  private state: StoreState;

  constructor() {
    this.state = this.loadState();
  }

  private loadState(): StoreState {
    try {
      if (fs.existsSync(STORE_FILE)) {
        const raw = fs.readFileSync(STORE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<StoreState>;
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.roles)) {
          const fallback = createInitialState();
          const roles = parsed.roles.map((r) => {
            if (r.id === 'super_admin') {
              return { ...r, permissions: [...ALL_PERMISSIONS] };
            }
            if (r.id === 'managing_editor') {
              const perms = new Set(r.permissions);
              perms.add('seo:manage');
              perms.add('ads:manage');
              return { ...r, permissions: Array.from(perms) };
            }
            return r;
          });
          const normalizedArticles = Array.isArray(parsed.articles)
            ? parsed.articles.map((article) => ({
                ...article,
                tags: Array.isArray(article.tags) ? article.tags : [],
              }))
            : fallback.articles;
          return {
            ...fallback,
            ...parsed,
            roles,
            articles: normalizedArticles,
            categories: Array.isArray(parsed.categories) && parsed.categories.length > 0
              ? parsed.categories
              : fallback.categories,
            pages: Array.isArray(parsed.pages) ? parsed.pages : fallback.pages,
            headerSettings: parsed.headerSettings ?? fallback.headerSettings,
            siteProfile: parsed.siteProfile ?? fallback.siteProfile,
            adSlots: Array.isArray(parsed.adSlots) ? parsed.adSlots : fallback.adSlots,
          } as StoreState;
        }
      }
    } catch (err) {
      console.error('Failed to load persisted store, initializing fresh state:', err);
    }
    const fresh = createInitialState();
    this.persist(fresh);
    return fresh;
  }

  public persist(nextState: StoreState = this.state): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STORE_FILE, JSON.stringify(nextState, null, 2), 'utf8');
    } catch (err) {
      console.error('Failed to persist store:', err);
    }
  }

  public isAdminClaimed(): boolean {
    return this.state.adminClaimed || Boolean(process.env.ADMIN_PASSCODE?.trim());
  }

  public markAdminClaimed(): void {
    this.state.adminClaimed = true;
    this.persist();
  }

  public getRoles(): RoleRecord[] {
    return this.state.roles.map((r) => ({
      ...r,
      userCount: this.state.users.filter((u) => u.roleId === r.id).length,
    }));
  }

  public getRoleById(roleId: string): RoleRecord | undefined {
    return this.state.roles.find((r) => r.id === roleId);
  }

  public upsertRole(role: RoleRecord): RoleRecord {
    const idx = this.state.roles.findIndex((r) => r.id === role.id);
    if (idx >= 0) {
      this.state.roles[idx] = role;
    } else {
      this.state.roles.push(role);
    }
    this.persist();
    return role;
  }

  public getRawUsers(): UserRecord[] {
    return this.state.users;
  }

  public getUserById(id: string): UserRecord | undefined {
    return this.state.users.find((u) => u.id === id);
  }

  public getUserByEmail(email: string): UserRecord | undefined {
    const normalized = email.trim().toLowerCase();
    return this.state.users.find((u) => u.email.toLowerCase() === normalized);
  }

  public toPublicUserDto(user: UserRecord): PublicUserDto {
    const role = this.getRoleById(user.roleId);
    let plainPhone = '';
    let plainAddress = '';
    let plainNationalId = '';
    try {
      plainPhone = user.encryptedPhone ? decryptSensitive(user.encryptedPhone) : '';
      plainAddress = user.encryptedAddress ? decryptSensitive(user.encryptedAddress) : '';
      plainNationalId = user.encryptedNationalId ? decryptSensitive(user.encryptedNationalId) : '';
    } catch {
      plainPhone = '';
      plainAddress = '';
      plainNationalId = '';
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      maskedEmail: maskEmail(user.email),
      roleId: user.roleId,
      roleName: role?.name ?? user.roleId,
      department: user.department,
      bio: user.bio,
      avatarUrl: user.avatarUrl,
      status: user.status,
      maskedPhone: maskPhone(plainPhone),
      maskedAddress: plainAddress ? `${plainAddress.slice(0, 12)}••••` : 'Not set',
      maskedNationalId: maskNationalId(plainNationalId),
      isEncryptedAtRest: true,
      articlesCount: this.state.articles.filter((a) => a.authorId === user.id).length || user.articlesCount,
      lastActiveAt: user.lastActiveAt,
      createdAt: user.createdAt,
    };
  }

  public decryptUserPii(user: UserRecord) {
    return {
      id: user.id,
      email: user.email,
      phone: user.encryptedPhone ? decryptSensitive(user.encryptedPhone) : '',
      address: user.encryptedAddress ? decryptSensitive(user.encryptedAddress) : '',
      nationalId: user.encryptedNationalId ? decryptSensitive(user.encryptedNationalId) : '',
      ciphertextSample: {
        phone: user.encryptedPhone ? `${user.encryptedPhone.slice(0, 34)}...` : '',
        nationalId: user.encryptedNationalId ? `${user.encryptedNationalId.slice(0, 34)}...` : '',
      },
    };
  }

  public addUser(user: UserRecord): UserRecord {
    this.state.users.unshift(user);
    this.persist();
    return user;
  }

  public updateUser(id: string, updater: (prev: UserRecord) => UserRecord): UserRecord | null {
    const idx = this.state.users.findIndex((u) => u.id === id);
    if (idx < 0) return null;
    this.state.users[idx] = updater(this.state.users[idx]);
    this.persist();
    return this.state.users[idx];
  }

  public deleteUser(id: string): boolean {
    const before = this.state.users.length;
    this.state.users = this.state.users.filter((u) => u.id !== id);
    if (this.state.users.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  public getArticles(): ArticleRecord[] {
    return this.state.articles;
  }

  public getArticleById(id: string): ArticleRecord | undefined {
    return this.state.articles.find((a) => a.id === id);
  }

  public addArticle(article: ArticleRecord): ArticleRecord {
    this.state.articles.unshift(article);
    this.persist();
    return article;
  }

  public updateArticle(id: string, updater: (prev: ArticleRecord) => ArticleRecord): ArticleRecord | null {
    const idx = this.state.articles.findIndex((a) => a.id === id);
    if (idx < 0) return null;
    this.state.articles[idx] = updater(this.state.articles[idx]);
    this.persist();
    return this.state.articles[idx];
  }

  public deleteArticle(id: string): boolean {
    const before = this.state.articles.length;
    this.state.articles = this.state.articles.filter((a) => a.id !== id);
    if (this.state.articles.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  public getCategories(): CategoryRecord[] {
    return this.state.categories.map((cat) => ({
      ...cat,
      articlesCount: this.state.articles.filter((a) => a.category === cat.name).length,
    }));
  }

  public getCategoryById(id: string): CategoryRecord | undefined {
    return this.state.categories.find((c) => c.id === id);
  }

  public getCategoryBySlug(slug: string): CategoryRecord | undefined {
    const normalized = slug.trim().toLowerCase();
    return this.state.categories.find((c) => c.slug.toLowerCase() === normalized);
  }

  public getCategoryByName(name: string): CategoryRecord | undefined {
    const normalized = name.trim().toLowerCase();
    return this.state.categories.find((c) => c.name.toLowerCase() === normalized);
  }

  public addCategory(cat: CategoryRecord): CategoryRecord {
    this.state.categories.push(cat);
    this.persist();
    return { ...cat, articlesCount: 0 };
  }

  public updateCategory(
    id: string,
    updater: (prev: CategoryRecord) => CategoryRecord,
  ): CategoryRecord | null {
    const idx = this.state.categories.findIndex((c) => c.id === id);
    if (idx < 0) return null;
    const prevCat = this.state.categories[idx];
    const nextCat = updater(prevCat);
    this.state.categories[idx] = nextCat;

    // Cascade category rename or slug change to articles in that rubric
    if (prevCat.name !== nextCat.name || prevCat.slug !== nextCat.slug) {
      this.state.articles = this.state.articles.map((art) =>
        art.category === prevCat.name
          ? { ...art, category: nextCat.name, categorySlug: nextCat.slug }
          : art,
      );
    }

    this.persist();
    return {
      ...nextCat,
      articlesCount: this.state.articles.filter((a) => a.category === nextCat.name).length,
    };
  }

  public deleteCategory(id: string): boolean {
    const before = this.state.categories.length;
    this.state.categories = this.state.categories.filter((c) => c.id !== id);
    if (this.state.categories.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  public getStaticPages(): StaticPageRecord[] {
    return this.state.pages;
  }

  public getStaticPageById(id: string): StaticPageRecord | undefined {
    return this.state.pages.find((p) => p.id === id);
  }

  public getStaticPageBySlug(slug: string): StaticPageRecord | undefined {
    const normalized = slug.trim().toLowerCase();
    return this.state.pages.find((p) => p.slug.toLowerCase() === normalized);
  }

  public addStaticPage(page: StaticPageRecord): StaticPageRecord {
    this.state.pages.unshift(page);
    this.persist();
    return page;
  }

  public updateStaticPage(
    id: string,
    updater: (prev: StaticPageRecord) => StaticPageRecord,
  ): StaticPageRecord | null {
    const idx = this.state.pages.findIndex((p) => p.id === id);
    if (idx < 0) return null;
    this.state.pages[idx] = updater(this.state.pages[idx]);
    this.persist();
    return this.state.pages[idx];
  }

  public deleteStaticPage(id: string): boolean {
    const before = this.state.pages.length;
    this.state.pages = this.state.pages.filter((p) => p.id !== id);
    if (this.state.pages.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  public getChatMessages(channel?: string): ChatMessageRecord[] {
    if (!channel) return this.state.chatMessages;
    return this.state.chatMessages.filter((m) => m.channel === channel);
  }

  public addChatMessage(msg: ChatMessageRecord): ChatMessageRecord {
    this.state.chatMessages.push(msg);
    this.persist();
    return msg;
  }

  public getMailMessages(): MailMessageRecord[] {
    return this.state.mailMessages;
  }

  public addMailMessage(mail: MailMessageRecord): MailMessageRecord {
    this.state.mailMessages.unshift(mail);
    this.persist();
    return mail;
  }

  public markMailRead(id: string): MailMessageRecord | null {
    const idx = this.state.mailMessages.findIndex((m) => m.id === id);
    if (idx < 0) return null;
    this.state.mailMessages[idx] = { ...this.state.mailMessages[idx], unread: false };
    this.persist();
    return this.state.mailMessages[idx];
  }

  public getGallery(): GalleryItemRecord[] {
    return this.state.gallery;
  }

  public addGalleryItem(item: GalleryItemRecord): GalleryItemRecord {
    this.state.gallery.unshift(item);
    this.persist();
    return item;
  }

  public deleteGalleryItem(id: string): boolean {
    const before = this.state.gallery.length;
    this.state.gallery = this.state.gallery.filter((g) => g.id !== id);
    if (this.state.gallery.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  public getNotifications(): NotificationRecord[] {
    return this.state.notifications;
  }

  public addNotification(notification: NotificationRecord): NotificationRecord {
    this.state.notifications.unshift(notification);
    if (this.state.notifications.length > 50) {
      this.state.notifications = this.state.notifications.slice(0, 50);
    }
    this.persist();
    return notification;
  }

  public markNotificationRead(id: string): NotificationRecord | null {
    const idx = this.state.notifications.findIndex((n) => n.id === id);
    if (idx < 0) return null;
    this.state.notifications[idx] = { ...this.state.notifications[idx], read: true };
    this.persist();
    return this.state.notifications[idx];
  }

  public markAllNotificationsRead(): void {
    this.state.notifications = this.state.notifications.map((n) => ({ ...n, read: true }));
    this.persist();
  }

  public getHeaderSettings(): SiteHeaderSettings {
    return this.state.headerSettings;
  }

  public saveHeaderSettings(next: SiteHeaderSettings): SiteHeaderSettings {
    this.state.headerSettings = next;
    this.persist();
    return this.state.headerSettings;
  }

  public getSiteProfile(): SiteProfileSettings {
    return this.state.siteProfile;
  }

  public saveSiteProfile(next: SiteProfileSettings): SiteProfileSettings {
    this.state.siteProfile = next;
    this.persist();
    return this.state.siteProfile;
  }

  public getAdSlots(onlyActive = false): AdSlotRecord[] {
    return onlyActive
      ? this.state.adSlots.filter((slot) => slot.active)
      : this.state.adSlots;
  }

  public getAdSlotById(id: string): AdSlotRecord | undefined {
    return this.state.adSlots.find((slot) => slot.id === id);
  }

  public addAdSlot(slot: AdSlotRecord): AdSlotRecord {
    this.state.adSlots.unshift(slot);
    this.persist();
    return slot;
  }

  public updateAdSlot(id: string, updater: (prev: AdSlotRecord) => AdSlotRecord): AdSlotRecord | null {
    const idx = this.state.adSlots.findIndex((s) => s.id === id);
    if (idx < 0) return null;
    this.state.adSlots[idx] = updater(this.state.adSlots[idx]);
    this.persist();
    return this.state.adSlots[idx];
  }

  public deleteAdSlot(id: string): boolean {
    const before = this.state.adSlots.length;
    this.state.adSlots = this.state.adSlots.filter((s) => s.id !== id);
    if (this.state.adSlots.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  public getAnalyticsSummary() {
    const totalArticles = this.state.articles.length;
    const publishedArticles = this.state.articles.filter((a) => a.status === 'published').length;
    const reviewArticles = this.state.articles.filter((a) => a.status === 'review').length;
    const draftArticles = this.state.articles.filter((a) => a.status === 'draft').length;
    const archivedArticles = this.state.articles.filter((a) => a.status === 'archived').length;
    const totalViews = this.state.articles.reduce((sum, a) => sum + a.views, 0);
    const activeUsers = this.state.users.filter((u) => u.status === 'active').length;

    const categoryNames = Array.from(
      new Set([
        ...this.state.categories.map((c) => c.name),
        ...this.state.articles.map((a) => a.category),
      ]),
    );
    const categoryBreakdown = categoryNames.map((category) => {
      const items = this.state.articles.filter((a) => a.category === category);
      return {
        category,
        count: items.length,
        views: items.reduce((s, a) => s + a.views, 0),
      };
    });

    return {
      totalReaders: 48250 + totalViews,
      monthlyTargetPercent: 72,
      totalArticles,
      publishedArticles,
      reviewArticles,
      draftArticles,
      archivedArticles,
      totalUsers: this.state.users.length,
      activeUsers,
      encryptedFieldsCount: this.state.users.length * 3,
      weeklyTraffic: [
        { day: 'Mon', views: 5200, published: 4 },
        { day: 'Tue', views: 7400, published: 6 },
        { day: 'Wed', views: 6800, published: 5 },
        { day: 'Thu', views: 9200, published: 8 },
        { day: 'Fri', views: 8700, published: 7 },
        { day: 'Sat', views: 4900, published: 3 },
        { day: 'Sun', views: 6100, published: 5 },
      ],
      readerGrowth: [
        { month: 'Jan', readers: 24500 },
        { month: 'Mar', readers: 29800 },
        { month: 'May', readers: 34200 },
        { month: 'Jul', readers: 39600 },
        { month: 'Sep', readers: 44100 },
        { month: 'Nov', readers: 48250 + Math.floor(totalViews / 100) },
      ],
      funnel: [
        { stage: 'Visitors', count: 10000, pct: 100 },
        { stage: 'Article Readers', count: 6420, pct: 64 },
        { stage: 'Registered Members', count: 1840, pct: 18 },
        { stage: 'Active Subscribers', count: 892, pct: 9 },
      ],
      categoryBreakdown,
      topArticles: [...this.state.articles]
        .sort((a, b) => b.views - a.views)
        .slice(0, 5)
        .map((a, idx) => ({
          rank: idx + 1,
          id: a.id,
          title: a.title,
          category: a.category,
          authorName: a.authorName,
          views: a.views,
          status: a.status,
        })),
    };
  }
}

export const dataStore = new EditorialDataStore();
