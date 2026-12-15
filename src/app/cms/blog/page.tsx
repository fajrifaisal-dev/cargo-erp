import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { getAdminBlogPosts } from '@/app/actions/blog';
import { BlogManagerClient } from '@/components/cms/BlogManagerClient';
import { ControlPanel } from '@/components/layout/ControlPanel';

export const revalidate = 0;

export default async function CmsBlogPage() {
  const auth = await getAuthContext();
  if (!auth) redirect('/login');
  if (!auth.canManageBrand) redirect('/');

  const posts = await getAdminBlogPosts();

  return (
    <div>
      <ControlPanel
        title="CMS — Blog & Artikel Website"
        subtitle="Kelola artikel berita logistik, info rute, dan tips pengiriman untuk SEO website Company Profile."
        badge={`${posts.length} Artikel`}
      />
      <div className="p-3.5 sm:p-6 max-w-7xl mx-auto">
        <BlogManagerClient posts={posts} />
      </div>
    </div>
  );
}
