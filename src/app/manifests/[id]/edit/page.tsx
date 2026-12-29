import { notFound } from 'next/navigation';
import { getManifestById } from '@/app/actions/manifests';
import { getActiveRegions } from '@/app/actions/regions';
import { CreateManifestForm } from '@/components/manifests/CreateManifestForm';

export const revalidate = 0;

interface EditManifestPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function EditManifestPage({
  params,
}: EditManifestPageProps) {
  const { id } = await params;
  const [manifest, regions] = await Promise.all([
    getManifestById(id),
    getActiveRegions(),
  ]);

  if (!manifest) notFound();

  return (
    <div className="p-3.5 sm:p-6">
      <CreateManifestForm regions={regions} initialManifest={manifest} />
    </div>
  );
}
