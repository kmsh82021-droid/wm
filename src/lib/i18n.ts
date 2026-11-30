import { create } from 'zustand'

export type Lang = 'en' | 'hi'

const STORAGE_KEY = 'zivic_wm_lang'

interface LangStore {
  lang: Lang
  setLang: (lang: Lang) => void
  toggleLang: () => void
}

function getInitialLang(): Lang {
  if (typeof window === 'undefined') return 'en'
  const saved = window.localStorage.getItem(STORAGE_KEY)
  return saved === 'hi' ? 'hi' : 'en'
}

export const useLangStore = create<LangStore>((set) => ({
  lang: getInitialLang(),
  setLang: (lang) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, lang)
    }
    set({ lang })
  },
  toggleLang: () =>
    set((s) => {
      const next: Lang = s.lang === 'en' ? 'hi' : 'en'
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(STORAGE_KEY, next)
      }
      return { lang: next }
    }),
}))

export const DICT = {
  en: {
    brand: 'Zivic Nexus SWM',
    tagline: 'Solid Waste Management Rules, 2026 — 3-Role Compliance Ledger',
    navDashboard: 'Dashboard',
    navEntry: 'Daily Entry',
    navReports: 'Reports & Audit',
    navSites: 'Sites & Vendors',
    navThreads: 'Queries & Alerts',
    navLanding: 'Public Impact Page',
    roleClientOwner: 'BWG Client Owner',
    roleSiteManager: 'Site Manager',
    roleVendor: 'Registered Vendor (Rule 6g)',
    roleNagarNigam: 'Nagar Nigam ULB (Read-Only)',
    roleAdmin: 'Platform Admin',
    wetWaste: 'Wet / Biodegradable (Green)',
    dryWaste: 'Dry / Recyclable (Blue)',
    sanitaryWaste: 'Sanitary Waste (Red)',
    specialCareWaste: 'Special Care / E-Waste (Amber)',
    horticultureWaste: 'Horticulture / Garden',
    compostOutput: 'On-Site Compost Output (kg)',
    biogasOutput: 'On-Site Biogas Output (m³)',
    totalLogged: 'Total Waste Logged',
    compostProduced: 'On-Site Compost Produced',
    co2Estimate: 'Est. CO₂e Diverted',
    activeSites: 'Active BWG Sites',
    submitAndLock: 'Submit Daily Entry',
    saveDraft: 'Save Draft',
    exportCsv: 'Export Excel / CSV',
    printPdf: 'Print / Save PDF (EN/HI)',
    archiveMongo: 'Archive Snapshot to MongoDB',
    readOnlyNotice:
      'Nagar Nigam (ULB) accounts have strictly read-only audit access across all Lucknow BWGs & registered vendors.',
    demoModeBanner:
      'Interactive Pilot Mode — switch between Client, Vendor, and Nagar Nigam views below, or sign in with Supabase Auth for live database writes.',
    liveModeBanner: 'Connected Live to Supabase Mumbai (RLS Active)',
  },
  hi: {
    brand: 'ज़िविक नेक्सस SWM',
    tagline: 'ठोस अपशिष्ट प्रबंधन नियम, 2026 — 3-भूमिका अनुपालन लेजर',
    navDashboard: 'डैशबोर्ड',
    navEntry: 'दैनिक प्रविष्टि',
    navReports: 'रिपोर्ट व ऑडिट',
    navSites: 'साइट्स व वेंडर',
    navThreads: 'सवाल व अलर्ट',
    navLanding: 'पब्लिक इम्पैक्ट पेज',
    roleClientOwner: 'BWG क्लाइंट ओनर',
    roleSiteManager: 'साइट मैनेजर',
    roleVendor: 'पंजीकृत वेंडर (नियम 6g)',
    roleNagarNigam: 'नगर निगम ULB (केवल अवलोकन)',
    roleAdmin: 'प्लेटफॉर्म एडमिन',
    wetWaste: 'गीला / जैव-अपघटनीय कचरा (हरा)',
    dryWaste: 'सूखा / पुनर्चक्रणीय कचरा (नीला)',
    sanitaryWaste: 'सैनिटरी अपशिष्ट (लाल)',
    specialCareWaste: 'स्पेशल केयर / ई-वेस्ट (एम्बर)',
    horticultureWaste: 'बागवानी / उद्यान अपशिष्ट',
    compostOutput: 'ऑन-साइट खाद उत्पादन (किग्रा)',
    biogasOutput: 'ऑन-साइट बायोगैस उत्पादन (m³)',
    totalLogged: 'कुल दर्ज कचरा',
    compostProduced: 'ऑन-साइट तैयार खाद',
    co2Estimate: 'अनुमानित CO₂e बचत',
    activeSites: 'सक्रिय BWG साइट्स',
    submitAndLock: 'दैनिक प्रविष्टि सबमिट करें',
    saveDraft: 'ड्राफ्ट सहेजें',
    exportCsv: 'Excel / CSV डाउनलोड करें',
    printPdf: 'प्रिंट / हिंदी PDF सहेजें',
    archiveMongo: 'MongoDB में स्नैपशॉट आर्काइव करें',
    readOnlyNotice:
      'नगर निगम (ULB) खाते को लखनऊ के सभी BWGs व पंजीकृत वेंडरों के डेटा के केवल अवलोकन (Read-Only) का अधिकार है।',
    demoModeBanner:
      'इंटरैक्टिव पायलट मोड — नीचे क्लाइंट, वेंडर और नगर निगम दृश्य बदलकर जाँचें, या लाइव डेटाबेस हेतु Supabase से लॉगिन करें।',
    liveModeBanner: 'Supabase मुंबई (RLS सक्रिय) से लाइव कनेक्टेड',
  },
} as const

export function useT() {
  const lang = useLangStore((s) => s.lang)
  return { lang, t: DICT[lang] }
}
