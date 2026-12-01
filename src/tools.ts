// Tool registry shared by the stdio and Cloudflare Worker entries.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  BUNDLE_URL,
  CHECK_URL,
  FREE_SERVERS_URL,
  frAgencyRules,
  frExecutiveOrders,
  frGetDocument,
  frPublicInspection,
  frSearchDocuments,
  InputError,
  REPO,
  SERVICES_URL,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.0';

export const META = {
  alias: 'federal-register-regulations',
  metaDescription:
    'Live U.S. Federal Register MCP server for federal rules, proposed rules, executive orders, agency regulations, and public inspection filings from federalregister.gov. Free keyless hosted endpoint.',
  intro:
    'Live U.S. Federal Register rules, proposed rules, executive orders, agency notices, and public inspection filings for AI assistants, read directly from the official federalregister.gov API.',
};

export const TOOL_INFO = [
  {
    name: 'fr_search_documents',
    blurb: 'Search U.S. Federal Register rules, proposed rules, notices, and presidential documents by keyword, agency, CFR title, date range, or significance.',
  },
  {
    name: 'fr_get_document',
    blurb: 'Retrieve full structured metadata, CFR citations, comment deadlines, docket IDs, and optional full-text excerpts for a Federal Register document number.',
  },
  {
    name: 'fr_executive_orders',
    blurb: 'List recent U.S. Presidential Executive Orders, proclamations, and memoranda by president, keyword, or publication date range.',
  },
  {
    name: 'fr_agency_rules',
    blurb: 'Track recent final rules and proposed rules from a federal agency (SEC, FDA, EPA, FTC, IRS, CFPB, or any Federal Register agency slug), including open comment periods.',
  },
  {
    name: 'fr_public_inspection',
    blurb: 'Monitor unpublished Federal Register Public Inspection filings scheduled for upcoming publication, filterable by agency, document type, or special filing status.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream Federal Register API error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => unknown) => async (a: A) => {
  try {
    return ok((await fn(a)) as any);
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION, websiteUrl: FREE_SERVERS_URL } as any, {
    instructions:
      'Live U.S. Federal Register rules, proposed rules, executive orders, agency regulations, and public inspection filings from federalregister.gov (no API key required). ' +
      'Use fr_search_documents for full-text and CFR-filtered searches, fr_get_document for full metadata and text excerpts by document number, ' +
      'fr_executive_orders for presidential actions, fr_agency_rules for agency-specific rulemakings and open comment periods (supports short codes like SEC, FDA, EPA, FTC, IRS), ' +
      'and fr_public_inspection for upcoming unpublished filings. ' +
      `Explore more free live-data MCP servers at ${FREE_SERVERS_URL}, run automated MCP checks at ${CHECK_URL}, request a security audit at ${SERVICES_URL}, or unlock commercial MCP tools in the Zovo Pro Bundle at ${BUNDLE_URL}.`,
  });

  server.registerTool(
    'fr_search_documents',
    {
      title: 'Search Federal Register documents',
      description:
        'Search official U.S. Federal Register rules, proposed rules, notices, and presidential documents by keyword, document type (RULE, PRORULE, NOTICE, PRESDOCU), agency code or slug (e.g. "SEC", "FDA", "EPA"), CFR title/part, significance, and publication date range.',
      inputSchema: {
        query: z.string().optional().describe('Keyword or phrase search query (e.g. "artificial intelligence", "cybersecurity disclosure").'),
        document_types: z
          .array(z.enum(['RULE', 'PRORULE', 'NOTICE', 'PRESDOCU']))
          .optional()
          .describe('Optional filter by document type: RULE (final rule), PRORULE (proposed rule), NOTICE, or PRESDOCU (presidential document).'),
        agencies: z
          .array(z.string())
          .optional()
          .describe('Optional list of federal agency short codes (e.g. ["SEC", "FDA", "EPA"]) or Federal Register agency slugs.'),
        start_date: z.string().optional().describe('Optional minimum publication date inclusive (YYYY-MM-DD).'),
        end_date: z.string().optional().describe('Optional maximum publication date inclusive (YYYY-MM-DD).'),
        significant_only: z
          .boolean()
          .optional()
          .describe('When true, return only economically or policy significant regulatory actions under EO 12866.'),
        cfr_title: z.number().int().min(1).max(50).optional().describe('Optional Code of Federal Regulations (CFR) title number (1 to 50, e.g. 17 for SEC, 21 for FDA).'),
        cfr_part: z.string().optional().describe('Optional CFR part number (requires cfr_title, e.g. "240").'),
        order: z.enum(['newest', 'oldest', 'relevance']).optional().describe('Sort order. Defaults to "relevance" when query is set, otherwise "newest".'),
        limit: z.number().int().min(1).max(25).optional().describe('Maximum documents to return (1 to 25). Default 10.'),
        page: z.number().int().min(1).max(50).optional().describe('Results page number (1 to 50). Default 1.'),
      },
      annotations: { title: 'Search Federal Register documents', ...RO },
    },
    wrap((a: any) => frSearchDocuments(fetchText, a))
  );

  server.registerTool(
    'fr_get_document',
    {
      title: 'Get Federal Register document details',
      description:
        'Retrieve complete structured metadata for a specific U.S. Federal Register document by document_number (e.g. "2026-24114"), including citation, dates, effective date, comment deadline, CFR references, docket IDs, RINs, Regulations.gov links, and an optional plain-text body excerpt.',
      inputSchema: {
        document_number: z.string().min(3).describe('Federal Register document number (e.g. "2026-24114", "2026-23951").'),
        include_body_excerpt: z
          .boolean()
          .optional()
          .describe('When true, fetch the official full-text HTML and return a clean plain-text excerpt. Default false.'),
        max_excerpt_chars: z
          .number()
          .int()
          .min(500)
          .max(12000)
          .optional()
          .describe('Maximum characters for body_excerpt when include_body_excerpt is true (500 to 12000). Default 3000.'),
      },
      annotations: { title: 'Get Federal Register document details', ...RO },
    },
    wrap((a: any) => frGetDocument(fetchText, a))
  );

  server.registerTool(
    'fr_executive_orders',
    {
      title: 'Get Presidential Executive Orders',
      description:
        'Retrieve recent U.S. Presidential Executive Orders, proclamations, memoranda, or determinations from the official Federal Register API, with EO numbers, signing dates, Federal Register citations, and PDF/HTML links.',
      inputSchema: {
        president: z
          .string()
          .optional()
          .describe('Optional president slug (e.g. "donald-trump", "joe-biden", "barack-obama"). Omit for all presidents.'),
        presidential_document_type: z
          .enum(['executive_order', 'proclamation', 'presidential_memorandum', 'determination', 'all'])
          .optional()
          .describe('Presidential document subtype. Default "executive_order".'),
        query: z.string().optional().describe('Optional keyword filter (e.g. "tariff", "energy", "artificial intelligence").'),
        start_date: z.string().optional().describe('Optional minimum publication date inclusive (YYYY-MM-DD).'),
        end_date: z.string().optional().describe('Optional maximum publication date inclusive (YYYY-MM-DD).'),
        limit: z.number().int().min(1).max(25).optional().describe('Maximum documents to return (1 to 25). Default 10.'),
      },
      annotations: { title: 'Get Presidential Executive Orders', ...RO },
    },
    wrap((a: any) => frExecutiveOrders(fetchText, a))
  );

  server.registerTool(
    'fr_agency_rules',
    {
      title: 'Get federal agency rules and proposed rules',
      description:
        'Retrieve recent Final Rules and Proposed Rules for a specific U.S. federal agency. Accepts common abbreviations ("SEC", "FDA", "EPA", "FTC", "FCC", "IRS", "CFPB", "OSHA", "CFTC", "FINCEN", "OFAC", "HHS", "DOD", "DOE") or any Federal Register agency slug. Supports filtering for open public comment periods and significant rules.',
      inputSchema: {
        agency: z
          .string()
          .min(2)
          .describe('Federal agency abbreviation (e.g. "SEC", "FDA", "EPA", "FTC") or Federal Register slug (e.g. "securities-and-exchange-commission").'),
        rule_stage: z
          .enum(['all', 'final', 'proposed'])
          .optional()
          .describe('Filter by rulemaking stage: "all" (final + proposed), "final" (RULE), or "proposed" (PRORULE). Default "all".'),
        comment_period_open: z
          .boolean()
          .optional()
          .describe('When true, return only rules with public comment deadlines on or after today.'),
        significant_only: z
          .boolean()
          .optional()
          .describe('When true, return only significant regulatory actions.'),
        query: z.string().optional().describe('Optional keyword filter within the agency rules.'),
        start_date: z.string().optional().describe('Optional minimum publication date inclusive (YYYY-MM-DD).'),
        limit: z.number().int().min(1).max(25).optional().describe('Maximum rules to return (1 to 25). Default 10.'),
      },
      annotations: { title: 'Get federal agency rules and proposed rules', ...RO },
    },
    wrap((a: any) => frAgencyRules(fetchText, a))
  );

  server.registerTool(
    'fr_public_inspection',
    {
      title: 'Get Federal Register Public Inspection filings',
      description:
        'Retrieve current unpublished Federal Register Public Inspection documents scheduled for upcoming official publication. Ideal for early compliance monitoring of imminent final rules, proposed rules, and presidential documents.',
      inputSchema: {
        agency: z
          .string()
          .optional()
          .describe('Optional federal agency abbreviation (e.g. "SEC", "FDA", "EPA") or Federal Register slug.'),
        document_type: z
          .enum(['RULE', 'PRORULE', 'NOTICE', 'PRESDOCU'])
          .optional()
          .describe('Optional document type filter: RULE, PRORULE, NOTICE, or PRESDOCU.'),
        special_filing_only: z
          .boolean()
          .optional()
          .describe('When true, return only special filings posted ahead of the regular filing schedule.'),
        limit: z.number().int().min(1).max(50).optional().describe('Maximum filings to return (1 to 50). Default 15.'),
      },
      annotations: { title: 'Get Federal Register Public Inspection filings', ...RO },
    },
    wrap((a: any) => frPublicInspection(fetchText, a))
  );

  return server;
}
