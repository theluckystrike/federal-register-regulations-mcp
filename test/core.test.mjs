import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  frAgencyRules,
  frExecutiveOrders,
  frGetDocument,
  frPublicInspection,
  frSearchDocuments,
  InputError,
  normalizeAgencySlug,
} from '../dist/core.js';

test('normalizeAgencySlug maps common federal abbreviations and passes raw slugs', () => {
  assert.equal(normalizeAgencySlug('SEC'), 'securities-and-exchange-commission');
  assert.equal(normalizeAgencySlug('fda'), 'food-and-drug-administration');
  assert.equal(normalizeAgencySlug('EPA'), 'environmental-protection-agency');
  assert.equal(normalizeAgencySlug('custom-agency-slug'), 'custom-agency-slug');
  assert.throws(() => normalizeAgencySlug('   '), InputError);
});

test('frSearchDocuments builds query parameters and normalizes results', async () => {
  const seen = [];
  const mockFetch = async (url) => {
    seen.push(url);
    return JSON.stringify({
      description: 'Search results',
      count: 42,
      total_pages: 5,
      results: [
        {
          document_number: '2026-23951',
          title: 'Restructuring the Governance Model',
          type: 'Proposed Rule',
          publication_date: '2026-11-24',
          comments_close_on: '2027-01-20',
          citation: '91 FR 76100',
          significant: true,
          agencies: [{ name: 'Securities and Exchange Commission', slug: 'securities-and-exchange-commission' }],
          cfr_references: [{ title: 17, part: '240' }],
          docket_ids: ['S7-2026-11'],
          regulation_id_numbers: ['3235-AN01'],
          html_url: 'https://www.federalregister.gov/d/2026-23951',
          pdf_url: 'https://www.govinfo.gov/content/pkg/FR-2026-11-24/pdf/2026-23951.pdf',
        },
      ],
    });
  };

  const out = await frSearchDocuments(mockFetch, {
    query: 'governance',
    document_types: ['PRORULE'],
    agencies: ['SEC'],
    cfr_title: 17,
    cfr_part: '240',
    significant_only: true,
    start_date: '2026-01-01',
    limit: 5,
  });

  assert.equal(seen.length, 1);
  assert.match(seen[0], /conditions%5Bterm%5D=governance/);
  assert.match(seen[0], /conditions%5Btype%5D%5B%5D=PRORULE/);
  assert.match(seen[0], /conditions%5Bagencies%5D%5B%5D=securities-and-exchange-commission/);
  assert.match(seen[0], /conditions%5Bcfr%5D%5Btitle%5D=17/);
  assert.match(seen[0], /conditions%5Bcfr%5D%5Bpart%5D=240/);
  assert.match(seen[0], /conditions%5Bsignificant%5D=1/);
  assert.equal(out.total_count, 42);
  assert.equal(out.results[0].cfr_references[0], '17 CFR Part 240');
  assert.match(out.summary, /2026-23951/);
});

test('frGetDocument retrieves metadata and optional stripped plain-text body excerpt', async () => {
  const mockFetch = async (url) => {
    if (url.endsWith('.json')) {
      return JSON.stringify({
        document_number: '2026-24114',
        title: 'Enhancing Efficiencies in Federal Contracting',
        type: 'Presidential Document',
        publication_date: '2026-11-25',
        signing_date: '2026-11-20',
        executive_order_number: '14439',
        citation: '91 FR 76627',
        body_html_url: 'https://www.federalregister.gov/documents/full_text/html/2026/11/25/2026-24114.html',
        agencies: [{ name: 'Executive Office of the President', slug: 'executive-office-of-the-president' }],
      });
    }
    return '<html><body><style>.x{color:red}</style><h1>Section 1.</h1><p>Policy &amp; Purpose.</p></body></html>';
  };

  const out = await frGetDocument(mockFetch, {
    document_number: '2026-24114',
    include_body_excerpt: true,
    max_excerpt_chars: 500,
  });

  assert.equal(out.document.executive_order_number, '14439');
  assert.equal(out.document.body_excerpt, 'Section 1. Policy & Purpose.');
  assert.match(out.summary, /Executive Order 14439/);
});

test('frExecutiveOrders filters presidential documents by president and type', async () => {
  const seen = [];
  const mockFetch = async (url) => {
    seen.push(url);
    return JSON.stringify({
      count: 150,
      results: [
        {
          document_number: '2026-24114',
          title: 'Federal Contracting Order',
          type: 'Presidential Document',
          publication_date: '2026-11-25',
          executive_order_number: '14439',
          signing_date: '2026-11-20',
        },
      ],
    });
  };

  const out = await frExecutiveOrders(mockFetch, {
    president: 'donald-trump',
    limit: 3,
  });

  assert.match(seen[0], /conditions%5Btype%5D%5B%5D=PRESDOCU/);
  assert.match(seen[0], /conditions%5Bpresidential_document_type%5D%5B%5D=executive_order/);
  assert.match(seen[0], /conditions%5Bpresident%5D=donald-trump/);
  assert.match(out.summary, /EO 14439/);
});

test('frAgencyRules applies agency alias, rule stage, and open comment period filter', async () => {
  const seen = [];
  const mockFetch = async (url) => {
    seen.push(url);
    return JSON.stringify({
      count: 8,
      results: [
        {
          document_number: '2026-23351',
          title: 'Dietary Supplement Definition Rulemaking',
          type: 'Proposed Rule',
          publication_date: '2026-11-18',
          comments_close_on: '2027-01-19',
        },
      ],
    });
  };

  const out = await frAgencyRules(mockFetch, {
    agency: 'FDA',
    rule_stage: 'proposed',
    comment_period_open: true,
    limit: 5,
  });

  assert.equal(out.agency_slug, 'food-and-drug-administration');
  assert.match(seen[0], /conditions%5Bagencies%5D%5B%5D=food-and-drug-administration/);
  assert.match(seen[0], /conditions%5Btype%5D%5B%5D=PRORULE/);
  assert.match(seen[0], /conditions%5Bcomment_date%5D%5Bgte%5D=\d{4}-\d{2}-\d{2}/);
  assert.equal(out.results.length, 1);
});

test('frPublicInspection filters current unpublished filings by agency, type, and special filing', async () => {
  const mockFetch = async () =>
    JSON.stringify({
      count: 3,
      results: [
        {
          document_number: '2026-24421',
          title: 'Telemedicine Final Rule',
          type: 'Rule',
          publication_date: '2026-12-02',
          filing_type: 'special',
          agencies: [{ name: 'Drug Enforcement Administration', slug: 'drug-enforcement-administration' }],
        },
        {
          document_number: '2026-24404',
          title: 'Sunshine Act Notice',
          type: 'Notice',
          publication_date: '2026-12-02',
          filing_type: 'regular',
          agencies: [{ name: 'Securities and Exchange Commission', slug: 'securities-and-exchange-commission' }],
        },
      ],
    });

  const out = await frPublicInspection(mockFetch, {
    agency: 'DEA',
    document_type: 'RULE',
    special_filing_only: true,
  });

  assert.equal(out.matched_count, 1);
  assert.equal(out.results[0].document_number, '2026-24421');
});

test('validation rejects malformed dates, invalid document numbers, and unknown types', async () => {
  const noop = async () => '{}';
  await assert.rejects(frSearchDocuments(noop, { start_date: '12/01/2026' }), InputError);
  await assert.rejects(frSearchDocuments(noop, { document_types: ['INVALID'] }), InputError);
  await assert.rejects(frGetDocument(noop, { document_number: '../etc/passwd' }), InputError);
});
