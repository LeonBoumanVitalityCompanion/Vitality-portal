@AGENTS.md

# Vitality Companion Portal

Interne beheer- en kwaliteitsapplicatie (QMS / MDR, CRM, offertes, facturen en productie) voor **Vitality Companion B.V.**, gehost op Vercel (`portal.vitalitycompanion.com`) met **Supabase** als database, authenticatie en bestandsopslag.

## Tech Stack

- **Framework:** Next.js `16.2.6` (App Router, Server Actions, React `19.2.4`, TypeScript `5`)
- **Styling & UI:** Tailwind CSS `4`, `@base-ui/react`, `shadcn`, `lucide-react`, `sonner`
- **Backend / Storage / Auth:** Supabase (`@supabase/ssr`, `@supabase/supabase-js`)
- **Documentverwerking & PDF:**
  - `mammoth`, `jszip`, `html-to-docx` (Word `.docx` inlezen en terugschrijven in `src/app/dashboard/documents/docxSync.ts`)
  - `html2pdf.js`, `@react-pdf/renderer` (PDF-generatie voor MDR-documenten, offertes en facturen)
- **E-mail:** `nodemailer` (`src/lib/mail.ts`)
- **MCP Server:** `mcp-server/index.js` (`@modelcontextprotocol/sdk`) voor directe koppeling van Claude met het MDR-documentensysteem.

## Belangrijkste commando's

```bash
npm install        # Installeer dependencies
npm run dev        # Start lokale dev-server op http://localhost:3010
npm run build      # Productiebuild (voer altijd uit vóór deploy/push)
npm run lint       # ESLint controle
npm run mcp        # Start de Claude MCP-server (leest .env.local)
```

## Omgevingsvariabelen

Kopieer `.env.example` naar `.env.local` en vul de waarden in (dezelfde variabelen zijn ook ingesteld in Vercel):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM`

> Commit nooit `.env.local` of andere geheime sleutels.

## Projectstructuur

```text
src/
├── middleware.ts                         # Supabase auth & sessiebescherming
├── utils/supabase/                       # client.ts, server.ts, middleware.ts
├── lib/
│   ├── constants.ts                      # Bedrijfsgegevens Vitality Companion B.V.
│   ├── mail.ts                           # Nodemailer verzendfuncties
│   ├── pdfGenerator.ts                   # Client-side PDF export voor MDR-documenten
│   └── utils.ts                          # Helpers (o.a. HTML entity cleanup)
├── components/
│   ├── ui/                               # Herbruikbare shadcn/base-ui componenten
│   ├── dashboard/Sidebar.tsx             # Hoofdnavigatie
│   ├── crm/KanbanBoard.tsx               # Drag-and-drop sales pipeline
│   └── mdr/                              # OnlineDocumentEditor, DocumentApprovalModal, DcrModal, VersionHistoryModal
└── app/
    ├── login/                            # Inlogpagina + server actions
    ├── auth/signout/                     # Uitlogroute
    └── dashboard/
        ├── page.tsx                      # Overzicht, activiteiten & takenlijst
        ├── documents/                    # MDR/QMS documentenbeheer (FileManager, actions.ts, docxSync.ts)
        ├── customers/                    # Klantenbeheer
        ├── sales/                        # Leads & sales pipeline
        ├── quotes/                       # Offertes + PDF-template
        ├── invoices/                     # Facturen + PDF-template
        ├── production/                   # Productiebeheer
        ├── settings/                     # Instellingen
        └── reset-password/               # Wachtwoord wijzigen
mcp-server/                               # Model Context Protocol server voor Claude
scripts/                                  # Lokale hulpscripts (o.a. batch vector-PDF export via Word)
*.sql                                     # Supabase database- en RLS-migratiescripts
```

## Architectuur- en MDR-conventies

1. **Next.js 16:** Let op breaking changes t.o.v. oudere Next.js versies (`AGENTS.md`). Raadpleeg zo nodig `node_modules/next/dist/docs/`.
2. **MDR Documentbeheer (`src/app/dashboard/documents/`):**
   - Documentbestanden staan in de Supabase Storage bucket `documents`.
   - Documentbeheer-metadata, versies, handtekeningen en HTML-inhoud staan als JSON in `_control/` (en automatische snapshots in `_backups/`).
   - Bij opslaan/vrijgeven vanuit `OnlineDocumentEditor.tsx` wordt via `docxSync.ts` de `.docx` in Supabase Storage ook bijgewerkt zodat downloads en systeemback-ups altijd de laatste versie bevatten.
3. **Database-wijzigingen:** SQL-schema's staan in de root (`database_setup.sql`, `auth_setup.sql`, `phase3_setup.sql`, `phase4_setup.sql`, `phase5_*.sql`, `activities_setup.sql`, `todo_*.sql`). Test RLS-policies altijd met een ingelogde gebruiker.
4. **Deployment:** Het project is gekoppeld aan Vercel (`vitality-portal`). Zorg dat `npm run build` foutloos slaagt voordat wijzigingen naar `main` worden gepusht.
