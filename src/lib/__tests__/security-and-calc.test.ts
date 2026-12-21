import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCBM,
  calculateVolumetricKg,
  computeNextSequenceCode,
  formatDateDDMMYYYY,
  getTenantPrefix,
  safeActionErrorMessage,
  terbilangRupiah,
} from '../utils';
import {
  canRoleManageBrand,
  canRoleManageInvoices,
  canRoleManageSystem,
  computeValidatedInvoiceTotal,
  resolveAuthorizedCompany,
  sanitizeNonNegativeAmount,
  sanitizeNonNegativeFloat,
} from '../security-rules';
import {
  buildMemberImportPreview,
  mapHeaderToField,
  normalizeMemberName,
  parseIntegerCell,
} from '../member-import';
import {
  buildReportQueryString,
  detectProofMimeFromBytes,
  isSafeTenantProofPath,
  MAX_PROOF_FILE_BYTES,
  sanitizeExcelCell,
  validateProofUploadMetadata,
} from '../report-filters';
import {
  aggregateAccountBalances,
  calculateManifestMargin,
  classifyAgingBucket,
  computeLedgerRunningBalance,
  computeProfitAndLoss,
  evaluateMemberCreditLimit,
  validateJournalBalance,
} from '../pro-finance-calc';

describe('Cargo Calculations & Tenant Formatting', () => {
  it('calculates volumetric weight (P x L x T / 4000)', () => {
    assert.equal(calculateVolumetricKg(40, 30, 30), 9);
    assert.equal(calculateVolumetricKg(0, 30, 30), 0);
  });

  it('calculates CBM volume (P x L x T / 1,000,000)', () => {
    assert.equal(calculateCBM(100, 100, 100), 1);
    assert.equal(calculateCBM(50, 40, 20), 0.04);
  });

  it('builds tenant prefix from slug or company name and formats STT dates', () => {
    assert.equal(
      getTenantPrefix({ slug: 'gema-trans', name: 'PT. Gema Tunggal' }),
      'GT'
    );
    assert.equal(
      getTenantPrefix({ slug: '', name: 'PT. Cahaya Mandiri Jaya' }),
      'CMJ'
    );
    assert.equal(formatDateDDMMYYYY('2026-11-11'), '11-11-2026');
  });

  it('converts Rupiah amounts into accurate Indonesian Terbilang words', () => {
    assert.equal(terbilangRupiah(0), 'Nol Rupiah');
    assert.equal(terbilangRupiah(1500), 'Seribu Lima Ratus Rupiah');
    assert.equal(
      terbilangRupiah(25_200_000),
      'Dua Puluh Lima Juta Dua Ratus Ribu Rupiah'
    );
    assert.equal(
      terbilangRupiah(111_111_000),
      'Seratus Sebelas Juta Seratus Sebelas Ribu Rupiah'
    );
  });

  it('generates collision-free sequential STT (DST-0001) & Invoice (INV-0001) codes across legacy and deleted rows', () => {
    // 1. Empty DB starts cleanly at 0001
    const emptyStt = computeNextSequenceCode('DST', [], 0);
    assert.equal(emptyStt.format(emptyStt.nextSeq), 'DST-0001');

    // 2. Legacy dated STT format continues cleanly without collision
    const legacyStt = computeNextSequenceCode(
      'DST',
      ['DST-0001-19-12-2026', 'DST-0002-19-12-2026', 'DST-0005-20-12-2026'],
      3
    );
    assert.equal(legacyStt.format(legacyStt.nextSeq), 'DST-0006');

    // 3. Deleted middle row never reuses or collides with highest sequence
    const afterDelete = computeNextSequenceCode('DST', ['DST-0002'], 1);
    assert.equal(afterDelete.format(afterDelete.nextSeq), 'DST-0003');

    // 4. Rollover past 9999 cleanly expands to 5 digits
    const rollover = computeNextSequenceCode('DST', ['DST-9999'], 9999);
    assert.equal(rollover.format(rollover.nextSeq), 'DST-10000');

    // 5. Invoice ignores legacy 8-digit date format (INV-20261219-4821) and starts/continues sequentially
    const invFromLegacy = computeNextSequenceCode(
      'INV',
      ['INV-20261219-4821', 'INV-20261220-9912'],
      0
    );
    assert.equal(invFromLegacy.format(invFromLegacy.nextSeq), 'INV-0001');

    const invNext = computeNextSequenceCode(
      'INV',
      ['INV-20261219-4821', 'INV-0001', 'INV-0002'],
      0
    );
    assert.equal(invNext.format(invNext.nextSeq), 'INV-0003');
  });
});

