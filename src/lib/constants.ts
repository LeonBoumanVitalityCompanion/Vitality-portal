export type DocumentCategory = {
  id: string
  name: string
  description: string
  icon: string
}

export const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  { id: 'directie', name: 'Directie & Strategie', description: 'Business plans, notulen, strategische visie', icon: 'Briefcase' },
  { id: 'financieel', name: 'Financieel & Administratie', description: 'Facturen, bonnen, jaarrekeningen, belasting', icon: 'Landmark' },
  { id: 'hr', name: 'HR & Personeel', description: 'Arbeidscontracten, beleid, onboarding, verzuim', icon: 'Users' },
  { id: 'juridisch', name: 'Juridisch & Compliance', description: 'NDA\'s, patenten, certificeringen (ISO/CE)', icon: 'Scale' },
  { id: 'sales', name: 'Sales & Marketing', description: 'Brochures, offertes, presentaties, prijslijsten', icon: 'TrendingUp' },
  { id: 'productie', name: 'Productie & Supply Chain', description: 'BOMs, inkooporders, QA rapporten, logistiek', icon: 'Factory' },
  { id: 'rd', name: 'Klinisch & R&D', description: 'Klinische studies, testrapporten, product specificaties', icon: 'Microscope' },
  { id: 'it', name: 'IT & Systemen', description: 'Software licenties, veiligheidsprotocollen, handleidingen', icon: 'Monitor' },
  { id: 'support', name: 'Klantenservice', description: 'FAQ\'s, reparatie protocollen, klantcommunicatie', icon: 'Headset' },
  { id: 'algemeen', name: 'Algemeen', description: 'Overige bestanden', icon: 'Folder' },
]

export const SALES_STAGES = [
  { id: 'new', name: 'Nieuwe Lead', color: 'bg-blue-100 text-blue-700' },
  { id: 'contacted', name: 'Contact Gehad', color: 'bg-yellow-100 text-yellow-700' },
  { id: 'quote', name: 'Offerte Gestuurd', color: 'bg-purple-100 text-purple-700' },
  { id: 'negotiation', name: 'Onderhandeling', color: 'bg-orange-100 text-orange-700' },
  { id: 'won', name: 'Gewonnen', color: 'bg-green-100 text-green-700' },
  { id: 'lost', name: 'Verloren', color: 'bg-red-100 text-red-700' },
]

export const PRODUCTION_STAGES = [
  { id: 'queue', name: 'In Wachtrij', color: 'bg-slate-100 text-slate-700' },
  { id: 'assembly', name: 'Assemblage', color: 'bg-blue-100 text-blue-700' },
  { id: 'qa', name: 'Kwaliteitscontrole', color: 'bg-yellow-100 text-yellow-700' },
  { id: 'ready', name: 'Klaar voor verzending', color: 'bg-green-100 text-green-700' },
  { id: 'delivered', name: 'Geleverd', color: 'bg-emerald-100 text-emerald-700' },
]

export const COMPANY_INFO = {
  name: 'Vitality Companion B.V.',
  address: 'Zuiderwal 3',
  zipCode: '3421 CZ',
  city: 'Oudewater',
  country: 'Nederland',
  website: 'www.vitalitycompanion.com',
  email: 'info@vitalitycompanion.com',
  btw: 'NL866171496B01',
  kvk: '92784461',
  iban: 'NL26 RABO 0383 7678 65',
}

export const BRAND_COLORS = {
  navy: '#1C4070',
  red: '#ED002E',
  teal: '#11A99A',
  darkGreen: '#01705D',
}
