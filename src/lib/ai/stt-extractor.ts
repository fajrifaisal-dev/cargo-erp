import { GoogleGenAI } from '@google/genai';
import {
  ExtractedSttData,
  sanitizeRawExtractedStt,
} from '@/lib/ai/stt-schema';

export const DEFAULT_STT_AI_MODEL =
  process.env.GEMINI_STT_MODEL?.trim() || 'gemini-3.5-flash-lite';

const SYSTEM_EXTRACTION_PROMPT = `Anda adalah asisten OCR & ekstraksi data logistik/ekspedisi kargo Indonesia yang sangat teliti.
Tugas Anda: membaca foto Surat Tanda Terima (STT) / Surat Jalan / Nota / Label Kardus (baik ketikan, tulisan tangan, maupun foto miring) ATAU teks pesan WhatsApp dari customer, lalu mengembalikan SATU objek JSON valid sesuai struktur di bawah.

Aturan penting:
1. Jangan mengarang data yang tidak tertulis. Jika suatu kolom kosong atau tidak ada di dokumen, isi dengan null.
2. Perhatikan istilah ekspedisi Indonesia:
   - "Kepada" / "Penerima" / "Consignee" -> receiver_name, receiver_address, receiver_phone, destination_city.
   - "Pengirim" / "Shipper" / "Dari" -> sender_name, sender_address, sender_phone, origin_city.
   - "No. STT" / "No. SJ" / "Surat Jalan" / "No." -> ref_number.
   - "Isi Barang" / "Keterangan" / "S/Part" / "S/Barang" -> goods_description.
   - "Cara Bungkus" / "Kemasan" (DUS, Karung, Peti, Ball, Palet, Koli) -> package_type.
   - "Jumlah Koli" / "Colly" / "Koli" -> total_koli (integer). PERHATIKAN dengan saksama angka tulisan tangan di kolom Jumlah Koli/Colly meskipun sedikit ketimpa garis tabel atau ditulis tebal (mis. 14, 5, 10).
   - "Total (Kg)" / "Berat" -> total_weight_kg (number).
   - "is_borongan": isi true HANYA jika dokumen/WA secara eksplisit menulis kata "Borongan", "Carter", atau "Flat" (harga 1 paket tanpa per-Kg). Jika tertulis berat total (Kg) seperti 139 Kg, isi false!
   - Kotak centang Jenis Pembayaran: "Tunai"/"Lunas" -> "Cash", "Tagihan"/"Tempo"/"Invoice" -> "Invoice", "Bayar Tujuan"/"COD" -> "COD".
   - Kotak centang Asuransi: "Ya" -> "Ya", "Tidak" -> "Tidak".
   - Tanggal seperti "03-09-26" atau "03/09/2026" -> konversi ke "YYYY-MM-DD" (mis. "2026-09-03").
3. Jika dokumen hanya mencantumkan total koli dan total berat tanpa rincian dimensi/berat tiap koli, cukup isi total_koli dan total_weight_kg (biarkan items: []). Jika ada rincian per koli (P x L x T atau berat per koli), masukkan ke array items.
4. Untuk setiap field yang berhasil Anda baca, berikan penilaian keyakinan di field_confidence:
   - "high": sangat jelas terbaca.
   - "medium": tulisan tangan agak samar/kurang jelas, disarankan admin cek ulang.
   - "low": sangat samar/tebakan terbaik.
5. Jika ada tulisan samar, angka kurang jelas, atau catatan khusus (mis. "Nama penerima bisa Sanix AC atau Sawix AC"), tulis ringkas dalam bahasa Indonesia di notes_for_admin.

Kembalikan HANYA JSON murni dengan struktur tepat ini:
{
  "ref_number": string | null,
  "booking_date": "YYYY-MM-DD" | null,
  "sender_name": string | null,
  "sender_phone": string | null,
  "sender_address": string | null,
  "origin_city": string | null,
  "receiver_name": string | null,
  "receiver_phone": string | null,
  "receiver_address": string | null,
  "destination_city": string | null,
  "goods_description": string | null,
  "handling_instructions": string | null,
  "package_type": "Koli" | "Dus" | "Karung" | "Peti" | "Ball" | "Palet" | null,
  "total_koli": number | null,
  "total_weight_kg": number | null,
  "is_borongan": boolean,
  "items": [{ "package_type": string, "dim_p": number, "dim_l": number, "dim_t": number, "actual_kg": number }],
  "payment_type": "Cash" | "COD" | "Invoice" | null,
  "has_insurance": "Ya" | "Tidak" | null,
  "service_type": "Reguler" | "Express" | "Charter" | null,
  "transport_via": "Laut" | "Darat" | "Udara" | null,
  "field_confidence": { [fieldName: string]: "high" | "medium" | "low" },
  "notes_for_admin": string[]
}`;

export interface ExtractSttResult {
  data: ExtractedSttData;
  model: string;
  promptTokens: number;
  outputTokens: number;
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

/* Mengekstrak field STT dari gambar (foto nota/surat jalan) atau teks chat WA menggunakan Gemini Vision/LLM. */
export async function extractSttWithGemini(input:
  | { mode: 'image'; mimeType: string; bytes: Uint8Array }
  | { mode: 'text'; text: string }
): Promise<ExtractSttResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi di server.');
  }

  const ai = new GoogleGenAI({ apiKey });
  const model = DEFAULT_STT_AI_MODEL;

  const parts =
    input.mode === 'image'
      ? [
          { text: SYSTEM_EXTRACTION_PROMPT },
          {
            inlineData: {
              mimeType: input.mimeType,
              data: Buffer.from(input.bytes).toString('base64'),
            },
          },
        ]
      : [
          {
            text: `${SYSTEM_EXTRACTION_PROMPT}\n\nBerikut teks pesan WhatsApp / catatan order dari customer:\n"""\n${input.text}\n"""`,
          },
        ];

  const response = await ai.models.generateContent({
    model,
    contents: [{ role: 'user', parts }],
    config: {
      temperature: 0.1,
      responseMimeType: 'application/json',
    },
  });

  const rawText = (response.text || '').trim();
  if (!rawText) {
    throw new Error('AI tidak mengembalikan respons yang terbaca. Coba ulangi dengan foto yang lebih jelas.');
  }

  const cleanedJson = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: Record<string, unknown>;
  try {
    const obj = JSON.parse(cleanedJson);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      throw new Error('Format JSON tidak valid.');
    }
    parsed = obj as Record<string, unknown>;
  } catch {
    throw new Error('Gagal memproses hasil pembacaan AI. Silakan coba ulangi.');
  }

  const data = sanitizeRawExtractedStt(parsed);

  return {
    data,
    model,
    promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
  };
}
