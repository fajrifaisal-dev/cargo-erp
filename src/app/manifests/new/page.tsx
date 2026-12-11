import { getActiveRegions } from '@/app/actions/regions';
import { CreateManifestForm } from '@/components/manifests/CreateManifestForm';

export const revalidate = 0;

export default async function NewManifestPage() {
  const regions = await getActiveRegions();

  return (
    <div className="p-3.5 sm:p-6">
      <CreateManifestForm regions={regions} />
    </div>
  );
}
