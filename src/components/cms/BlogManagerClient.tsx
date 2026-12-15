'use client';

import React, { useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Upload,
  Loader2,
  Globe,
  FileText,
  X,
  Heading2,
  Heading3,
  Bold,
  List,
  Quote,
  Sparkles,
} from 'lucide-react';
import { BlogPost } from '@/types/database';
import {
  createBlogPost,
  updateBlogPost,
  deleteBlogPost,
} from '@/app/actions/blog';
import { BLOG_CATEGORIES, DST_SITE } from '@/lib/compro-data';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { TablePagination } from '@/components/ui/TablePagination';

interface BlogManagerClientProps {
  posts: BlogPost[];
}

function slugify(input: string): string {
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

function evaluateSeo(params: {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverUrl: string;
  focusKeyword: string;
  metaTitle: string;
  metaDesc: string;
}) {
  const effectiveTitle = (params.metaTitle || params.title).trim();
  const effectiveDesc = (params.metaDesc || params.excerpt).trim();
  const kw = params.focusKeyword.trim().toLowerCase();
  const words = params.content
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const checks = [
    {
      label: 'Panjang judul SEO ideal (35–65 karakter)',
      ok: effectiveTitle.length >= 35 && effectiveTitle.length <= 65,
      hint: `Saat ini ${effectiveTitle.length} karakter`,
    },
    {
      label: 'Meta deskripsi terisi ideal (110–160 karakter)',
      ok: effectiveDesc.length >= 110 && effectiveDesc.length <= 165,
      hint: `Saat ini ${effectiveDesc.length} karakter`,
    },
    {
      label: 'Kata kunci utama muncul di Judul & Slug',
      ok: kw
        ? effectiveTitle.toLowerCase().includes(kw) ||
          params.slug.toLowerCase().includes(kw.replace(/\s+/g, '-'))
        : false,
      hint: kw ? `Keyword: "${kw}"` : 'Isi Focus Keyword dulu',
    },
    {
      label: 'Gambar cover terpasang (penting untuk share WA)',
      ok: Boolean(params.coverUrl.trim()),
      hint: params.coverUrl.trim() ? 'Terpasang' : 'Belum ada gambar cover',
    },
    {
      label: 'Panjang artikel memadai (min. 200 kata)',
      ok: words >= 200,
      hint: `Saat ini ${words} kata`,
    },
  ];

  const passed = checks.filter((c) => c.ok).length;
  return { checks, passed, total: checks.length, words, effectiveTitle, effectiveDesc };
}

export function BlogManagerClient({ posts }: BlogManagerClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const contentRef = useRef<HTMLTextAreaElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugManual, setSlugManual] = useState(false);
  const [category, setCategory] = useState<string>(BLOG_CATEGORIES[0]);
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [focusKeyword, setFocusKeyword] = useState('');
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDesc, setMetaDesc] = useState('');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<BlogPost | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      if (statusFilter === 'published' && !p.is_published) return false;
      if (statusFilter === 'draft' && p.is_published) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.focus_keyword || '').toLowerCase().includes(q)
      );
    });
  }, [posts, search, statusFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const seo = useMemo(
    () =>
      evaluateSeo({
        title,
        slug,
        excerpt,
        content,
        coverUrl,
        focusKeyword,
        metaTitle,
        metaDesc,
      }),
    [title, slug, excerpt, content, coverUrl, focusKeyword, metaTitle, metaDesc]
  );

  const openCreate = () => {
    setEditingId(null);
    setTitle('');
    setSlug('');
    setSlugManual(false);
    setCategory(BLOG_CATEGORIES[0]);
    setExcerpt('');
    setContent('');
    setCoverUrl('');
    setFocusKeyword('');
    setMetaTitle('');
    setMetaDesc('');
    setErrorMsg(null);
    setEditorOpen(true);
  };

  const openEdit = (post: BlogPost) => {
    setEditingId(post.id);
    setTitle(post.title);
    setSlug(post.slug);
    setSlugManual(true);
    setCategory(post.category || BLOG_CATEGORIES[0]);
    setExcerpt(post.excerpt || '');
    setContent(post.content);
    setCoverUrl(post.cover_image_url || '');
    setFocusKeyword(post.focus_keyword || '');
    setMetaTitle(post.meta_title || '');
    setMetaDesc(post.meta_description || '');
    setErrorMsg(null);
    setEditorOpen(true);
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugManual) {
      setSlug(slugify(val));
    }
  };

  const insertFormat = (prefix: string, suffix = '') => {
    const el = contentRef.current;
    if (!el) {
      setContent((prev) => `${prev}${prev ? '\n' : ''}${prefix}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end) || 'Teks di sini';
    const next =
      content.slice(0, start) + prefix + selected + suffix + content.slice(end);
    setContent(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    }, 0);
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setUploadingCover(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/cms/blog/cover', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
      if (!res.ok || !data.url) {
        setErrorMsg(data.error || 'Gagal mengunggah gambar cover.');
        return;
      }
      setCoverUrl(data.url);
    } catch {
      setErrorMsg('Terjadi kendala saat mengunggah gambar cover.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSave = (publish: boolean) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const payload = {
        title,
        slug,
        category,
        excerpt,
        content,
        cover_image_url: coverUrl || null,
        focus_keyword: focusKeyword,
        meta_title: metaTitle,
        meta_description: metaDesc,
        is_published: publish,
      };

      const res = editingId
        ? await updateBlogPost(editingId, payload)
        : await createBlogPost(payload);

      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal menyimpan artikel.');
        return;
      }

      setEditorOpen(false);
      setSuccessMsg(
        publish
          ? 'Artikel berhasil diterbitkan dan langsung tayang di website!'
          : 'Artikel disimpan sebagai Draft.'
      );
      router.refresh();
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    startTransition(async () => {
      const res = await deleteBlogPost(id);
      setDeleteTarget(null);
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal menghapus artikel.');
        return;
      }
      setSuccessMsg('Artikel berhasil dihapus.');
      router.refresh();
    });
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari judul, slug, kategori, atau keyword..."
              className="w-full h-9 pl-8 pr-3 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-brand focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | 'published' | 'draft');
              setPage(1);
            }}
            className="h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-gray-800"
          >
            <option value="all">Semua Status</option>
            <option value="published">Published (Tayang)</option>
            <option value="draft">Draft</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/compro/blog"
            target="_blank"
            className="h-9 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-800 border border-slate-200 font-semibold inline-flex items-center gap-1.5"
          >
            <Globe className="w-3.5 h-3.5 text-brand" />
            <span>Preview Blog</span>
          </Link>
          <button
            type="button"
            onClick={openCreate}
            className="h-9 px-4 rounded-xl bg-brand font-bold inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tulis Artikel Baru</span>
          </button>
        </div>
      </div>

      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && !editorOpen && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
        {paginated.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <FileText className="w-10 h-10 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-gray-900">Belum ada artikel blog</div>
            <div className="text-slate-500">
              Mulai tulis artikel berita logistik atau info rute untuk meningkatkan SEO Google website Anda.
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tulis Artikel Pertama</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase text-[11px] font-bold">
                <tr>
                  <th className="py-3 px-4">Artikel & Slug</th>
                  <th className="py-3 px-3">Kategori</th>
                  <th className="py-3 px-3">Skor SEO</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Diperbarui</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((post) => {
                  const score = evaluateSeo({
                    title: post.title,
                    slug: post.slug,
                    excerpt: post.excerpt || '',
                    content: post.content,
                    coverUrl: post.cover_image_url || '',
                    focusKeyword: post.focus_keyword || '',
                    metaTitle: post.meta_title || '',
                    metaDesc: post.meta_description || '',
                  });
                  return (
                    <tr key={post.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-bold text-gray-900 line-clamp-1">{post.title}</div>
                        <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                          /blog/{post.slug}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-semibold text-[10px]">
                          {post.category || 'Berita Logistik'}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-lg font-bold text-[10px] border ${
                            score.passed >= 4
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : score.passed >= 2
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          SEO {score.passed}/{score.total}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-lg font-bold text-[10px] border ${
                            post.is_published
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {post.is_published ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                        {new Intl.DateTimeFormat('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        }).format(new Date(post.updated_at))}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {post.is_published && (
                            <Link
                              href={`/compro/blog/${post.slug}`}
                              target="_blank"
                              title="Lihat di Website"
                              className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(post)}
                            title="Edit Artikel"
                            className="px-2.5 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-800 font-bold inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3 text-brand" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(post)}
                            title="Hapus Artikel"
                            className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {filtered.length > 0 && (
          <div className="p-3 border-t border-slate-100">
            <TablePagination
              page={page}
              pageSize={pageSize}
              totalItems={filtered.length}
              onPageChange={setPage}
              onPageSizeChange={(next) => {
                setPageSize(next);
                setPage(1);
              }}
            />
          </div>
        )}
      </div>

      {/* Modal Editor 2 Kolom (Konten + Live Asisten SEO) */}
      {editorOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70 flex-shrink-0">
              <div>
                <h3 className="text-sm font-extrabold text-gray-900">
                  {editingId ? 'Edit Artikel Blog & SEO' : 'Tulis Artikel Blog Baru'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Isi konten di kiri, pantau pratinjau Google & skor SEO secara real-time di kanan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-gray-900 hover:bg-slate-200/70"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="mx-5 mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center gap-2 flex-shrink-0">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 2-Column Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* LEFT: Content Editor */}
              <div className="lg:col-span-7 space-y-4">
                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Judul Artikel *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => handleTitleChange(e.target.value)}
                    placeholder="Contoh: Tips Aman Kirim Barang Cargo Surabaya ke Makassar via Kapal Ro-Ro"
                    className="w-full h-10 px-3.5 rounded-xl border border-slate-300 bg-white font-semibold text-gray-900 focus:border-brand focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-gray-800 mb-1">
                      URL Slug (Otomatis dari Judul)
                    </label>
                    <input
                      type="text"
                      value={slug}
                      onChange={(e) => {
                        setSlugManual(true);
                        setSlug(slugify(e.target.value));
                      }}
                      placeholder="tips-aman-kirim-cargo-surabaya-makassar"
                      className="w-full h-9 px-3 rounded-xl border border-slate-300 font-mono text-[11px] bg-slate-50 focus:bg-white focus:border-brand focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-800 mb-1">
                      Kategori Artikel
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-slate-300 bg-white font-semibold"
                    >
                      {BLOG_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Cover Image Upload */}
                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Gambar Cover Artikel (JPG/PNG/WEBP, maks. 5 MB)
                  </label>
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleCoverUpload}
                    className="hidden"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={uploadingCover}
                      onClick={() => coverInputRef.current?.click()}
                      className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold inline-flex items-center gap-1.5"
                    >
                      {uploadingCover ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>Upload Gambar</span>
                    </button>
                    <input
                      type="text"
                      value={coverUrl}
                      onChange={(e) => setCoverUrl(e.target.value)}
                      placeholder="atau tempel URL gambar (/images/compro/blog-makassar.jpg)"
                      className="flex-1 min-w-[200px] h-9 px-3 rounded-xl border border-slate-300 text-[11px]"
                    />
                  </div>

                  {/* Quick-Pick Branded PT. DST Stock Covers */}
                  <div className="mt-2.5 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Atau Pilih Cover Siap Pakai PT. DST (1 Klik):
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        {
                          label: 'Ro-Ro Makassar',
                          url: '/images/compro/blog-makassar.jpg',
                        },
                        {
                          label: 'Gudang & Kubikasi',
                          url: '/images/compro/blog-banjarmasin.jpg',
                        },
                        {
                          label: 'Kontainer Proyek',
                          url: '/images/compro/blog-balikpapan.jpg',
                        },
                        {
                          label: 'Packing & Kendaraan',
                          url: '/images/compro/blog-packing.jpg',
                        },
                      ].map((preset) => {
                        const selected = coverUrl === preset.url;
                        return (
                          <button
                            key={preset.url}
                            type="button"
                            onClick={() => setCoverUrl(preset.url)}
                            className={`group rounded-xl overflow-hidden border text-left transition-all ${
                              selected
                                ? 'border-brand ring-2 ring-brand/30'
                                : 'border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={preset.url}
                              alt={preset.label}
                              className="w-full h-12 object-cover group-hover:scale-105 transition-transform"
                            />
                            <div className="px-1.5 py-1 text-[10px] font-semibold text-slate-700 truncate bg-white">
                              {preset.label}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {coverUrl && (
                    <div className="mt-2 relative rounded-xl overflow-hidden border border-slate-200 max-h-36 bg-slate-50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={coverUrl}
                        alt="Preview cover"
                        className="w-full h-36 object-cover"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-gray-800 mb-1">
                    Ringkasan Singkat (Excerpt — tampil di kartu blog)
                  </label>
                  <textarea
                    rows={2}
                    value={excerpt}
                    onChange={(e) => setExcerpt(e.target.value)}
                    placeholder="Ringkasan 1–2 kalimat yang menarik minat pembaca untuk mengklik artikel..."
                    className="w-full p-3 rounded-xl border border-slate-300 focus:border-brand focus:outline-none"
                  />
                </div>

                {/* Content + Formatting Toolbar */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="font-bold text-gray-800">
                      Isi Artikel * ({seo.words} kata)
                    </label>
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                      <button
                        type="button"
                        onClick={() => insertFormat('\n## ')}
                        title="Subjudul Besar (H2)"
                        className="px-2 py-1 rounded-lg hover:bg-white text-slate-700 font-bold inline-flex items-center gap-1"
                      >
                        <Heading2 className="w-3.5 h-3.5" />
                        <span>H2</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => insertFormat('\n### ')}
                        title="Sub-bagian (H3)"
                        className="px-2 py-1 rounded-lg hover:bg-white text-slate-700 font-bold inline-flex items-center gap-1"
                      >
                        <Heading3 className="w-3.5 h-3.5" />
                        <span>H3</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => insertFormat('**', '**')}
                        title="Teks Tebal"
                        className="p-1.5 rounded-lg hover:bg-white text-slate-700"
                      >
                        <Bold className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertFormat('\n- ')}
                        title="Daftar Poin"
                        className="p-1.5 rounded-lg hover:bg-white text-slate-700"
                      >
                        <List className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => insertFormat('\n> ')}
                        title="Kutipan / Highlight"
                        className="p-1.5 rounded-lg hover:bg-white text-slate-700"
                      >
                        <Quote className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    ref={contentRef}
                    rows={11}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Tulis isi artikel lengkap di sini. Gunakan tombol H2 / H3 / Poin di atas agar struktur rapi dan disukai Google..."
                    className="w-full p-3.5 rounded-xl border border-slate-300 leading-relaxed focus:border-brand focus:outline-none"
                  />
                </div>
              </div>

              {/* RIGHT: Live SEO Assistant */}
              <div className="lg:col-span-5 space-y-4">
                {/* Live Google Preview */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <Globe className="w-3.5 h-3.5 text-brand" />
                    <span>Pratinjau Hasil Pencarian Google</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
                    <div className="text-[11px] text-emerald-700 truncate">
                      {DST_SITE.domain.replace('https://', '')} › blog › {slug || 'slug-artikel'}
                    </div>
                    <div className="text-sm font-semibold text-blue-700 leading-snug line-clamp-2">
                      {seo.effectiveTitle || 'Judul Artikel Anda Akan Tampil di Sini'}
                    </div>
                    <div className="text-[11px] text-slate-600 leading-relaxed line-clamp-2">
                      {seo.effectiveDesc ||
                        'Ringkasan / Meta Description artikel akan tampil di bawah judul pada halaman hasil pencarian Google.'}
                    </div>
                  </div>
                </div>

                {/* SEO Inputs */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-900">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>Pengaturan SEO</span>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      Kata Kunci Target (Focus Keyword)
                    </label>
                    <input
                      type="text"
                      value={focusKeyword}
                      onChange={(e) => setFocusKeyword(e.target.value)}
                      placeholder="cth: ekspedisi surabaya makassar"
                      className="w-full h-9 px-3 rounded-xl border border-slate-300"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <label className="font-bold text-gray-700">Meta Title (Opsional)</label>
                      <span className="text-[10px] text-slate-500 tabular-nums">
                        {seo.effectiveTitle.length}/60
                      </span>
                    </div>
                    <input
                      type="text"
                      value={metaTitle}
                      onChange={(e) => setMetaTitle(e.target.value)}
                      placeholder="Kosongkan agar otomatis mengikuti Judul Artikel"
                      className="w-full h-9 px-3 rounded-xl border border-slate-300"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <label className="font-bold text-gray-700">Meta Description (Opsional)</label>
                      <span className="text-[10px] text-slate-500 tabular-nums">
                        {seo.effectiveDesc.length}/160
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      value={metaDesc}
                      onChange={(e) => setMetaDesc(e.target.value)}
                      placeholder="Kosongkan agar otomatis mengikuti Ringkasan (Excerpt)"
                      className="w-full p-2.5 rounded-xl border border-slate-300"
                    />
                  </div>
                </div>

                {/* Live SEO Checklist */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-gray-900">Checklist Skor SEO</span>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                        seo.passed >= 4
                          ? 'bg-emerald-50 text-emerald-700'
                          : seo.passed >= 2
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {seo.passed} / {seo.total} Optimal
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {seo.checks.map((c) => (
                      <div
                        key={c.label}
                        className="flex items-start gap-2 text-[11px] leading-snug"
                      >
                        <span
                          className={`mt-0.5 w-2 h-2 rounded-full flex-shrink-0 ${
                            c.ok ? 'bg-emerald-500' : 'bg-amber-400'
                          }`}
                        />
                        <div>
                          <div className={c.ok ? 'text-gray-800 font-semibold' : 'text-slate-600'}>
                            {c.label}
                          </div>
                          <div className="text-[10px] text-slate-400">{c.hint}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="h-9 px-4 rounded-xl bg-white border border-slate-300 text-gray-700 font-semibold"
              >
                Batal
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleSave(false)}
                  className="h-9 px-4 rounded-xl bg-slate-200 hover:bg-slate-300 text-gray-900 font-bold disabled:opacity-50"
                >
                  Simpan Draft
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleSave(true)}
                  className="h-9 px-5 rounded-xl bg-brand font-bold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                >
                  {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Terbitkan Sekarang</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Artikel Ini?"
        description={`Artikel "${deleteTarget?.title || ''}" akan dihapus permanen dari CMS dan website publik.`}
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        variant="danger"
        loading={isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
