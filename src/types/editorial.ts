export type RoutePath =
  | '/dashboard'
  | '/dashboard/analytics'
  | '/apps/chat'
  | '/apps/mail'
  | '/apps/editor'
  | '/apps/pages'
  | '/apps/tables'
  | '/apps/ads'
  | '/users'
  | '/roles'
  | '/profile'
  | '/settings/profile'
  | '/settings/password'
  | '/settings/header'
  | '/settings/general'
  | '/settings/cache'
  | '/profile/gallery'
  | '/guide'
  | '/docs';

export interface UserDto {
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

export interface DecryptedPiiDto {
  id: string;
  email: string;
  phone: string;
  address: string;
  nationalId: string;
  ciphertextSample: {
    phone: string;
    nationalId: string;
  };
}

export interface RoleDto {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  userCount?: number;
  updatedAt: string;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  colorHex?: string;
  sortOrder?: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StaticPageDto {
  id: string;
  title: string;
  slug: string;
  metaDescription: string;
  body: string;
  template: 'standard' | 'editorial_info' | 'legal';
  showInMenu: boolean;
  sortOrder?: number;
  status: 'draft' | 'published';
  authorId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export type GuideCategory = 'editorial' | 'database' | 'security' | 'seo_ads' | 'api';

export interface GuideDto {
  id: string;
  slug: string;
  title: string;
  category: GuideCategory;
  summary: string;
  body: string;
  targetRole: string;
  sortOrder: number;
  isPublished: boolean;
  authorId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ArticleDto {
  id: string;
  title: string;
  slug: string;
  category: string;
  categorySlug?: string;
  excerpt: string;
  body: string;
  coverImage: string;
  tags: string[];
  seoTitle?: string;
  seoDescription?: string;
  isFeatured?: boolean;
  authorId: string;
  authorName: string;
  status: 'draft' | 'review' | 'published' | 'archived';
  views: number;
  readTimeMin: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface ChatMessageDto {
  id: string;
  channel: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  content: string;
  createdAt: string;
}

export interface MailMessageDto {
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

export interface GalleryItemDto {
  id: string;
  title: string;
  category: 'Editorial' | 'Newsroom' | 'Portraits' | 'Events';
  imageUrl: string;
  altText?: string;
  ownerId: string;
  ownerName: string;
  dimensions: string;
  mimeType?: string;
  createdAt: string;
}

export interface NotificationDto {
  id: string;
  type: 'article' | 'user' | 'security' | 'chat' | 'mail';
  title: string;
  message: string;
  actorName: string;
  read: boolean;
  createdAt: string;
}

export interface AnalyticsSummaryDto {
  totalReaders: number;
  monthlyTargetPercent: number;
  totalArticles: number;
  publishedArticles: number;
  reviewArticles: number;
  draftArticles: number;
  archivedArticles: number;
  totalUsers: number;
  activeUsers: number;
  encryptedFieldsCount: number;
  weeklyTraffic: { day: string; views: number; published: number }[];
  readerGrowth: { month: string; readers: number }[];
  funnel: { stage: string; count: number; pct: number }[];
  categoryBreakdown: { category: string; count: number; views: number }[];
  topArticles: {
    rank: number;
    id: string;
    title: string;
    category: string;
    authorName: string;
    views: number;
    status: string;
  }[];
}

export type AdFormatType = 'html_size' | 'manual_image';
export type AdPlacement =
  | 'header_banner'
  | 'sidebar_rect'
  | 'in_article'
  | 'footer_banner';

export type AdSizePreset =
  | '728x90'
  | '300x250'
  | '336x280'
  | '160x600'
  | '320x100'
  | '970x250'
  | 'responsive'
  | 'custom';

export interface CustomMetaTag {
  name: string;
  content: string;
}

export interface SiteHeaderSettingsDto {
  enabled: boolean;
  gscVerificationToken: string;
  gaMeasurementId: string;
  adsenseClientId: string;
  customMetaTags: CustomMetaTag[];
  updatedAt: string;
  updatedBy: string;
}

export interface MenuLinkItemDto {
  id: string;
  label: string;
  url: string;
  openInNewTab: boolean;
  active: boolean;
}

export interface SiteBrandingSettingsDto {
  mediaName: string;
  tagline: string;
  logoUrl: string;
  iconUrl: string;
}

export interface SiteContactSettingsDto {
  address: string;
  city: string;
  postalCode: string;
  phone: string;
  whatsapp: string;
  email: string;
  editorialEmail: string;
  workingHours: string;
}

export interface SocialLinkItemDto {
  id: string;
  platform: string;
  handle: string;
  url: string;
  active: boolean;
}

export interface SiteProfileSettingsDto {
  branding: SiteBrandingSettingsDto;
  headerMenu: MenuLinkItemDto[];
  pageMenu: MenuLinkItemDto[];
  contact: SiteContactSettingsDto;
  socialMedia: SocialLinkItemDto[];
  updatedAt: string;
  updatedBy: string;
}

export interface AdSlotDto {
  id: string;
  name: string;
  formatType: AdFormatType;
  placement: AdPlacement;
  sizePreset: AdSizePreset;
  width: number;
  height: number;
  responsive: boolean;
  active: boolean;
  adsenseClientId: string;
  adsenseSlotId: string;
  adsenseFormat: string;
  fullWidthResponsive: boolean;
  sanitizedHtmlSnippet: string;
  imageUrl: string;
  targetUrl: string;
  altText: string;
  sponsorLabel: string;
  impressionsCount?: number;
  clicksCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseFieldDef {
  name: string;
  sqlType: string;
  firestoreType: string;
  required: boolean;
  key?: 'PK' | 'FK' | 'UNIQUE' | 'ENCRYPTED';
  description: string;
}

export interface DatabaseTableDef {
  tableName: string;
  firestoreCollection: string;
  title: string;
  description: string;
  fields: DatabaseFieldDef[];
}

export type ImageOutputFormat = 'image/webp' | 'image/jpeg' | 'original';

export interface ImageCompressionSettings {
  enabled: boolean;
  maxWidth: number;
  maxHeight: number;
  quality: number;
  outputFormat: ImageOutputFormat;
  minBytesToCompress: number;
}

export interface ImageCompressionStats {
  originalBytes: number;
  compressedBytes: number;
  savedBytes: number;
  savedPercent: number;
  originalWidth: number;
  originalHeight: number;
  width: number;
  height: number;
  originalMimeType: string;
  outputMimeType: string;
  wasCompressed: boolean;
  skipReason?: string;
}

export type CacheClearScope = 'all' | 'api_cache' | 'sql_cache' | 'browser_cache' | 'storage_cache';

export interface CacheBucketSummary {
  bucket: string;
  entries: number;
  estimatedBytes: number;
  hits: number;
  misses: number;
}

export interface CacheStatsDto {
  cacheEpoch: number;
  lastClearedAt: string | null;
  lastClearedBy: string | null;
  totalEntries: number;
  totalEstimatedBytes: number;
  buckets: CacheBucketSummary[];
  uploads: {
    fileCount: number;
    totalBytes: number;
  };
}

export interface ClearCacheResultDto {
  clearedScopes: string[];
  clearedEntries: number;
  cacheEpoch: number;
  clearedAt: string;
  clearedBy: string;
}
