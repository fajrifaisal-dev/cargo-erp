'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient, hasAdminKey } from '@/lib/supabase/admin';
import { requireBrandManager } from '@/lib/auth';
import { formatSupabaseError, safeActionErrorMessage } from '@/lib/utils';
import { BlogPost } from '@/types/database';

function slugifyTitle(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 96);
}

/* Helper Server [GET]: Mengambil company branding publik PT. DST (logo_url, nama, warna) tanpa login untuk website Company Profile. */
export async function getPublicCompanyBrand(): Promise<{
  id: string | null;
  name: string;
  logo_url: string | null;
  brand_color: string;
  phone: string | null;
  address: string | null;
} | null> {
  if (!hasAdminKey()) return null;
  try {
    const admin = createAdminClient();
    const { data: dst } = await admin
      .from('companies')
      .select('id, name, logo_url, brand_color, phone, address')
      .eq('slug', 'dst')
      .maybeSingle();

    if (dst) return dst;

    const { data: first } = await admin
      .from('companies')
      .select('id, name, logo_url, brand_color, phone, address')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!first) return null;

    // Pada environment lokal/demo yang belum memiliki tenant slug='dst',
    // jangan pakai logo/nama tenant lain — biarkan Compro memakai identitas resmi PT. DST.
    return {
      ...first,
      name: 'PT. Duta Sarana Transportasi',
      logo_url: null,
    };
  } catch (err) {
    console.warn('[getPublicCompanyBrand]', err);
    return null;
  }
}

/* Server Action [GET - Publik]: Mengambil daftar artikel blog berstatus published untuk halaman publik Compro & /blog (tanpa login). */
export async function getPublishedBlogPosts(limit?: number): Promise<BlogPost[]> {
  if (!hasAdminKey()) return [];
  try {
    const admin = createAdminClient();
    const brand = await getPublicCompanyBrand();

    let query = admin
      .from('blog_posts')
      .select('*')
      .eq('is_published', true)
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (brand?.id) {
      query = query.eq('company_id', brand.id);
    }
    if (limit && limit > 0) {
      query = query.limit(limit);
    }

    const { data, error } = await query;
    if (error) {
      console.warn('[getPublishedBlogPosts]', formatSupabaseError(error));
      return [];
    }
    return (data || []) as BlogPost[];
  } catch (err) {
    console.warn('[getPublishedBlogPosts.catch]', err);
    return [];
  }
}

/* Server Action [GET - Publik]: Mengambil detail 1 artikel published berdasarkan slug untuk halaman /blog/[slug]. */
export async function getPublishedBlogPostBySlug(
  slug: string
): Promise<BlogPost | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug || !hasAdminKey()) return null;

  try {
    const admin = createAdminClient();
    const brand = await getPublicCompanyBrand();

    let query = admin
      .from('blog_posts')
      .select('*')
      .eq('slug', cleanSlug)
      .eq('is_published', true);

    if (brand?.id) {
      query = query.eq('company_id', brand.id);
    }

    const { data, error } = await query.maybeSingle();
    if (error) {
      console.warn('[getPublishedBlogPostBySlug]', formatSupabaseError(error));
      return null;
    }
    return (data as BlogPost) || null;
  } catch (err) {
    console.warn('[getPublishedBlogPostBySlug.catch]', err);
    return null;
  }
}

/* Server Action [GET - Admin CMS]: Mengambil semua artikel (Draft & Published) milik tenant aktif khusus Master Admin & Direktur. */
export async function getAdminBlogPosts(): Promise<BlogPost[]> {
  const auth = await requireBrandManager();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('blog_posts')
    .select('*')
    .eq('company_id', auth.activeCompanyId)
    .order('updated_at', { ascending: false });

  if (error) {
    console.warn('[getAdminBlogPosts]', formatSupabaseError(error));
    return [];
  }
  return (data || []) as BlogPost[];
}

export interface UpsertBlogPostPayload {
  title: string;
  slug?: string;
  category?: string;
  excerpt?: string;
  content: string;
  cover_image_url?: string | null;
  focus_keyword?: string;
  meta_title?: string;
  meta_description?: string;
  is_published: boolean;
}

