import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient, hasAdminKey } from '@/lib/supabase/admin';
import { requireTenantAccess } from '@/lib/auth';
import { safeActionErrorMessage } from '@/lib/utils';
import {
  ALLOWED_PROOF_MIME_TYPES,
  extensionForProofMime,
  isSafeTenantProofPath,
  MAX_PROOF_FILE_BYTES,
  validateProofUploadMetadata,
} from '@/lib/report-filters';

const RETURN_BUCKET = 'stt-return-photos';

/* Helper validasi kepemilikan STT pada tenant aktif sebelum upload atau unduh foto bukti STT Kembali. */
async function getTenantShipmentOrFail(shipmentId: string, companyId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('shipments')
    .select('id, company_id')
    .eq('id', shipmentId)
    .eq('company_id', companyId)
    .maybeSingle();

  if (error || !data) return null;
  return data as { id: string; company_id: string };
}

/* API Route [POST]: Mengunggah foto bukti STT Kembali ke private bucket stt-return-photos dengan validasi magic bytes & isolasi company_id. */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireTenantAccess();
    const { id: shipmentId } = await context.params;

    if (!hasAdminKey()) {
      return NextResponse.json(
        { error: 'Konfigurasi penyimpanan server belum siap. Hubungi administrator.' },
        { status: 503 }
      );
    }

    const shipment = await getTenantShipmentOrFail(shipmentId, auth.activeCompanyId);
    if (!shipment) {
      return NextResponse.json(
        { error: 'Resi STT tidak ditemukan pada ekspedisi aktif.' },
        { status: 404 }
      );
    }

    const formData = await request.formData();
    const entry = formData.get('file');
    if (!entry || typeof entry === 'string' || typeof entry.arrayBuffer !== 'function') {
      return NextResponse.json(
        { error: 'Pilih foto bukti STT Kembali terlebih dahulu.' },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await entry.arrayBuffer());
    const validation = validateProofUploadMetadata(entry.size, entry.type, bytes);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const ext = extensionForProofMime(validation.mime);
    const storagePath = `${auth.activeCompanyId}/${shipmentId}/return-${Date.now()}.${ext}`;
    const admin = createAdminClient();

    let { error: uploadError } = await admin.storage
      .from(RETURN_BUCKET)
      .upload(storagePath, bytes, {
        contentType: validation.mime,
        upsert: false,
      });

    if (uploadError && /bucket.*not found/i.test(uploadError.message || '')) {
      await admin.storage.createBucket(RETURN_BUCKET, {
        public: false,
        fileSizeLimit: MAX_PROOF_FILE_BYTES,
        allowedMimeTypes: [...ALLOWED_PROOF_MIME_TYPES],
      });
      const retry = await admin.storage
        .from(RETURN_BUCKET)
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
            'uploadSttReturnPhoto.storage',
            uploadError,
            'Gagal mengunggah foto bukti STT Kembali.'
          ),
        },
        { status: 500 }
      );
    }

    const photoUrl = `/api/shipments/${shipmentId}/return-photo?file=${encodeURIComponent(
      storagePath
    )}`;

    return NextResponse.json({
      ok: true,
      photoUrl,
      mime: validation.mime,
    });
  } catch (err) {
    const message = safeActionErrorMessage(
      'POST /api/shipments/[id]/return-photo',
      err,
      'Akses ditolak atau gagal mengunggah foto bukti STT Kembali.'
    );
    return NextResponse.json({ error: message }, { status: 403 });
  }
}

/* API Route [GET]: Mengirimkan file foto bukti STT Kembali secara privat (terproteksi login & isolasi company_id). */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireTenantAccess();
    const { id: shipmentId } = await context.params;
    const fileParam = request.nextUrl.searchParams.get('file') || '';

    if (!isSafeTenantProofPath(fileParam, auth.activeCompanyId, shipmentId)) {
      return NextResponse.json({ error: 'Akses file ditolak.' }, { status: 403 });
    }

    const shipment = await getTenantShipmentOrFail(shipmentId, auth.activeCompanyId);
    if (!shipment) {
      return NextResponse.json({ error: 'Resi STT tidak ditemukan.' }, { status: 404 });
    }

    if (!hasAdminKey()) {
      return NextResponse.json(
        { error: 'Layanan penyimpanan belum dikonfigurasi.' },
        { status: 503 }
      );
    }

    const admin = createAdminClient();
    const { data, error } = await admin.storage
      .from(RETURN_BUCKET)
      .download(fileParam);

    if (error || !data) {
      return NextResponse.json(
        { error: 'Foto bukti STT Kembali tidak ditemukan.' },
        { status: 404 }
      );
    }

    const buffer = await data.arrayBuffer();
    const lower = fileParam.toLowerCase();
    const mime = lower.endsWith('.pdf')
      ? 'application/pdf'
      : lower.endsWith('.png')
      ? 'image/png'
      : lower.endsWith('.webp')
      ? 'image/webp'
      : 'image/jpeg';
    const filename = fileParam.split('/').pop() || 'stt-kembali';

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Content-Disposition': `inline; filename="${filename}"`,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'",
        'Cache-Control': 'private, max-age=300',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Akses ditolak.' }, { status: 401 });
  }
}
