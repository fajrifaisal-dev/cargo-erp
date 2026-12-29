import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/* Menggabungkan class Tailwind secara aman dengan resolusi konflik (clsx + tailwind-merge). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/* Memformat angka menjadi string mata uang Rupiah Indonesia tanpa desimal (contoh: Rp 1.500.000). */
export function formatRupiah(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || isNaN(amount)) return "Rp 0";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

/* Memformat tanggal ISO menjadi format panjang Bahasa Indonesia (contoh: 9 Desember 2026). */
export function formatDateIndo(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/* Menghitung berat volumetrik standar kargo laut/darat: (Panjang x Lebar x Tinggi cm) / 4000 = Kg. */
export function calculateVolumetricKg(p: number, l: number, t: number): number {
  if (!p || !l || !t) return 0;
  return Number(((p * l * t) / 4000).toFixed(2));
}

/* Menghitung kubikasi paket dalam satuan meter kubik (CBM): (P x L x T cm) / 1.000.000. */
export function calculateCBM(p: number, l: number, t: number): number {
  if (!p || !l || !t) return 0;
  return Number(((p * l * t) / 1000000).toFixed(4));
}

/* Menentukan warna teks kontras (#111827 gelap atau #FFFFFF terang) secara otomatis berdasarkan kecerahan warna brand perusahaan. */
export function getContrastTextColor(hexColor: string | null | undefined): string {
  if (!hexColor || !/^#([0-9A-Fa-f]{6})$/.test(hexColor)) return "#FFFFFF";
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#111827" : "#FFFFFF";
}

/* Menyeragamkan objek error Supabase menjadi string log teknis (hanya untuk console server, jangan dikirim mentah ke browser). */
export function formatSupabaseError(err: unknown): string {
  if (!err) return "Unknown error";
  if (typeof err === "string") return err;
  if (typeof err === "object") {
    const e = err as {
      message?: string;
      code?: string;
      details?: string;
      hint?: string;
    };
    const parts = [e.message, e.code ? `code=${e.code}` : "", e.details, e.hint].filter(Boolean);
    if (parts.length > 0) return parts.join(" | ");
  }
  return "Database request failed";
}

/* Sanitasi error Server Action: mencatat detail teknis di server lalu mengembalikan pesan Bahasa Indonesia aman ke browser tanpa membocorkan SQL/env. */
export function safeActionErrorMessage(
  context: string,
  err: unknown,
  fallbackMessage: string
): string {
  console.error(`[${context}]`, formatSupabaseError(err));

  if (err && typeof err === "object") {
    const e = err as { code?: string; message?: string };
    const code = e.code || "";
    const msg = (e.message || "").toLowerCase();

    if (code === "23505" || msg.includes("already been registered") || msg.includes("already exists")) {
      return "Data duplikat: nilai unik (nomor/email/username/kode) sudah terdaftar.";
    }
    if (code === "23503") {
      return "Data sedang digunakan oleh transaksi lain dan tidak dapat dihapus.";
    }
    if (code === "42501" || msg.includes("row-level security")) {
      return "Akses ditolak: Anda tidak memiliki izin untuk operasi ini.";
    }
  }

  return fallbackMessage;
}

export const DEFAULT_COMPANY_ID = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";

/* Membuat kode prefix 2-3 huruf kapital dari slug atau nama perusahaan (contoh: PT Logistik Indonesia -> PLI) untuk penomoran resi STT otomatis. */
export function getTenantPrefix(
  company?: { slug?: string | null; name?: string | null } | null
): string {
  const slugParts = (company?.slug || "")
    .trim()
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean);

  if (slugParts.length >= 2) {
    return slugParts
      .slice(0, 3)
      .map((p) => p[0].toUpperCase())
      .join("");
  }
  if (slugParts.length === 1 && slugParts[0].length >= 2) {
    return slugParts[0].slice(0, 3).toUpperCase();
  }

  const nameWords = (company?.name || "")
    .replace(/\b(PT|CV|UD|PD|TBK)\.?\b/gi, "")
    .trim()
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean);

  if (nameWords.length >= 2) {
    return nameWords
      .slice(0, 3)
      .map((w) => w[0].toUpperCase())
      .join("");
  }
  if (nameWords.length === 1 && nameWords[0].length >= 2) {
    return nameWords[0].slice(0, 3).toUpperCase();
  }
  return "GT";
}

