import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import type {
  AdSlotDto,
  ArticleDto,
  CategoryDto,
  SiteHeaderSettingsDto,
  SiteProfileSettingsDto,
  StaticPageDto,
  UserDto,
} from '../types/editorial';

export async function syncFirebaseUserProfile(user: UserDto): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const userPath = `users/${fbUser.uid}`;
  try {
    await setDoc(
      doc(db, 'users', fbUser.uid),
      {
        uid: fbUser.uid,
        displayName: user.name.slice(0, 100),
        roleId: user.roleId === 'subscriber' ? 'subscriber' : 'contributor',
        department: user.department.slice(0, 80),
        bio: user.bio.slice(0, 500),
        avatarUrl: user.avatarUrl.slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath, auth);
  }
}

export async function syncFirebaseArticle(article: ArticleDto): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const path = `articles/${article.id}`;
  try {
    await setDoc(doc(db, 'articles', article.id), {
      authorId: fbUser.uid,
      authorName: article.authorName.slice(0, 100),
      title: article.title.slice(0, 200),
      slug: article.slug.slice(0, 220),
      category: article.category.slice(0, 80),
      ...(article.categorySlug ? { categorySlug: article.categorySlug.slice(0, 100) } : {}),
      excerpt: article.excerpt.slice(0, 400),
      body: article.body.slice(0, 30000),
      coverImage: article.coverImage.slice(0, 300),
      tags: (article.tags ?? []).slice(0, 10).map((tag) => String(tag).slice(0, 32)),
      status: article.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path, auth);
  }
}

export async function syncFirebaseCategory(category: CategoryDto): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const path = `categories/${category.id}`;
  try {
    await setDoc(doc(db, 'categories', category.id), {
      name: category.name.slice(0, 80),
      slug: category.slug.slice(0, 100),
      description: category.description.slice(0, 240),
      isActive: Boolean(category.isActive),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path, auth);
  }
}

export async function syncFirebaseStaticPage(page: StaticPageDto): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const path = `pages/${page.id}`;
  try {
    await setDoc(doc(db, 'pages', page.id), {
      authorId: fbUser.uid,
      authorName: page.authorName.slice(0, 100),
      title: page.title.slice(0, 160),
      slug: page.slug.slice(0, 100),
      metaDescription: page.metaDescription.slice(0, 320),
      body: page.body.slice(0, 30000),
      template: page.template,
      showInMenu: Boolean(page.showInMenu),
      status: page.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path, auth);
  }
}

export async function syncSiteHeaderSettings(settings: SiteHeaderSettingsDto): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const docPath = 'siteSettings/header_config';
  try {
    await setDoc(doc(db, 'siteSettings', 'header_config'), {
      enabled: settings.enabled,
      gscVerificationToken: settings.gscVerificationToken.slice(0, 128),
      gaMeasurementId: settings.gaMeasurementId.slice(0, 32),
      adsenseClientId: settings.adsenseClientId.slice(0, 32),
      customMetaTags: settings.customMetaTags.slice(0, 10),
      updatedBy: settings.updatedBy.slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath, auth);
  }
}

export async function syncSiteGeneralProfile(profile: SiteProfileSettingsDto): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const docPath = 'siteProfiles/default';
  try {
    await setDoc(doc(db, 'siteProfiles', 'default'), {
      branding: {
        mediaName: profile.branding.mediaName.slice(0, 80),
        tagline: profile.branding.tagline.slice(0, 160),
        logoUrl: profile.branding.logoUrl.slice(0, 300),
        iconUrl: profile.branding.iconUrl.slice(0, 300),
      },
      headerMenu: profile.headerMenu.slice(0, 15),
      pageMenu: profile.pageMenu.slice(0, 20),
      contact: profile.contact,
      socialMedia: profile.socialMedia.slice(0, 12),
      updatedBy: profile.updatedBy.slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath, auth);
  }
}

export async function syncAdSlot(slot: AdSlotDto): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const docPath = `adSlots/${slot.id}`;
  try {
    await setDoc(doc(db, 'adSlots', slot.id), {
      name: slot.name.slice(0, 80),
      formatType: slot.formatType,
      placement: slot.placement,
      sizePreset: slot.sizePreset,
      width: Math.round(slot.width),
      height: Math.round(slot.height),
      responsive: slot.responsive,
      active: slot.active,
      adsenseClientId: slot.adsenseClientId.slice(0, 32),
      adsenseSlotId: slot.adsenseSlotId.slice(0, 32),
      adsenseFormat: slot.adsenseFormat.slice(0, 20),
      fullWidthResponsive: slot.fullWidthResponsive,
      sanitizedHtmlSnippet: slot.sanitizedHtmlSnippet.slice(0, 600),
      imageUrl: slot.imageUrl.slice(0, 300),
      targetUrl: slot.targetUrl.slice(0, 500),
      altText: slot.altText.slice(0, 140),
      sponsorLabel: slot.sponsorLabel.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath, auth);
  }
}

