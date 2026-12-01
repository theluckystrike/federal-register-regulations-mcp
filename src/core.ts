// Core U.S. Federal Register API v1 query helpers shared by stdio and Cloudflare Worker runtimes.
import type { FetchText } from './types.js';

export const REPO = 'federal-register-regulations-mcp';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const BUNDLE_URL = 'https://mcp.zovo.one/buy/bundle?src=federal-register';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';

const FR_API_BASE = 'https://www.federalregister.gov/api/v1';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

export const AGENCY_ALIASES: Record<string, string> = {
  SEC: 'securities-and-exchange-commission',
  FDA: 'food-and-drug-administration',
  EPA: 'environmental-protection-agency',
  FTC: 'federal-trade-commission',
  FCC: 'federal-communications-commission',
  IRS: 'internal-revenue-service',
  HHS: 'health-and-human-services-department',
  DOJ: 'justice-department',
  DOL: 'labor-department',
  DOT: 'transportation-department',
  DOE: 'energy-department',
  DOD: 'defense-department',
  TREASURY: 'treasury-department',
  CFTC: 'commodity-futures-trading-commission',
  CFPB: 'consumer-financial-protection-bureau',
  OSHA: 'occupational-safety-and-health-administration',
  CMS: 'centers-for-medicare-medicaid-services',
  FAA: 'federal-aviation-administration',
  FINCEN: 'financial-crimes-enforcement-network',
  OFAC: 'foreign-assets-control-office',
  USPTO: 'patent-and-trademark-office',
  FDIC: 'federal-deposit-insurance-corporation',
  OCC: 'comptroller-of-the-currency',
  FED: 'federal-reserve-system',
  BIS: 'industry-and-security-bureau',
  DHS: 'homeland-security-department',
  CISA: 'cybersecurity-and-infrastructure-security-agency',
  NLRB: 'national-labor-relations-board',
  EEOC: 'equal-employment-opportunity-commission',
  FERC: 'federal-energy-regulatory-commission',
  NRC: 'nuclear-regulatory-commission',
  EOP: 'executive-office-of-the-president',
  DEA: 'drug-enforcement-administration',
  CDC: 'centers-for-disease-control-and-prevention',
  USDA: 'agriculture-department',
  COMMERCE: 'commerce-department',
  STATE: 'state-department',
  SBA: 'small-business-administration',
};

const DOC_TYPE_MAP: Record<string, string> = {
  RULE: 'RULE',
  PRORULE: 'PRORULE',
  NOTICE: 'NOTICE',
  PRESDOCU: 'PRESDOCU',
  FINAL_RULE: 'RULE',
  PROPOSED_RULE: 'PRORULE',
  PRESIDENTIAL_DOCUMENT: 'PRESDOCU',
};

const SEARCH_FIELDS = [
  'title',
  'type',
  'subtype',
  'abstract',
  'action',
  'document_number',
  'citation',
  'publication_date',
  'effective_on',
  'comments_close_on',
  'signing_date',
  'executive_order_number',
  'significant',
  'agencies',
  'cfr_references',
  'docket_ids',
  'regulation_id_numbers',
  'html_url',
  'pdf_url',
];

function validateDate(value: string | undefined, label: string): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new InputError(`${label} must use YYYY-MM-DD format (received "${value}").`);
  }
  return trimmed;
}