describe('Error Sanitization Security', () => {
  it('never leaks raw SQL, table names, or env details to clients', () => {
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      const msg = safeActionErrorMessage(
        'test.context',
        {
          code: '42P01',
          message: 'relation "public.profiles" does not exist in SUPABASE_SECRET_KEY',
          details: 'ALTER TABLE shipments ADD COLUMN deleted_at',
        },
        'Terjadi kendala sistem. Silakan hubungi administrator.'
      );

      assert.equal(msg, 'Terjadi kendala sistem. Silakan hubungi administrator.');
      assert.ok(!msg.includes('profiles'));
      assert.ok(!msg.includes('SUPABASE_SECRET_KEY'));
      assert.ok(!msg.includes('ALTER TABLE'));
    } finally {
      console.error = originalConsoleError;
    }
  });

  it('maps known safe database codes to clean Indonesian messages', () => {
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      assert.match(
        safeActionErrorMessage('dup', { code: '23505', message: 'unique' }, 'fallback'),
        /duplikat/i
      );
      assert.match(
        safeActionErrorMessage('fk', { code: '23503', message: 'fk' }, 'fallback'),
        /digunakan/i
      );
      assert.match(
        safeActionErrorMessage('rls', { code: '42501', message: 'rls' }, 'fallback'),
        /ditolak/i
      );
    } finally {
      console.error = originalConsoleError;
    }
  });
});

describe('Server Financial Validation & RBAC Guards', () => {
  it('rejects negative or non-finite monetary and dimension inputs', () => {
    assert.equal(sanitizeNonNegativeAmount(10500.6, 'Ongkir'), 10501);
    assert.equal(sanitizeNonNegativeFloat(12.5, 'Berat'), 12.5);
    assert.throws(() => sanitizeNonNegativeAmount(-1, 'Ongkir'), /tidak valid/i);
    assert.throws(() => sanitizeNonNegativeAmount(Number.NaN, 'Diskon'), /tidak valid/i);
    assert.throws(() => sanitizeNonNegativeFloat(-0.5, 'Berat'), /tidak valid/i);
  });

  it('prevents invoice discounts greater than subtotal and supports optional PPN (e.g. 1.1%)', () => {
    const ok = computeValidatedInvoiceTotal(100000, 25000);
    assert.deepEqual(ok, {
      discount: 25000,
      dpp: 75000,
      taxRate: 0,
      taxAmount: 0,
      total: 75000,
    });

    const withPpn = computeValidatedInvoiceTotal(10_000_000, 500_000, true, 1.1);
    assert.deepEqual(withPpn, {
      discount: 500_000,
      dpp: 9_500_000,
      taxRate: 1.1,
      taxAmount: 104_500,
      total: 9_604_500,
    });

    const withoutPpn = computeValidatedInvoiceTotal(10_000_000, 500_000, false, 1.1);
    assert.deepEqual(withoutPpn, {
      discount: 500_000,
      dpp: 9_500_000,
      taxRate: 0,
      taxAmount: 0,
      total: 9_500_000,
    });

    assert.throws(
      () => computeValidatedInvoiceTotal(100000, 150000),
      /melebihi subtotal/i
    );
    assert.throws(
      () => computeValidatedInvoiceTotal(100000, 0, true, 150),
      /Tarif PPN/i
    );
  });

  it('enforces invoice, brand, & system permissions per role (director vs master_admin vs finance vs marketing)', () => {
    assert.equal(canRoleManageInvoices('master_admin'), true);
    assert.equal(canRoleManageInvoices('director'), true);
    assert.equal(canRoleManageInvoices('finance'), true);
    assert.equal(canRoleManageInvoices('marketing'), false);
    assert.equal(canRoleManageInvoices(null), false);

    assert.equal(canRoleManageBrand('master_admin'), true);
    assert.equal(canRoleManageBrand('director'), true);
    assert.equal(canRoleManageBrand('finance'), false);
    assert.equal(canRoleManageBrand('marketing'), false);

    assert.equal(canRoleManageSystem(true), true);
    assert.equal(canRoleManageSystem(false), false);
  });

  it('blocks tenant cookie spoofing via allowlist resolution', () => {
    const allowed = [{ id: 'tenant-a' }, { id: 'tenant-b' }];
    assert.equal(resolveAuthorizedCompany(allowed, 'tenant-b')?.id, 'tenant-b');
    assert.equal(resolveAuthorizedCompany(allowed, 'tenant-hack')?.id, 'tenant-a');
    assert.equal(resolveAuthorizedCompany([], 'tenant-a'), null);
  });
});

