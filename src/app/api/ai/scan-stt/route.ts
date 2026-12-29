import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { requireTenantAccess } from '@/lib/auth';
import {
  DEFAULT_STT_AI_MODEL,
  extractSttWithGemini,
  isGeminiConfigured,
} from '@/lib/ai/stt-extractor';
import { AiQuotaInfo } from '@/lib/ai/stt-schema';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_TEXT_LENGTH = 4000;

function getDailyLimit(): number {
  const parsed = Number(process.env.AI_DAILY_LIMIT_PER_COMPANY);
  if (Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed);
  return 15; // Default konservatif ramah Gemini Free Tier
}

function getStartOfTodayIso(): string {
  // Gunakan awal hari WIB (UTC+7) agar reset kuota konsisten jam 00:00 WIB
  const now = new Date();
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wibNow = new Date(now.getTime() + wibOffsetMs);
  wibNow.setUTCHours(0, 0, 0, 0);
  return new Date(wibNow.getTime() - wibOffsetMs).toISOString();
}

function detectImageMimeFromMagicBytes(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

async function getTenantDailyQuota(companyId: string): Promise<AiQuotaInfo> {
  const limit = getDailyLimit();
  const supabase = await createClient();
  const startOfDay = getStartOfTodayIso();

  const { count, error } = await supabase
    .from('ai_usage_logs')
    .select('id', { count: 'exact', head: true })
    .eq('company_id', companyId)
    .eq('feature', 'scan_stt')
    .eq('status', 'success')
    .gte('created_at', startOfDay);

  // Jika tabel migrasi belum dijalankan, fallback 0 agar tidak crash
  const used = error ? 0 : count ?? 0;
  return {
    used,
    limit,
    remaining: Math.max(0, limit - used),
  };
}

async function recordUsageLog(params: {
  companyId: string;
  userId: string;
  inputMode: 'image' | 'text';
  model: string;
  promptTokens: number;
  outputTokens: number;
  status: 'success' | 'error';
  errorMessage?: string;
}) {
  try {
    const supabase = await createClient();
    await supabase.from('ai_usage_logs').insert({
      company_id: params.companyId,
      user_id: params.userId,
      feature: 'scan_stt',
      input_mode: params.inputMode,
      model: params.model,
      prompt_tokens: params.promptTokens,
      output_tokens: params.outputTokens,
      status: params.status,
      error_message: params.errorMessage?.slice(0, 300) || null,
    });
  } catch {
    // Jangan gagalkan respons utama jika pencatatan log gagal
  }
}

/* API Route [GET]: Mengembalikan sisa kuota AI Magic STT harian & status kesiapan konfigurasi. */
export async function GET() {
  try {
    const auth = await requireTenantAccess();
    const quota = await getTenantDailyQuota(auth.activeCompanyId);
    return NextResponse.json({
      configured: isGeminiConfigured(),
      allowed: true,
      model: DEFAULT_STT_AI_MODEL,
      quota,
    });
  } catch {
    return NextResponse.json(
      { error: 'Sesi login tidak valid.' },
      { status: 401 }
    );
  }
}

/* API Route [POST]: Memindai foto surat jalan / teks WA menggunakan Gemini Vision & mengembalikan JSON terstruktur untuk auto-fill STT. */
export async function POST(request: NextRequest) {
  let companyId = '';
  let userId = '';
  let inputMode: 'image' | 'text' = 'image';

  try {
    const auth = await requireTenantAccess();
    companyId = auth.activeCompanyId;
    userId = auth.userId;

    if (!isGeminiConfigured()) {
      return NextResponse.json(
        {
          error:
            'GEMINI_API_KEY belum diatur di environment server (.env.local).',
        },
        { status: 503 }
      );
    }

    const quota = await getTenantDailyQuota(companyId);
    if (quota.remaining <= 0) {
      return NextResponse.json(
        {
          error: `Kuota harian AI Magic STT (${quota.limit} scan/hari) telah tercapai. Reset otomatis pukul 00:00 WIB.`,
          quota,
        },
        { status: 429 }
      );
    }

    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      inputMode = 'text';
      const body = (await request.json()) as { text?: unknown };
      const text = typeof body.text === 'string' ? body.text.trim() : '';

      if (text.length < 5) {
        return NextResponse.json(
          { error: 'Tempel teks pesan WhatsApp minimal 5 karakter.' },
          { status: 400 }
        );
      }
      if (text.length > MAX_TEXT_LENGTH) {
        return NextResponse.json(
          { error: `Teks terlalu panjang (maksimal ${MAX_TEXT_LENGTH} karakter).` },
          { status: 400 }
        );
      }

      const result = await extractSttWithGemini({ mode: 'text', text });

      await recordUsageLog({
        companyId,
        userId,
        inputMode: 'text',
        model: result.model,
        promptTokens: result.promptTokens,
        outputTokens: result.outputTokens,
        status: 'success',
      });

      const updatedQuota: AiQuotaInfo = {
        used: quota.used + 1,
        limit: quota.limit,
        remaining: Math.max(0, quota.limit - (quota.used + 1)),
      };

      return NextResponse.json({
        data: result.data,
        model: result.model,
        quota: updatedQuota,
      });
    }

    // Default: multipart/form-data (image upload)
    inputMode = 'image';
    const formData = await request.formData();
    const fileEntry = formData.get('file');

    if (
      !fileEntry ||
      typeof fileEntry === 'string' ||
      typeof fileEntry.arrayBuffer !== 'function'
    ) {
      return NextResponse.json(
        { error: 'Pilih atau tempel foto surat jalan terlebih dahulu.' },
        { status: 400 }
      );
    }

    if (fileEntry.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: 'Ukuran foto maksimal 5 MB.' },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await fileEntry.arrayBuffer());
    const detectedMime = detectImageMimeFromMagicBytes(bytes);
    if (!detectedMime) {
      return NextResponse.json(
        { error: 'Format file harus berupa gambar JPG, PNG, atau WebP yang valid.' },
        { status: 400 }
      );
    }

    const result = await extractSttWithGemini({
      mode: 'image',
      mimeType: detectedMime,
      bytes,
    });

    await recordUsageLog({
      companyId,
      userId,
      inputMode: 'image',
      model: result.model,
      promptTokens: result.promptTokens,
      outputTokens: result.outputTokens,
      status: 'success',
    });

    const updatedQuota: AiQuotaInfo = {
      used: quota.used + 1,
      limit: quota.limit,
      remaining: Math.max(0, quota.limit - (quota.used + 1)),
    };

    return NextResponse.json({
      data: result.data,
      model: result.model,
      quota: updatedQuota,
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Gagal memproses AI.';
    const isRateLimit = /429|quota|rate.?limit|resource.?exhausted/i.test(rawMsg);
    const safeMsg = isRateLimit
      ? 'Batas sementara Gemini Free Tier sedang penuh. Tunggu beberapa detik lalu coba lagi.'
      : rawMsg.includes('GEMINI_API_KEY')
        ? rawMsg
        : 'Gagal membaca dokumen dengan AI. Pastikan foto cukup terang dan coba lagi.';

    if (companyId && userId) {
      await recordUsageLog({
        companyId,
        userId,
        inputMode,
        model: DEFAULT_STT_AI_MODEL,
        promptTokens: 0,
        outputTokens: 0,
        status: 'error',
        errorMessage: rawMsg,
      });
    }

    return NextResponse.json(
      { error: safeMsg },
      { status: isRateLimit ? 429 : 500 }
    );
  }
}