export function normalizeAgencySlug(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new InputError('agency cannot be empty.');
  const upper = trimmed.toUpperCase();
  if (AGENCY_ALIASES[upper]) return AGENCY_ALIASES[upper];
  return trimmed
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeDocumentNumber(raw: string): string {
  const cleaned = raw.trim().replace(/^FR\s+/i, '');
  if (!/^[A-Za-z0-9-]+$/.test(cleaned)) {
    throw new InputError(`Invalid Federal Register document_number "${raw}". Example: "2026-24114".`);
  }
  return cleaned;
}

function normalizeCfrRefs(refs: unknown): string[] {
  if (!Array.isArray(refs)) return [];
  return refs
    .map((r: any) => {
      if (!r || typeof r !== 'object') return null;
      const title = r.title != null ? `${r.title} CFR` : '';
      const part = r.part ? ` Part ${r.part}` : '';
      const chapter = !r.part && r.chapter ? ` Chapter ${r.chapter}` : '';
      return `${title}${part}${chapter}`.trim() || null;
    })
    .filter((x): x is string => Boolean(x));
}

function normalizeAgencies(agencies: unknown): Array<{ name: string; slug: string | null }> {
  if (!Array.isArray(agencies)) return [];
  return agencies
    .filter((a: any) => a && (a.name || a.raw_name))
    .map((a: any) => ({
      name: String(a.name ?? a.raw_name).trim(),
      slug: a.slug ? String(a.slug) : null,
    }));
}

function formatDocumentSummaryItem(doc: any) {
  return {
    document_number: doc.document_number ?? null,
    title: typeof doc.title === 'string' ? doc.title.trim() : null,
    type: doc.type ?? null,
    subtype: doc.subtype ?? null,
    publication_date: doc.publication_date ?? null,
    effective_on: doc.effective_on ?? null,
    comments_close_on: doc.comments_close_on ?? null,
    signing_date: doc.signing_date ?? null,
    executive_order_number: doc.executive_order_number ?? null,
    citation: doc.citation ?? null,
    action: doc.action ?? null,
    significant: doc.significant ?? null,
    agencies: normalizeAgencies(doc.agencies),
    cfr_references: normalizeCfrRefs(doc.cfr_references),
    docket_ids: Array.isArray(doc.docket_ids) ? doc.docket_ids : [],
    regulation_id_numbers: Array.isArray(doc.regulation_id_numbers) ? doc.regulation_id_numbers : [],
    abstract: typeof doc.abstract === 'string' ? doc.abstract.trim() : null,
    html_url: doc.html_url ?? null,
    pdf_url: doc.pdf_url ?? null,
  };
}

function stripHtml(html: string, maxChars: number): string {
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars).trim()}...`;
}

async function fetchJson(fetchText: FetchText, url: string, cacheTtl = 300): Promise<any> {
  const raw = await fetchText(url, { cacheTtl });
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('Upstream Federal Register API returned invalid JSON.');
  }
}

export async function frSearchDocuments(
  fetchText: FetchText,
  args: {
    query?: string;
    document_types?: string[];
    agencies?: string[];
    start_date?: string;
    end_date?: string;
    significant_only?: boolean;
    cfr_title?: number;
    cfr_part?: string;
    order?: 'newest' | 'oldest' | 'relevance';
    limit?: number;
    page?: number;
  }
) {
  const startDate = validateDate(args.start_date, 'start_date');
  const endDate = validateDate(args.end_date, 'end_date');
  const limit = Math.min(Math.max(args.limit ?? 10, 1), 25);
  const page = Math.min(Math.max(args.page ?? 1, 1), 50);

  const params = new URLSearchParams();
  params.set('per_page', String(limit));
  params.set('page', String(page));
  params.set('order', args.order ?? (args.query ? 'relevance' : 'newest'));

  for (const field of SEARCH_FIELDS) {
    params.append('fields[]', field);
  }

  if (args.query?.trim()) {
    params.set('conditions[term]', args.query.trim());
  }

  if (args.document_types && args.document_types.length > 0) {
    for (const rawType of args.document_types) {
      const normalized = DOC_TYPE_MAP[rawType.trim().toUpperCase()];
      if (!normalized) {
        throw new InputError(
          `Unsupported document type "${rawType}". Use RULE, PRORULE, NOTICE, or PRESDOCU.`
        );
      }
      params.append('conditions[type][]', normalized);
    }
  }

  if (args.agencies && args.agencies.length > 0) {
    for (const ag of args.agencies) {
      params.append('conditions[agencies][]', normalizeAgencySlug(ag));
    }
  }

  if (startDate) params.set('conditions[publication_date][gte]', startDate);
  if (endDate) params.set('conditions[publication_date][lte]', endDate);
  if (args.significant_only) params.set('conditions[significant]', '1');
  if (args.cfr_title != null) {
    params.set('conditions[cfr][title]', String(args.cfr_title));
    if (args.cfr_part?.trim()) {
      params.set('conditions[cfr][part]', args.cfr_part.trim());
    }
  }

  const url = `${FR_API_BASE}/documents.json?${params.toString()}`;
  const data = await fetchJson(fetchText, url, 300);
  const results = Array.isArray(data.results) ? data.results.map(formatDocumentSummaryItem) : [];
  const totalCount = typeof data.count === 'number' ? data.count : results.length;

  const summary =
    results.length === 0
      ? 'No Federal Register documents matched the requested filters.'
      : `Found ${totalCount.toLocaleString('en-US')} Federal Register document(s) (showing ${results.length}, page ${page}). Top result: ${results[0].document_number} (${results[0].type}, ${results[0].publication_date}) "${results[0].title}".`;

  return {
    summary,
    description: data.description ?? null,
    total_count: totalCount,
    page,
    total_pages: data.total_pages ?? 1,
    results,
    source: 'https://www.federalregister.gov/api/v1/documents.json',
  };
}

export async function frGetDocument(
  fetchText: FetchText,
  args: {
    document_number: string;
    include_body_excerpt?: boolean;
    max_excerpt_chars?: number;
  }
) {
  const docNum = normalizeDocumentNumber(args.document_number);
  const url = `${FR_API_BASE}/documents/${encodeURIComponent(docNum)}.json`;
  const doc = await fetchJson(fetchText, url, 1800);

  let bodyExcerpt: string | null = null;
  if (args.include_body_excerpt && typeof doc.body_html_url === 'string' && doc.body_html_url) {
    try {
      const html = await fetchText(doc.body_html_url, {
        cacheTtl: 1800,
        accept: 'text/html,application/xhtml+xml,*/*',
      });
      const maxChars = Math.min(Math.max(args.max_excerpt_chars ?? 3000, 500), 12000);
      bodyExcerpt = stripHtml(html, maxChars);
    } catch {
      bodyExcerpt = null;
    }
  }

  const formatted = {
    ...formatDocumentSummaryItem(doc),
    dates: doc.dates ?? null,
    volume: doc.volume ?? null,
    start_page: doc.start_page ?? null,
    end_page: doc.end_page ?? null,
    page_length: doc.page_length ?? null,
    topics: Array.isArray(doc.topics) ? doc.topics : [],
    presidential_document_number: doc.presidential_document_number ?? null,
    proclamation_number: doc.proclamation_number ?? null,
    disposition_notes: doc.disposition_notes ?? null,
    executive_order_notes: doc.executive_order_notes ?? null,
    comment_url: doc.comment_url ?? null,
    regulations_dot_gov_url: doc.regulations_dot_gov_url ?? null,
    body_html_url: doc.body_html_url ?? null,
    full_text_xml_url: doc.full_text_xml_url ?? null,
    raw_text_url: doc.raw_text_url ?? null,
    ...(args.include_body_excerpt ? { body_excerpt: bodyExcerpt } : {}),
  };

  const eoPart = formatted.executive_order_number ? ` (Executive Order ${formatted.executive_order_number})` : '';
  const summary = `Federal Register ${formatted.document_number}${eoPart}: "${formatted.title}" (${formatted.type}, published ${formatted.publication_date}, ${formatted.citation ?? 'no citation'}).`;

  return {
    summary,
    document: formatted,
    source: url,
  };
}

export async function frExecutiveOrders(
  fetchText: FetchText,
  args: {
    president?: string;
    presidential_document_type?: 'executive_order' | 'proclamation' | 'presidential_memorandum' | 'determination' | 'all';
    query?: string;
    start_date?: string;
    end_date?: string;
    limit?: number;
  }
) {
  const startDate = validateDate(args.start_date, 'start_date');
  const endDate = validateDate(args.end_date, 'end_date');
  const limit = Math.min(Math.max(args.limit ?? 10, 1), 25);
  const presType = args.presidential_document_type ?? 'executive_order';

  const params = new URLSearchParams();
  params.set('per_page', String(limit));
  params.set('order', 'newest');
  params.append('conditions[type][]', 'PRESDOCU');

  if (presType !== 'all') {
    params.append('conditions[presidential_document_type][]', presType);
  }
  if (args.president?.trim()) {
    params.set(
      'conditions[president]',
      args.president
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
    );
  }
  if (args.query?.trim()) {
    params.set('conditions[term]', args.query.trim());
  }
  if (startDate) params.set('conditions[publication_date][gte]', startDate);
  if (endDate) params.set('conditions[publication_date][lte]', endDate);

  for (const field of SEARCH_FIELDS) {
    params.append('fields[]', field);
  }

  const url = `${FR_API_BASE}/documents.json?${params.toString()}`;
  const data = await fetchJson(fetchText, url, 600);
  const results = Array.isArray(data.results) ? data.results.map(formatDocumentSummaryItem) : [];
  const totalCount = typeof data.count === 'number' ? data.count : results.length;

  const latest = results[0];
  const latestLabel = latest
    ? latest.executive_order_number
      ? `EO ${latest.executive_order_number} (${latest.publication_date}): "${latest.title}"`
      : `${latest.document_number} (${latest.publication_date}): "${latest.title}"`
    : 'none';

  const summary =
    results.length === 0
      ? 'No Presidential Documents matched the requested filters.'
      : `Retrieved ${results.length} of ${totalCount.toLocaleString('en-US')} Presidential Document(s). Most recent: ${latestLabel}.`;

  return {
    summary,
    description: data.description ?? null,
    total_count: totalCount,
    results,
    source: 'https://www.federalregister.gov/api/v1/documents.json',
  };
}

export async function frAgencyRules(
  fetchText: FetchText,
  args: {
    agency: string;
    rule_stage?: 'all' | 'final' | 'proposed';
    comment_period_open?: boolean;
    significant_only?: boolean;
    query?: string;
    start_date?: string;
    limit?: number;
  }
) {
  const slug = normalizeAgencySlug(args.agency);
  const startDate = validateDate(args.start_date, 'start_date');
  const limit = Math.min(Math.max(args.limit ?? 10, 1), 25);
  const stage = args.rule_stage ?? 'all';

  const params = new URLSearchParams();
  params.set('per_page', String(limit));
  params.set('order', 'newest');
  params.append('conditions[agencies][]', slug);

  if (stage === 'final') {
    params.append('conditions[type][]', 'RULE');
  } else if (stage === 'proposed') {
    params.append('conditions[type][]', 'PRORULE');
  } else {
    params.append('conditions[type][]', 'RULE');
    params.append('conditions[type][]', 'PRORULE');
  }

  if (args.comment_period_open) {
    const today = new Date().toISOString().slice(0, 10);
    params.set('conditions[comment_date][gte]', today);
  }
  if (args.significant_only) {
    params.set('conditions[significant]', '1');
  }
  if (args.query?.trim()) {
    params.set('conditions[term]', args.query.trim());
  }
  if (startDate) {
    params.set('conditions[publication_date][gte]', startDate);
  }

  for (const field of SEARCH_FIELDS) {
    params.append('fields[]', field);
  }

  const url = `${FR_API_BASE}/documents.json?${params.toString()}`;
  const data = await fetchJson(fetchText, url, 300);
  const results = Array.isArray(data.results) ? data.results.map(formatDocumentSummaryItem) : [];
  const totalCount = typeof data.count === 'number' ? data.count : results.length;

  const summary =
    results.length === 0
      ? `No matching Federal Register rules found for agency "${slug}".`
      : `Retrieved ${results.length} of ${totalCount.toLocaleString('en-US')} Federal Register rule(s) for ${slug}. Most recent: ${results[0].document_number} (${results[0].type}, ${results[0].publication_date}) "${results[0].title}".`;

  return {
    summary,
    agency_slug: slug,
    description: data.description ?? null,
    total_count: totalCount,
    results,
    source: 'https://www.federalregister.gov/api/v1/documents.json',
  };
}

export async function frPublicInspection(
  fetchText: FetchText,
  args: {
    agency?: string;
    document_type?: 'RULE' | 'PRORULE' | 'NOTICE' | 'PRESDOCU';
    special_filing_only?: boolean;
    limit?: number;
  }
) {
  const limit = Math.min(Math.max(args.limit ?? 15, 1), 50);
  const url = `${FR_API_BASE}/public-inspection-documents/current.json`;
  const data = await fetchJson(fetchText, url, 180);
  let items: any[] = Array.isArray(data.results) ? data.results : [];

  const agencyFilter = args.agency ? normalizeAgencySlug(args.agency) : null;
  if (agencyFilter) {
    items = items.filter((doc) =>
      Array.isArray(doc.agencies) &&
      doc.agencies.some((a: any) => String(a.slug ?? '').toLowerCase() === agencyFilter)
    );
  }

  if (args.document_type) {
    const typeLabelMap: Record<string, string> = {
      RULE: 'Rule',
      PRORULE: 'Proposed Rule',
      NOTICE: 'Notice',
      PRESDOCU: 'Presidential Document',
    };
    const expected = typeLabelMap[args.document_type];
    items = items.filter((doc) => doc.type === expected);
  }

  if (args.special_filing_only) {
    items = items.filter((doc) => doc.filing_type === 'special');
  }

  const matchedCount = items.length;
  const sliced = items.slice(0, limit).map((doc) => ({
    document_number: doc.document_number ?? null,
    title: typeof doc.title === 'string' ? doc.title.trim() : null,
    type: doc.type ?? null,
    publication_date: doc.publication_date ?? null,
    filed_at: doc.filed_at ?? null,
    filing_type: doc.filing_type ?? null,
    num_pages: doc.num_pages ?? null,
    agencies: normalizeAgencies(doc.agencies),
    docket_numbers: Array.isArray(doc.docket_numbers) ? doc.docket_numbers : [],
    toc_subject: doc.toc_subject ?? null,
    html_url: doc.html_url ?? null,
    pdf_url: doc.pdf_url ?? null,
  }));

  const summary =
    sliced.length === 0
      ? 'No current Public Inspection documents matched the requested filters.'
      : `Found ${matchedCount} current unpublished Federal Register Public Inspection document(s) (showing ${sliced.length}). Top filing: ${sliced[0].document_number} (${sliced[0].type}, scheduled ${sliced[0].publication_date}) "${sliced[0].title}".`;

  return {
    summary,
    total_current_filings: typeof data.count === 'number' ? data.count : matchedCount,
    matched_count: matchedCount,
    results: sliced,
    source: url,
  };
}