describe('Member Excel Import Deduplication & Parsing', () => {
  it('normalizes member names case-insensitively with collapsed whitespace', () => {
    assert.equal(normalizeMemberName('  PT.  Maju   Jaya '), 'pt. maju jaya');
    assert.equal(normalizeMemberName('pt. maju jaya'), 'pt. maju jaya');
  });

  it('maps Indonesian and English Excel headers accurately', () => {
    assert.equal(mapHeaderToField('Nama Perusahaan *'), 'name');
    assert.equal(mapHeaderToField('No. HP / WhatsApp'), 'phone');
    assert.equal(mapHeaderToField('Alamat'), 'address');
    assert.equal(mapHeaderToField('TOP (Hari)'), 'payment_term_days');
    assert.equal(mapHeaderToField('Plafon Kredit'), 'credit_limit');
    assert.equal(mapHeaderToField('Kolom Tidak Dikenal'), null);
  });

  it('parses integer TOP and formatted Rupiah credit limits safely', () => {
    assert.deepEqual(parseIntegerCell('14 hari', 14), { value: 14, valid: true });
    assert.deepEqual(parseIntegerCell('Rp 15.000.000', 0), { value: 15000000, valid: true });
    assert.deepEqual(parseIntegerCell('bukan-angka', 0), { value: 0, valid: false });
  });

  it('detects DB duplicates, intra-file duplicates, and invalid rows by normalized name', () => {
    const existing = [
      { id: 'm-1', name: 'PT. Sinar Harapan' },
    ];
    const preview = buildMemberImportPreview(
      [
        {
          rowNumber: 2,
          name: '  pt. sinar   harapan ',
          phone: '08123456789',
          address: 'Surabaya',
          payment_term_days: 30,
          credit_limit: '25.000.000',
        },
        {
          rowNumber: 3,
          name: 'CV. Bintang Timur',
          phone: '08111222333',
          address: 'Makassar',
          payment_term_days: 14,
          credit_limit: 0,
        },
        {
          rowNumber: 4,
          name: 'cv. bintang timur',
          phone: '089999999',
          address: 'Kendari',
          payment_term_days: 7,
          credit_limit: 0,
        },
        {
          rowNumber: 5,
          name: '',
          phone: '08123',
          address: 'Jakarta',
          payment_term_days: 14,
          credit_limit: 0,
        },
      ],
      existing
    );

    assert.equal(preview.summary.total, 4);
    assert.equal(preview.summary.duplicateDb, 1);
    assert.equal(preview.summary.validNew, 1);
    assert.equal(preview.summary.duplicateFile, 1);
    assert.equal(preview.summary.invalid, 1);
    assert.equal(preview.rows[0].status, 'duplicate_db');
    assert.equal(preview.rows[0].existingMemberId, 'm-1');
    assert.equal(preview.rows[1].status, 'new');
    assert.equal(preview.rows[2].status, 'duplicate_file');
    assert.equal(preview.rows[3].status, 'invalid');
  });
});

describe('Excel Export Sanitization & Payment Proof Upload Security', () => {
  it('neutralizes spreadsheet formula injection while keeping numeric cells numeric', () => {
    assert.equal(sanitizeExcelCell('=CMD|"/C calc"!A0'), '\'=CMD|"/C calc"!A0');
    assert.equal(sanitizeExcelCell('+1+1'), '\'+1+1');
    assert.equal(sanitizeExcelCell('-100'), '\'-100');
    assert.equal(sanitizeExcelCell('@SUM(A1:A2)'), '\'@SUM(A1:A2)');
    assert.equal(sanitizeExcelCell(250000), 250000);
    assert.equal(sanitizeExcelCell('PT. Maju Jaya'), 'PT. Maju Jaya');
  });

  it('builds deterministic export query strings omitting default "all" values', () => {
    assert.equal(
      buildReportQueryString({
        search: 'INV-001',
        status: 'all',
        dateFrom: '2026-11-01',
        dateTo: '',
      }),
      '?search=INV-001&dateFrom=2026-11-01'
    );
    assert.equal(buildReportQueryString({ status: 'all' }), '');
  });

  it('validates real magic bytes for image/PDF proofs and blocks spoofing or >5MB files', () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    const htmlSpoofBytes = new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e]); // <html>

    assert.equal(detectProofMimeFromBytes(pngBytes), 'image/png');
    assert.equal(detectProofMimeFromBytes(jpegBytes), 'image/jpeg');
    assert.equal(detectProofMimeFromBytes(htmlSpoofBytes), null);

    const okRes = validateProofUploadMetadata(1024, 'image/png', pngBytes);
    assert.equal(okRes.ok, true);

    const spoofRes = validateProofUploadMetadata(1024, 'image/png', htmlSpoofBytes);
    assert.equal(spoofRes.ok, false);

    const sizeRes = validateProofUploadMetadata(MAX_PROOF_FILE_BYTES + 1, 'image/png', pngBytes);
    assert.equal(sizeRes.ok, false);
  });

  it('enforces tenant and invoice isolation on payment proof storage paths', () => {
    assert.equal(
      isSafeTenantProofPath('comp-1/inv-1/proof-123.png', 'comp-1', 'inv-1'),
      true
    );
    assert.equal(
      isSafeTenantProofPath('comp-2/inv-1/proof-123.png', 'comp-1', 'inv-1'),
      false
    );
    assert.equal(
      isSafeTenantProofPath('comp-1/inv-1/../../secret.png', 'comp-1', 'inv-1'),
      false
    );
  });
});

