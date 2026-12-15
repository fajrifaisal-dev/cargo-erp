import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient, hasAdminKey } from '@/lib/supabase/admin';
import { requireBrandManager } from '@/lib/auth';
import { safeActionErrorMessage } from '@/lib/utils';
import {
  extensionForProofMime,
  MAX_PROOF_FILE_BYTES,
  validateProofUploadMetadata,
} from '@/lib/report-filters';

const COMPRO_BUCKET = 'compro-media';
const ALLOWED_COVER_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/* API Route [POST]: Mengunggah gambar cover artikel blog ke bucket publik compro-media (khusus Master Admin & Direktur, tervalidasi magic bytes JPG/PNG/WebP max 5MB). */
export async function POST(request: NextRequest) {
  try {
    const auth = await requireBrandManager();

    if (!hasAdminKey()) {
      return NextResponse.json(
        { error: 'Konfigurasi penyimpanan server belum siap.' },
        { status: 503 }
      );
    }

    const formData = await request.formData();
    const entry = formData.get('file');
    if (
      !entry ||
      typeof entry === 'string' ||
      typeof entry.arrayBuffer !== 'function'
    ) {
      return NextResponse.json(
        { error: 'Pilih file gambar cover terlebih dahulu.' },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await entry.arrayBuffer());
    const validation = validateProofUploadMetadata(entry.size, entry.type, bytes);
    if (
      !validation.ok ||
      !ALLOWED_COVER_MIMES.includes(
        validation.mime as (typeof ALLOWED_COVER_MIMES)[number]
      )
    ) {
      return NextResponse.json(
        { error: 'Format gambar cover harus JPG, PNG, atau WEBP (maks. 5 MB).' },
        { status: 400 }
      );
    }

    const ext = extensionForProofMime(validation.mime);
    const storagePath = `${auth.activeCompanyId}/blog/cover-${Date.now()}.${ext}`;
    const admin = createAdminClient();

    let { error: uploadError } = await admin.storage
      .from(COMPRO_BUCKET)
      .upload(storagePath, bytes, {
        contentType: validation.mime,
        upsert: false,
      });

    if (uploadError && /bucket.*not found/i.test(uploadError.message || '')) {
      await admin.storage.createBucket(COMPRO_BUCKET, {
        public: true,
        fileSizeLimit: MAX_PROOF_FILE_BYTES,
        allowedMimeTypes: [...ALLOWED_COVER_MIMES],
      });
      const retry = await admin.storage
        .from(COMPRO_BUCKET)
        .upload(storagePath, bytes, {
          contentType: validation.mime,
          upsert: false,
        });
      uploadError = retry.error;
    }

    if (uploadError) {
      return NextResponse.json(
        {
          error: safeActionErrorMessage(
            'uploadBlogCover.storage',
            uploadError,
            'Gagal mengunggah gambar cover artikel.'
          ),
        },
        { status: 500 }
      );
    }

    const { data: pub } = admin.storage
      .from(COMPRO_BUCKET)
      .getPublicUrl(storagePath);

    return NextResponse.json({
      ok: true,
      url: pub.publicUrl,
    });
  } catch (err) {
    const message = safeActionErrorMessage(
      'POST /api/cms/blog/cover',
      err,
      'Akses ditolak atau gagal mengunggah gambar cover.'
    );
    return NextResponse.json({ error: message }, { status: 403 });
  }
}
