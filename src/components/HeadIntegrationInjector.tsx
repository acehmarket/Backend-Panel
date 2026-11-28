import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    adsbygoogle?: unknown[];
  }
}

const MANAGED_ATTR = 'data-haze-head';

export function HeadIntegrationInjector() {
  const { headerSettings, siteProfile } = useAuth();

  useEffect(() => {
    if (!siteProfile?.branding) return;
    const { mediaName, tagline, iconUrl } = siteProfile.branding;
    if (mediaName) {
      document.title = tagline ? `${mediaName} — ${tagline}` : mediaName;
    }
    if (tagline) {
      const descMeta = document.head.querySelector('meta[name="description"]');
      if (descMeta) {
        descMeta.setAttribute('content', tagline);
      }
    }
    const existingIcon = document.head.querySelector('link[data-haze-favicon]');
    if (iconUrl) {
      const linkEl = (existingIcon as HTMLLinkElement | null) ?? document.createElement('link');
      linkEl.setAttribute('rel', 'icon');
      linkEl.setAttribute('data-haze-favicon', 'true');
      linkEl.setAttribute('href', iconUrl);
      if (!existingIcon) {
        document.head.appendChild(linkEl);
      }
    } else if (existingIcon) {
      existingIcon.remove();
    }
  }, [siteProfile]);

  useEffect(() => {
    const head = document.head;
    if (!head) return;

    // Remove previously injected managed elements before syncing latest config
    head.querySelectorAll(`[${MANAGED_ATTR}]`).forEach((el) => el.remove());

    if (!headerSettings || !headerSettings.enabled) {
      return;
    }

    // 1. Google Search Console verification meta tag
    if (headerSettings.gscVerificationToken) {
      const meta = document.createElement('meta');
      meta.setAttribute('name', 'google-site-verification');
      meta.setAttribute('content', headerSettings.gscVerificationToken);
      meta.setAttribute(MANAGED_ATTR, 'gsc');
      head.appendChild(meta);
    }

    // 2. Google Analytics (GA4 / GT) verified script loader + safe gtag config
    if (headerSettings.gaMeasurementId) {
      const gaScript = document.createElement('script');
      gaScript.async = true;
      gaScript.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(headerSettings.gaMeasurementId)}`;
      gaScript.setAttribute(MANAGED_ATTR, 'ga4');
      head.appendChild(gaScript);

      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag(...args: unknown[]) {
        window.dataLayer?.push(args);
      };
      window.gtag('js', new Date());
      window.gtag('config', headerSettings.gaMeasurementId);
    }

    // 3. Google AdSense Publisher script loader
    if (headerSettings.adsenseClientId) {
      const adsScript = document.createElement('script');
      adsScript.async = true;
      adsScript.crossOrigin = 'anonymous';
      adsScript.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(headerSettings.adsenseClientId)}`;
      adsScript.setAttribute(MANAGED_ATTR, 'adsense');
      head.appendChild(adsScript);
    }

    // 4. Custom verification meta tags
    headerSettings.customMetaTags.forEach((tag, idx) => {
      if (!tag.name || !tag.content) return;
      const customMeta = document.createElement('meta');
      customMeta.setAttribute('name', tag.name);
      customMeta.setAttribute('content', tag.content);
      customMeta.setAttribute(MANAGED_ATTR, `custom-${idx}`);
      head.appendChild(customMeta);
    });
  }, [headerSettings]);

  return null;
}
