/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** AdSense の広告ユニット ID (ヘッダーの下)。未設定なら広告を表示しない */
  readonly VITE_AD_SLOT_TOP?: string;
  /** AdSense の広告ユニット ID (フッターの上)。未設定なら広告を表示しない */
  readonly VITE_AD_SLOT_BOTTOM?: string;
}
