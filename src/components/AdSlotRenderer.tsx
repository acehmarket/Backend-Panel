import React, { useEffect } from 'react';
import { ExternalLink, Sparkles } from 'lucide-react';
import type { AdSlotDto } from '../types/editorial';

function isSafeDisplayImage(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeTargetHref(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

interface AdSlotRendererProps {
  slot: AdSlotDto;
  compactPreview?: boolean;
}

export function AdSlotRenderer({ slot, compactPreview = false }: AdSlotRendererProps) {
  useEffect(() => {
    if (slot.formatType === 'html_size' && slot.active) {
      try {
        window.adsbygoogle = window.adsbygoogle || [];
        window.adsbygoogle.push({});
      } catch {
        // Ignore AdSense queue errors when blocked in local preview
      }
    }
  }, [slot.id, slot.formatType, slot.active, slot.adsenseSlotId]);

  const maxW = compactPreview ? Math.min(slot.width, 520) : slot.width;
  const aspectHeight =
    compactPreview && slot.width > 520
      ? Math.round((slot.height / slot.width) * maxW)
      : slot.height;

  if (slot.formatType === 'manual_image') {
    const safeImg = isSafeDisplayImage(slot.imageUrl) ? slot.imageUrl : '';
    const safeHref = isSafeTargetHref(slot.targetUrl) ? slot.targetUrl : '#';

    return (
      <div
        data-testid={`ad-slot-${slot.id}`}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111E21] p-3 flex flex-col items-center gap-2 overflow-hidden"
      >
        <div className="w-full flex items-center justify-between text-[11px] text-slate-400">
          <span>{slot.sponsorLabel || 'Sponsored Display'}</span>
          <span className="font-mono tabular-nums">
            {slot.responsive ? 'Responsive' : `${slot.width} × ${slot.height}`}
          </span>
        </div>

        <a
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer sponsored"
          className="group relative block overflow-hidden rounded-lg border border-slate-200/80 dark:border-slate-700/80 max-w-full"
          style={
            slot.responsive
              ? { width: '100%', maxWidth: '728px', height: `${Math.min(aspectHeight, 180)}px` }
              : { width: `${maxW}px`, maxWidth: '100%', height: `${aspectHeight}px` }
          }
        >
          {safeImg ? (
            <img
              src={safeImg}
              alt={slot.altText || slot.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="w-full h-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs text-slate-500">
              Gambar iklan belum diatur
            </div>
          )}
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-medium">
            <span>{slot.altText || slot.name}</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </span>
        </a>
      </div>
    );
  }

  // formatType === 'html_size' (Safe React JSX rendering for sanitized AdSense attributes)
  return (
    <div
      data-testid={`ad-slot-${slot.id}`}
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111E21] p-3 flex flex-col items-center gap-2 overflow-hidden"
    >
      <div className="w-full flex items-center justify-between text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-emerald-500" />
          <span>Google AdSense · {slot.adsenseFormat}</span>
        </span>
        <span className="font-mono tabular-nums">
          {slot.responsive ? 'Responsive Auto' : `${slot.width} × ${slot.height} px`}
        </span>
      </div>

      <div
        className="relative rounded-lg border border-dashed border-emerald-500/40 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-center overflow-hidden max-w-full"
        style={
          slot.responsive
            ? { width: '100%', minHeight: `${Math.min(aspectHeight, 140)}px` }
            : { width: `${maxW}px`, maxWidth: '100%', height: `${aspectHeight}px` }
        }
      >
        <ins
          className="adsbygoogle block w-full h-full"
          style={
            slot.responsive
              ? { display: 'block', width: '100%', minHeight: `${Math.min(aspectHeight, 120)}px` }
              : { display: 'inline-block', width: `${maxW}px`, height: `${aspectHeight}px` }
          }
          data-ad-client={slot.adsenseClientId}
          data-ad-slot={slot.adsenseSlotId}
          data-ad-format={slot.adsenseFormat}
          data-full-width-responsive={slot.fullWidthResponsive ? 'true' : 'false'}
        />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {slot.name}
          </p>
          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {slot.adsenseClientId} · Slot {slot.adsenseSlotId}
          </p>
        </div>
      </div>
    </div>
  );
}