/* Memformat tanggal YYYY-MM-DD menjadi DD-MM-YYYY untuk sufiks nomor resi STT. */
export function formatDateDDMMYYYY(dateStr?: string | null): string {
  const base =
    dateStr && /^\d{4}-\d{2}-\d{2}/.test(dateStr)
      ? dateStr.slice(0, 10)
      : new Date().toISOString().slice(0, 10);
  const [yyyy, mm, dd] = base.split("-");
  return `${dd}-${mm}-${yyyy}`;
}

/* Menghitung nomor urut berikutnya (mis. DST-0001, INV-0001) berbasis max sequence yang ada, aman terhadap format lama & penghapusan data di tengah. */
export function computeNextSequenceCode(
  prefix: string,
  existingCodes: ReadonlyArray<string | null | undefined>,
  fallbackCount = 0,
  minDigits = 4
): { nextSeq: number; format: (seq: number) => string } {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const seqPattern = new RegExp(`^${escaped}-(\\d+)(?:-|$)`, "i");

  let maxSeq = 0;
  for (const rawCode of existingCodes) {
    const match = (rawCode || "").trim().match(seqPattern);
    if (!match) continue;
    const digits = match[1];
    // Abaikan format tanggal 8-digit lama seperti INV-20261219-4821 agar tidak melompat ke 20261220
    if (digits.length === 8 && /^20\d{6}$/.test(digits)) continue;
    const parsed = parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }

  const nextSeq = Math.max(maxSeq, Math.max(0, fallbackCount)) + 1;
  return {
    nextSeq,
    format: (seq: number) =>
      `${prefix.toUpperCase()}-${String(seq).padStart(minDigits, "0")}`,
  };
}

const TERBILANG_WORDS = [
  "",
  "Satu",
  "Dua",
  "Tiga",
  "Empat",
  "Lima",
  "Enam",
  "Tujuh",
  "Delapan",
  "Sembilan",
  "Sepuluh",
  "Sebelas",
];

function terbilangCore(n: number): string {
  if (n < 12) return TERBILANG_WORDS[n];
  if (n < 20) return `${terbilangCore(n - 10)} Belas`;
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const rem = n % 10;
    return `${TERBILANG_WORDS[tens]} Puluh${rem ? ` ${terbilangCore(rem)}` : ""}`;
  }
  if (n < 200) {
    const rem = n - 100;
    return `Seratus${rem ? ` ${terbilangCore(rem)}` : ""}`;
  }
  if (n < 1000) {
    const hundreds = Math.floor(n / 100);
    const rem = n % 100;
    return `${TERBILANG_WORDS[hundreds]} Ratus${rem ? ` ${terbilangCore(rem)}` : ""}`;
  }
  if (n < 2000) {
    const rem = n - 1000;
    return `Seribu${rem ? ` ${terbilangCore(rem)}` : ""}`;
  }
  if (n < 1_000_000) {
    const thousands = Math.floor(n / 1000);
    const rem = n % 1000;
    return `${terbilangCore(thousands)} Ribu${rem ? ` ${terbilangCore(rem)}` : ""}`;
  }
  if (n < 1_000_000_000) {
    const millions = Math.floor(n / 1_000_000);
    const rem = n % 1_000_000;
    return `${terbilangCore(millions)} Juta${rem ? ` ${terbilangCore(rem)}` : ""}`;
  }
  if (n < 1_000_000_000_000) {
    const billions = Math.floor(n / 1_000_000_000);
    const rem = n % 1_000_000_000;
    return `${terbilangCore(billions)} Miliar${rem ? ` ${terbilangCore(rem)}` : ""}`;
  }
  const trillions = Math.floor(n / 1_000_000_000_000);
  const rem = n % 1_000_000_000_000;
  return `${terbilangCore(trillions)} Triliun${rem ? ` ${terbilangCore(rem)}` : ""}`;
}

/* Mengonversi nominal angka Rupiah menjadi kalimat Terbilang bahasa Indonesia (contoh: 25200000 -> "Dua Puluh Lima Juta Dua Ratus Ribu Rupiah"). */
export function terbilangRupiah(amount: number | string | null | undefined): string {
  const num = Math.round(Number(amount || 0));
  if (!Number.isFinite(num) || num <= 0) return "Nol Rupiah";
  return `${terbilangCore(num).replace(/\s+/g, " ").trim()} Rupiah`;
}
