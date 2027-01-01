import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'

// Import translation files
import enCommon from '../locales/en/common.json'
import enDashboard from '../locales/en/dashboard.json'
import enWines from '../locales/en/wines.json'
import enWineries from '../locales/en/wineries.json'
import enPairing from '../locales/en/pairing.json'
import enAuth from '../locales/en/auth.json'
import enSettings from '../locales/en/settings.json'
import enBuying from '../locales/en/buying.json'
import enChat from '../locales/en/chat.json'

import deCommon from '../locales/de-CH/common.json'
import deDashboard from '../locales/de-CH/dashboard.json'
import deWines from '../locales/de-CH/wines.json'
import deWineries from '../locales/de-CH/wineries.json'
import dePairing from '../locales/de-CH/pairing.json'
import deAuth from '../locales/de-CH/auth.json'
import deSettings from '../locales/de-CH/settings.json'
import deBuying from '../locales/de-CH/buying.json'
import deChat from '../locales/de-CH/chat.json'

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: {
        common: enCommon,
        dashboard: enDashboard,
        wines: enWines,
        wineries: enWineries,
        pairing: enPairing,
        auth: enAuth,
        settings: enSettings,
        buying: enBuying,
        chat: enChat,
      },
      'de-CH': {
        common: deCommon,
        dashboard: deDashboard,
        wines: deWines,
        wineries: deWineries,
        pairing: dePairing,
        auth: deAuth,
        settings: deSettings,
        buying: deBuying,
        chat: deChat,
      },
    },
    fallbackLng: 'en',
    supportedLngs: ['en', 'de-CH'],
    defaultNS: 'common',
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'i18nextLng',
      // Map any "de*" locale to de-CH; everything else to en.
      convertDetectedLanguage: (lng: string) =>
        lng.toLowerCase().startsWith('de') ? 'de-CH' : 'en',
    },
    interpolation: {
      escapeValue: false, // React already escapes
    },
  })

export default i18n
