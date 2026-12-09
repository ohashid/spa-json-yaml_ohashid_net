import { useEffect } from 'react';
import { t } from '../i18n/core';

export const ADSENSE_CLIENT = 'ca-pub-4891652781987475';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * AdSense の広告ユニット。slot (広告ユニット ID) が未設定なら何も表示しない。
 * 広告ユニット ID は、ビルド時の環境変数 VITE_AD_SLOT_TOP / VITE_AD_SLOT_BOTTOM で渡す。
 */
export function AdSlot({ slot, position }: { slot: string | undefined; position: 'top' | 'bottom' }) {
  useEffect(() => {
    if (!slot) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      /* 開発時の StrictMode で 2 回呼ばれたときなど。無視する */
    }
  }, [slot]);

  if (!slot) return null;
  return (
    <aside className={`ad ad-${position}`} aria-label={t.ad}>
      <span className="ad-label">{t.ad}</span>
      <ins
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={ADSENSE_CLIENT}
        data-ad-slot={slot}
        data-ad-format="horizontal"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
