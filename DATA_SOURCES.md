# Data sources

This MCP server reads live public regulatory data from official U.S. Federal Register API v1 endpoints hosted by the Office of the Federal Register. No API key is required.

## Upstream endpoints

- Document search, agency rules, and executive orders from `https://www.federalregister.gov/api/v1/documents.json`
- Single document structured metadata from `https://www.federalregister.gov/api/v1/documents/{document_number}.json`
- Optional plain-text document excerpts from the official `body_html_url` returned per document
- Unpublished upcoming filings from `https://www.federalregister.gov/api/v1/public-inspection-documents/current.json`

## Caching and access policy

All upstream requests include `User-Agent: McpStamp-FederalRegister/1.0 (support@zovo.one)`. Only HTTP 2xx upstream responses are cached at the Cloudflare edge.