describe('Pro Modules: Credit Limit, Manifest HPP Margin, Aging & Double-Entry GL', () => {
  it('evaluates member credit limit accurately', () => {
    const safe = evaluateMemberCreditLimit(20_000_000, 10_000_000, 5_000_000);
    assert.equal(safe.exceeded, false);
    assert.equal(safe.projectedBalance, 15_000_000);

    const over = evaluateMemberCreditLimit(20_000_000, 16_000_000, 5_000_000);
    assert.equal(over.exceeded, true);
    assert.equal(over.projectedBalance, 21_000_000);
  });

  it('calculates manifest gross profit and margin percentage', () => {
    const res = calculateManifestMargin(10_000_000, 6_500_000);
    assert.equal(res.grossProfit, 3_500_000);
    assert.equal(res.marginPercent, 35);
  });

  it('classifies invoice aging buckets correctly', () => {
    const ref = new Date('2026-12-09');
    assert.equal(classifyAgingBucket('2026-12-15', ref).bucket, 'current');
    assert.equal(classifyAgingBucket('2026-11-25', ref).bucket, '1_30');
    assert.equal(classifyAgingBucket('2026-10-20', ref).bucket, '31_60');
    assert.equal(classifyAgingBucket('2026-09-25', ref).bucket, '61_90');
    assert.equal(classifyAgingBucket('2026-08-01', ref).bucket, 'over_90');
  });

  it('enforces balanced double-entry journal lines and computes P&L separating COGS vs OpEx', () => {
    const balanced = validateJournalBalance([
      { debit: 2_500_000, credit: 0 },
      { debit: 0, credit: 2_500_000 },
    ]);
    assert.equal(balanced.balanced, true);

    const unbalanced = validateJournalBalance([
      { debit: 2_500_000, credit: 0 },
      { debit: 0, credit: 2_000_000 },
    ]);
    assert.equal(unbalanced.balanced, false);

    const pnl = computeProfitAndLoss(50_000_000, 30_000_000, 8_000_000);
    assert.equal(pnl.grossProfit, 20_000_000);
    assert.equal(pnl.netProfit, 12_000_000);
    assert.equal(pnl.grossMarginPct, 40);
    assert.equal(pnl.netMarginPct, 24);
  });

  it('computes General Ledger running balance & guarantees balanced Balance Sheet from journal lines', () => {
    const ledger = computeLedgerRunningBalance(
      [
        {
          id: '1',
          entryDate: '2026-12-01',
          entryNumber: 'JRN-1',
          sourceType: 'STT',
          description: 'STT Cash',
          debit: 5_000_000,
          credit: 0,
        },
        {
          id: '2',
          entryDate: '2026-12-02',
          entryNumber: 'JRN-2',
          sourceType: 'CashOut',
          description: 'Sewa Gudang',
          debit: 0,
          credit: 1_500_000,
        },
      ],
      'Debit'
    );
    assert.equal(ledger.rows[0].runningBalance, 5_000_000);
    assert.equal(ledger.rows[1].runningBalance, 3_500_000);
    assert.equal(ledger.closingBalance, 3_500_000);

    const balances = aggregateAccountBalances(
      [
        { account_code: '1101', debit: 5_000_000, credit: 0 },
        { account_code: '4101', debit: 0, credit: 5_000_000 },
        { account_code: '6102', debit: 1_500_000, credit: 0 },
        { account_code: '1101', debit: 0, credit: 1_500_000 },
      ],
      { '1101': 'Debit', '4101': 'Credit', '6102': 'Debit' }
    );
    const totalAssets = balances['1101']; // 3.5M
    const netProfit = balances['4101'] - balances['6102']; // 5M - 1.5M = 3.5M
    assert.equal(totalAssets, netProfit);
  });
});
