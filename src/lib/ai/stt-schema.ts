import { z } from 'zod';
import { Member } from '@/types/database';
import { IndonesiaCity } from '@/lib/indonesia-regions';

export const AiConfidenceSchema = z.enum(['high', 'medium', 'low']);
export type AiConfidence = z.infer<typeof AiConfidenceSchema>;

export const ExtractedItemSchema = z.object({
  package_type: z.string().trim().min(1).default('Koli'),
  dim_p: z.number().nonnegative().default(0),
  dim_l: z.number().nonnegative().default(0),
  dim_t: z.number().nonnegative().default(0),
  actual_kg: z.number().nonnegative().default(0),
});

export const ExtractedSttSchema = z.object({
  ref_number: z.string().trim().nullable().optional(),
  booking_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  sender_name: z.string().trim().nullable().optional(),
  sender_phone: z.string().trim().nullable().optional(),
  sender_address: z.string().trim().nullable().optional(),
  origin_city: z.string().trim().nullable().optional(),
  receiver_name: z.string().trim().nullable().optional(),
  receiver_phone: z.string().trim().nullable().optional(),
  receiver_address: z.string().trim().nullable().optional(),
  destination_city: z.string().trim().nullable().optional(),
  goods_description: z.string().trim().nullable().optional(),
  handling_instructions: z.string().trim().nullable().optional(),
  package_type: z.string().trim().nullable().optional(),
  total_koli: z.number().int().nonnegative().nullable().optional(),
  total_weight_kg: z.number().nonnegative().nullable().optional(),
  is_borongan: z.boolean().default(false),
  items: z.array(ExtractedItemSchema).default([]),
  payment_type: z.enum(['Cash', 'COD', 'Invoice']).nullable().optional(),
  has_insurance: z.enum(['Ya', 'Tidak']).nullable().optional(),
  service_type: z.enum(['Reguler', 'Express', 'Charter']).nullable().optional(),
  transport_via: z.enum(['Laut', 'Darat', 'Udara']).nullable().optional(),
  field_confidence: z.record(z.string(), AiConfidenceSchema).default({}),
  notes_for_admin: z.array(z.string().trim().min(1)).default([]),
});

export type ExtractedSttData = z.infer<typeof ExtractedSttSchema>;

export interface AiQuotaInfo {
  used: number;
  limit: number;
  remaining: number;
}

export interface AiScanSttResponse {
  data: ExtractedSttData;
  quota: AiQuotaInfo;
  model: string;
}

const VALID_PACKAGE_TYPES = ['Koli', 'Dus', 'Karung', 'Peti', 'Ball', 'Palet'] as const;

/* Normalisasi teks tipe kemasan dari nota/WA (mis. "DUS", "kardus", "colly") ke daftar standar Cargo ERP. */
export function normalizePackageType(raw: string | null | undefined): string {
  if (!raw) return 'Koli';
  const lower = raw.trim().toLowerCase();
  if (lower.includes('dus') || lower.includes('box') || lower.includes('kotak') || lower.includes('karton')) {
    return 'Dus';
  }
  if (lower.includes('karung') || lower.includes('krg') || lower.includes('sak')) {
    return 'Karung';
  }
  if (lower.includes('peti') || lower.includes('kayu') || lower.includes('crate')) {
    return 'Peti';
  }
  if (lower.includes('ball') || lower.includes('bal')) {
    return 'Ball';
  }
  if (lower.includes('palet') || lower.includes('pallet')) {
    return 'Palet';
  }
  const exact = VALID_PACKAGE_TYPES.find((t) => t.toLowerCase() === lower);
  return exact || 'Koli';
}

/* Normalisasi format tanggal Indonesia (DD-MM-YY, DD/MM/YYYY, YYYY-MM-DD) menjadi YYYY-MM-DD. */
export function normalizeIsoDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 2000 && year <= 2100) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return null;
}

