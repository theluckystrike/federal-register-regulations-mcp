# federal-register-regulations-mcp

Live U.S. Federal Register rules, proposed rules, executive orders, agency notices, and public inspection filings served over Model Context Protocol (MCP). Connects directly to the official `federalregister.gov/api/v1` public JSON API with zero API keys and zero sign-up.

## Hosted endpoint

Connect any Streamable HTTP MCP client directly to the free hosted Cloudflare Worker endpoint.

```text
https://federal-register-regulations-mcp.lipmichal.workers.dev/mcp
```

## Available tools

| Tool | Purpose |
| --- | --- |
| `fr_search_documents` | Search rules, proposed rules, notices, and presidential documents by keyword, agency, CFR title, date range, or significance |
| `fr_get_document` | Retrieve full structured metadata, CFR citations, comment deadlines, docket IDs, and optional plain-text excerpts by document number |
| `fr_executive_orders` | List recent U.S. Presidential Executive Orders, proclamations, and memoranda by president, keyword, or date range |
| `fr_agency_rules` | Track final rules and proposed rules by federal agency abbreviation (SEC, FDA, EPA, FTC, IRS, CFPB, and more) with open comment period filtering |
| `fr_public_inspection` | Monitor unpublished Public Inspection documents scheduled for upcoming Federal Register publication |

## Client configuration

Add the remote URL to Claude Desktop, Cursor, or VS Code MCP settings.

```json
{
  "mcpServers": {
    "federal-register-regulations": {
      "url": "https://federal-register-regulations-mcp.lipmichal.workers.dev/mcp"
    }
  }
}
```

## Run locally over stdio

Build and start the local stdio transport with Node 20 or newer.

```bash
npm install
npm run build
npm start
```

## Compliance and reliability

All requests to `federalregister.gov` send an explicit `User-Agent` header (`McpStamp-FederalRegister/1.0 (support@zovo.one)`). Edge caching on Cloudflare Workers applies strictly to HTTP 2xx responses so upstream errors are never cached. Every tool exposes read-only, non-destructive, open-world annotations and negotiates protocol version `2026-07-28` cleanly to `2025-11-25`.

## More MCP servers and pro tools

Browse additional free live-data MCP servers at [mcpstamp.com/free-servers](https://www.mcpstamp.com/free-servers/). Run automated compliance checks on your own endpoints with [McpStamp Check](https://www.mcpstamp.com/check/), or book a security review through [McpStamp Audit Services](https://www.mcpstamp.com/services/#audit). For commercial MCP servers built for production teams, see the [Zovo Pro MCP Bundle](https://mcp.zovo.one/buy/bundle?src=federal-register).