/* Server Action [POST - Admin CMS]: Membuat artikel blog baru dengan auto-slug unik & dukungan kolom SEO graceful fallback. */
export async function createBlogPost(
  payload: UpsertBlogPostPayload
): Promise<{ ok: boolean; id?: string; error?: string }> {
  const auth = await requireBrandManager();
  const supabase = await createClient();

  const title = payload.title.trim();
  const content = payload.content.trim();
  if (title.length < 5) {
    return { ok: false, error: 'Judul artikel minimal 5 karakter.' };
  }
  if (content.length < 20) {
    return { ok: false, error: 'Isi konten artikel terlalu singkat.' };
  }

  let slug = slugifyTitle(payload.slug?.trim() || title);
  if (!slug) slug = `artikel-${Date.now()}`;

  const nowIso = new Date().toISOString();
  const authorName = auth.profile?.full_name || auth.email || 'Admin';

  const baseRecord = {
    company_id: auth.activeCompanyId,
    slug,
    title,
    excerpt: payload.excerpt?.trim() || null,
    content,
    cover_image_url: payload.cover_image_url?.trim() || null,
    is_published: Boolean(payload.is_published),
    published_at: payload.is_published ? nowIso : null,
    author_name: authorName,
    created_by: auth.userId,
    updated_at: nowIso,
  };

  const fullRecord = {
    ...baseRecord,
    category: payload.category?.trim() || 'Berita Logistik',
    focus_keyword: payload.focus_keyword?.trim() || null,
    meta_title: payload.meta_title?.trim() || null,
    meta_description: payload.meta_description?.trim() || null,
  };

  let { data, error } = await supabase
    .from('blog_posts')
    .insert(fullRecord)
    .select('id')
    .single();

  // Graceful fallback jika migrasi kolom SEO tambahan belum dijalankan
  if (
    error &&
    /column .* (category|focus_keyword|meta_title|meta_description) does not exist/i.test(
      error.message || ''
    )
  ) {
    const retry = await supabase
      .from('blog_posts')
      .insert(baseRecord)
      .select('id')
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'createBlogPost',
        error,
        'Gagal menyimpan artikel. Pastikan URL slug belum dipakai artikel lain.'
      ),
    };
  }

  revalidatePath('/cms/blog');
  revalidatePath('/compro');
  revalidatePath('/compro/blog');
  revalidatePath('/sitemap.xml');
  return { ok: true, id: data.id };
}

/* Server Action [PUT - Admin CMS]: Memperbarui artikel blog (judul, slug, SEO, cover, konten, status Draft/Published). */
export async function updateBlogPost(
  id: string,
  payload: UpsertBlogPostPayload
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireBrandManager();
  const supabase = await createClient();

  const title = payload.title.trim();
  const content = payload.content.trim();
  if (title.length < 5) {
    return { ok: false, error: 'Judul artikel minimal 5 karakter.' };
  }
  if (content.length < 20) {
    return { ok: false, error: 'Isi konten artikel terlalu singkat.' };
  }

  const { data: existing } = await supabase
    .from('blog_posts')
    .select('id, slug, published_at')
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId)
    .maybeSingle();

  if (!existing) {
    return { ok: false, error: 'Artikel tidak ditemukan pada ekspedisi aktif.' };
  }

  const slug = slugifyTitle(payload.slug?.trim() || title) || existing.slug;
  const nowIso = new Date().toISOString();

  const baseRecord = {
    slug,
    title,
    excerpt: payload.excerpt?.trim() || null,
    content,
    cover_image_url: payload.cover_image_url?.trim() || null,
    is_published: Boolean(payload.is_published),
    published_at: payload.is_published
      ? existing.published_at || nowIso
      : null,
    updated_at: nowIso,
  };

  const fullRecord = {
    ...baseRecord,
    category: payload.category?.trim() || 'Berita Logistik',
    focus_keyword: payload.focus_keyword?.trim() || null,
    meta_title: payload.meta_title?.trim() || null,
    meta_description: payload.meta_description?.trim() || null,
  };

  let { error } = await supabase
    .from('blog_posts')
    .update(fullRecord)
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId);

  if (
    error &&
    /column .* (category|focus_keyword|meta_title|meta_description) does not exist/i.test(
      error.message || ''
    )
  ) {
    const retry = await supabase
      .from('blog_posts')
      .update(baseRecord)
      .eq('id', id)
      .eq('company_id', auth.activeCompanyId);
    error = retry.error;
  }

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'updateBlogPost',
        error,
        'Gagal memperbarui artikel. Pastikan URL slug belum digunakan.'
      ),
    };
  }

  revalidatePath('/cms/blog');
  revalidatePath('/compro');
  revalidatePath('/compro/blog');
  revalidatePath(`/compro/blog/${slug}`);
  revalidatePath('/sitemap.xml');
  return { ok: true };
}

/* Server Action [DELETE - Admin CMS]: Menghapus artikel blog dari tenant aktif (khusus Master Admin & Direktur). */
export async function deleteBlogPost(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireBrandManager();
  const supabase = await createClient();

  const { error } = await supabase
    .from('blog_posts')
    .delete()
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId);

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'deleteBlogPost',
        error,
        'Gagal menghapus artikel.'
      ),
    };
  }

  revalidatePath('/cms/blog');
  revalidatePath('/compro');
  revalidatePath('/compro/blog');
  revalidatePath('/sitemap.xml');
  return { ok: true };
}