/* Membersihkan raw JSON dari model AI agar aman divalidasi oleh ExtractedSttSchema. */
export function sanitizeRawExtractedStt(raw: Record<string, unknown>): ExtractedSttData {
  const toNullableString = (v: unknown): string | null => {
    if (typeof v !== 'string') return null;
    const trimmed = v.trim();
    return trimmed.length > 0 ? trimmed : null;
  };

  const toNullableNumber = (v: unknown): number | null => {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v;
    if (typeof v === 'string') {
      const cleaned = v.replace(/[^\d.,]/g, '').replace(',', '.');
      const parsed = Number(cleaned);
      if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    }
    return null;
  };

  const rawPayment = toNullableString(raw.payment_type)?.toLowerCase() || '';
  let paymentType: 'Cash' | 'COD' | 'Invoice' | null = null;
  if (rawPayment.includes('invoice') || rawPayment.includes('tagih') || rawPayment.includes('tempo') || rawPayment.includes('kredit')) {
    paymentType = 'Invoice';
  } else if (rawPayment.includes('cod') || rawPayment.includes('tujuan') || rawPayment.includes('bayar di')) {
    paymentType = 'COD';
  } else if (rawPayment.includes('cash') || rawPayment.includes('tunai') || rawPayment.includes('lunas')) {
    paymentType = 'Cash';
  }

  const rawInsurance = toNullableString(raw.has_insurance)?.toLowerCase() || '';
  let hasInsurance: 'Ya' | 'Tidak' | null = null;
  if (rawInsurance === 'ya' || rawInsurance === 'yes' || rawInsurance === 'true') {
    hasInsurance = 'Ya';
  } else if (rawInsurance === 'tidak' || rawInsurance === 'no' || rawInsurance === 'false') {
    hasInsurance = 'Tidak';
  }

  const rawService = toNullableString(raw.service_type)?.toLowerCase() || '';
  let serviceType: 'Reguler' | 'Express' | 'Charter' | null = null;
  if (rawService.includes('express') || rawService.includes('kilat')) serviceType = 'Express';
  else if (rawService.includes('charter') || rawService.includes('carter')) serviceType = 'Charter';
  else if (rawService.includes('reguler') || rawService.includes('regular')) serviceType = 'Reguler';

  const rawVia = toNullableString(raw.transport_via)?.toLowerCase() || '';
  let transportVia: 'Laut' | 'Darat' | 'Udara' | null = null;
  if (rawVia.includes('udara') || rawVia.includes('pesawat') || rawVia.includes('air')) transportVia = 'Udara';
  else if (rawVia.includes('darat') || rawVia.includes('truk') || rawVia.includes('truck')) transportVia = 'Darat';
  else if (rawVia.includes('laut') || rawVia.includes('kapal') || rawVia.includes('ferry') || rawVia.includes('kontainer')) transportVia = 'Laut';

  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items = rawItems
    .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
    .map((it) => ({
      package_type: normalizePackageType(toNullableString(it.package_type)),
      dim_p: toNullableNumber(it.dim_p) ?? 0,
      dim_l: toNullableNumber(it.dim_l) ?? 0,
      dim_t: toNullableNumber(it.dim_t) ?? 0,
      actual_kg: toNullableNumber(it.actual_kg) ?? 0,
    }))
    .filter((it) => it.actual_kg > 0 || it.dim_p > 0 || it.dim_l > 0 || it.dim_t > 0);

  const rawConf = raw.field_confidence && typeof raw.field_confidence === 'object'
    ? (raw.field_confidence as Record<string, unknown>)
    : {};
  const fieldConfidence: Record<string, AiConfidence> = {};
  for (const [k, v] of Object.entries(rawConf)) {
    if (v === 'high' || v === 'medium' || v === 'low') {
      fieldConfidence[k] = v;
    }
  }

  const rawNotes = Array.isArray(raw.notes_for_admin) ? raw.notes_for_admin : [];
  const notesForAdmin = rawNotes
    .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    .map((n) => n.trim());

  const totalKoliNum = toNullableNumber(raw.total_koli);
  const totalWeightNum = toNullableNumber(raw.total_weight_kg);

  return ExtractedSttSchema.parse({
    ref_number: toNullableString(raw.ref_number),
    booking_date: normalizeIsoDate(toNullableString(raw.booking_date)),
    sender_name: toNullableString(raw.sender_name),
    sender_phone: toNullableString(raw.sender_phone),
    sender_address: toNullableString(raw.sender_address),
    origin_city: toNullableString(raw.origin_city),
    receiver_name: toNullableString(raw.receiver_name),
    receiver_phone: toNullableString(raw.receiver_phone),
    receiver_address: toNullableString(raw.receiver_address),
    destination_city: toNullableString(raw.destination_city),
    goods_description: toNullableString(raw.goods_description),
    handling_instructions: toNullableString(raw.handling_instructions),
    package_type: raw.package_type ? normalizePackageType(toNullableString(raw.package_type)) : null,
    total_koli: totalKoliNum !== null ? Math.round(totalKoliNum) : null,
    total_weight_kg: totalWeightNum,
    is_borongan: raw.is_borongan === true || String(raw.is_borongan || '').toLowerCase() === 'true',
    items,
    payment_type: paymentType,
    has_insurance: hasInsurance,
    service_type: serviceType,
    transport_via: transportVia,
    field_confidence: fieldConfidence,
    notes_for_admin: notesForAdmin,
  });
}

function normalizeNameForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b(pt|cv|ud|tb|toko|fa)\b\.?/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* Mencocokkan nama pengirim hasil baca AI terhadap daftar Member terdaftar (exact atau substring kuat). */
export function matchMemberByName(
  senderName: string | null | undefined,
  members: Member[]
): Member | null {
  if (!senderName || members.length === 0) return null;
  const target = normalizeNameForMatch(senderName);
  if (target.length < 3) return null;

  // 1. Exact normalized match
  const exact = members.find((m) => normalizeNameForMatch(m.name) === target);
  if (exact) return exact;

  // 2. Strong containment match (minimum 4 chars)
  if (target.length >= 4) {
    const partial = members.find((m) => {
      const mNorm = normalizeNameForMatch(m.name);
      return mNorm.length >= 4 && (mNorm.includes(target) || target.includes(mNorm));
    });
    if (partial) return partial;
  }

  return null;
}

/* Mencocokkan nama kota hasil baca AI terhadap master wilayah Indonesia agar provinsi ikut terisi otomatis. */
export function matchRegionCity(
  cityName: string | null | undefined,
  regions: IndonesiaCity[]
): IndonesiaCity | null {
  if (!cityName || regions.length === 0) return null;
  const clean = cityName
    .toLowerCase()
    .replace(/\b(kota|kabupaten|kab)\b\.?/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length < 3) return null;

  const exact = regions.find((r) => r.city.toLowerCase() === clean);
  if (exact) return exact;

  const partial = regions.find(
    (r) => r.city.toLowerCase().includes(clean) || clean.includes(r.city.toLowerCase())
  );
  return partial || null;
}
