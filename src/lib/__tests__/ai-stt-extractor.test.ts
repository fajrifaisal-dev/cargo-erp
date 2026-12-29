import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  matchMemberByName,
  matchRegionCity,
  normalizeIsoDate,
  normalizePackageType,
  sanitizeRawExtractedStt,
} from '@/lib/ai/stt-schema';
import { Member } from '@/types/database';
import { IndonesiaCity } from '@/lib/indonesia-regions';

describe('AI Magic STT Schema & Normalization', () => {
  it('normalizes Indonesian dates (DD-MM-YY, DD/MM/YYYY, YYYY-MM-DD) into YYYY-MM-DD', () => {
    assert.equal(normalizeIsoDate('03-09-26'), '2026-09-03');
    assert.equal(normalizeIsoDate('14/12/2026'), '2026-12-14');
    assert.equal(normalizeIsoDate('2026-08-17'), '2026-08-17');
    assert.equal(normalizeIsoDate('invalid'), null);
  });

  it('normalizes package types from handwritten notes & WA chats', () => {
    assert.equal(normalizePackageType('DUS'), 'Dus');
    assert.equal(normalizePackageType('kardus'), 'Dus');
    assert.equal(normalizePackageType('Karung'), 'Karung');
    assert.equal(normalizePackageType('peti kayu'), 'Peti');
    assert.equal(normalizePackageType('palet'), 'Palet');
    assert.equal(normalizePackageType(null), 'Koli');
  });

  it('sanitizes handwritten STT extraction output (e.g., No 019773, 14 Dus, 139 Kg, Tagihan)', () => {
    const result = sanitizeRawExtractedStt({
      ref_number: ' 019773 ',
      booking_date: '03-09-26',
      sender_name: 'Mitra Pori',
      origin_city: 'Makassar',
      receiver_name: 'Sanix AC',
      destination_city: 'Surabaya',
      goods_description: 'S/Barang',
      package_type: 'DUS',
      total_koli: '14',
      total_weight_kg: '139 kg',
      payment_type: 'Tagihan',
      field_confidence: {
        ref_number: 'high',
        receiver_name: 'medium',
        total_koli: 'medium',
        invalid_key: 'unknown',
      },
      notes_for_admin: ['Tulisan tangan nama penerima agak samar (Sanix/Sawix)'],
    });

    assert.equal(result.ref_number, '019773');
    assert.equal(result.booking_date, '2026-09-03');
    assert.equal(result.package_type, 'Dus');
    assert.equal(result.total_koli, 14);
    assert.equal(result.total_weight_kg, 139);
    assert.equal(result.is_borongan, false);
    assert.equal(result.payment_type, 'Invoice');
    assert.equal(result.field_confidence.receiver_name, 'medium');
    assert.equal(result.field_confidence.invalid_key, undefined);
    assert.equal(result.notes_for_admin.length, 1);

    const boronganResult = sanitizeRawExtractedStt({
      goods_description: 'Pindahan 1 truk',
      total_koli: 20,
      is_borongan: true,
    });
    assert.equal(boronganResult.is_borongan, true);
  });
});

describe('AI Magic STT Smart Matching (Members & Regions)', () => {
  const sampleMembers: Member[] = [
    {
      id: 'm-1',
      company_id: 'c-1',
      name: 'PT. Mitra Pori Sejahtera',
      phone: '081111111',
      address: 'Makassar',
      payment_term_days: 14,
      credit_limit: 50000000,
      created_at: '2026-01-01',
    },
    {
      id: 'm-2',
      company_id: 'c-1',
      name: 'CV. Sinar Abadi',
      phone: '082222222',
      address: 'Surabaya',
      payment_term_days: 30,
      credit_limit: 20000000,
      created_at: '2026-01-01',
    },
  ];

  const sampleRegions: IndonesiaCity[] = [
    { city: 'Surabaya', province: 'Jawa Timur' },
    { city: 'Makassar', province: 'Sulawesi Selatan' },
    { city: 'Balikpapan', province: 'Kalimantan Timur' },
  ];

  it('matches registered members case-insensitively ignoring PT/CV prefixes', () => {
    const matched = matchMemberByName('Mitra Pori', sampleMembers);
    assert.equal(matched?.id, 'm-1');

    const exact = matchMemberByName('Sinar Abadi', sampleMembers);
    assert.equal(exact?.id, 'm-2');

    assert.equal(matchMemberByName('Tidak Ada', sampleMembers), null);
  });

  it('matches Indonesian cities and resolves province automatically', () => {
    const sby = matchRegionCity('Kota Surabaya', sampleRegions);
    assert.equal(sby?.city, 'Surabaya');
    assert.equal(sby?.province, 'Jawa Timur');

    const mks = matchRegionCity('makassar', sampleRegions);
    assert.equal(mks?.province, 'Sulawesi Selatan');
  });
});
