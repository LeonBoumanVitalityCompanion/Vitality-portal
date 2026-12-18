# Vitality Companion MDR Portal — Claude MCP Server

Deze **Model Context Protocol (MCP) Server** stelt **Claude AI** (via Claude Desktop of Claude CLI / Agent) in staat om rechtstreeks documenten in het Vitality Companion Documentenportaal te lezen, bewerken, doorzoeken en van status te wijzigen, **zonder dat je handmatig bestanden hoeft te downloaden of uploaden**.

---

## 🛠 Beschikbare Tools voor Claude

| Tool | Beschrijving | Belangrijkste Parameters |
| :--- | :--- | :--- |
| `list_folders` | Overzicht van alle mappen (bijv. `01_QMS_ISO13485`, `02_Risk_Management_ISO14971`) | `parent_id` (optioneel) |
| `list_documents` | Overzicht van documenten gefilterd per map of status | `folder_name`, `folder_id`, `status` |
| `get_document` | Haal de volledige inhoud (HTML), metadatatabel en revisiehistorie op | `identifier` (code, bijv. `RMP-VC01-001` of UUID) |
| `update_document_content` | Werk de inhoud van een document direct bij met automatische audit-backup | `identifier`, `content`, `author_name`, `change_reason` |
| `update_document_metadata` | Pas versie, documentdatum, status of reviewers aan | `identifier`, `version`, `docDate`, `status`, `author` |
| `submit_for_review` | Dien een document officieel in voor keuring (`IN REVIEW`) | `identifier`, `submitter_name`, `note` |
| `search_documents` | Doorzoek alle documenten op trefwoorden, normparagrafen of `[OPEN ACTIE]` | `query`, `folder_name` (optioneel) |
| `get_system_overview` | Totaaloverzicht van het gehele QMS / MDR documentensysteem en statusverdeling | Geen |

---

## 🚀 Installatie & Configuratie in Claude Desktop

### Stap 1: Open de Claude Desktop configuratie
Open het volgende bestand op je computer:
* **Windows**: `%APPDATA%\Claude\claude_desktop_config.json`
  *(Typ `Win + R`, voer `%APPDATA%\Claude` in en open `claude_desktop_config.json`)*
* **macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`

### Stap 2: Voeg de Vitality MCP Server toe
Voeg het `vitality-portal` configuratieblok toe onder `mcpServers`:

```json
{
  "mcpServers": {
    "vitality-portal": {
      "command": "node",
      "args": [
        "C:\\Users\\LeonBoumanLNTrading\\LN-Trading\\LN-Trading - Documenten\\6. Vitality Group\\2. Applicatie\\vitality-portal\\mcp-server\\index.js"
      ]
    }
  }
}
```

> [!NOTE]
> De MCP-server laadt automatisch de Supabase-sleutels uit `.env.local`. Je hoeft geen wachtwoorden of API-keys handmatig in het JSON-bestand te zetten.

### Stap 3: Herstart Claude Desktop
Sluit Claude Desktop volledig af en start het opnieuw op. Je ziet nu een **hamer-icoontje (🔨)** onderin het chatvenster met alle 8 Vitality MDR tools actief.

---

## 💡 Voorbeeldprompts voor Claude

Zodra MCP gekoppeld is, kun je Claude direct opdrachten geven zoals:

1. *"Claude, geef me een overzicht van alle documenten in de map `02_Risk_Management_ISO14971` en hun status."*
2. *"Lees document `RMP-VC01-001` en controleer of alle open acties zijn ingevuld."*
3. *"Werk sectie 4 van `SOP-QMS-007` bij met de aangescherpte root-cause analyse conform ISO 13485 §8.5.2 en sla dit direct op."*
4. *"Zoek door alle documenten naar vermeldingen van de golflengte 650nm en de laserveiligheidsklasse."*
5. *"Dien het document `SWP-VC01-001` in voor keuring met als notitie 'Gereed voor review door Konrad'."*

---

## 🛡 Beveiliging & Audit Trail
* **Automatische Snapshots**: Bij elke bewerking via MCP wordt vóór het opslaan een volledige JSON-snapshot weggeschreven in de map `_backups/` in Supabase. Er kan nooit per ongeluk data verloren gaan.
* **Metadata Integriteit**: Status, versienummering en documentdata blijven consistent gesynchroniseerd met het dashboard en de verkenner.
