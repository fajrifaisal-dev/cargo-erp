import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import {
  getReturnableShipments,
  getReturnedShipments,
} from '@/app/actions/shipments';
import { ReturnedShipmentsClient } from '@/components/shipments/ReturnedShipmentsClient';

export const revalidate = 0;

/* Halaman Sub-Menu Operasional: Daftar & Pencatatan Dokumen STT Kembali (/shipments/returned). */
export default async function ReturnedShipmentsPage() {
  const auth = await getAuthContext();
  if (!auth) redirect('/login');
  if (auth.needsMfaVerification) redirect('/login?mfa=1');

  const [returnedShipments, returnableShipments] = await Promise.all([
    getReturnedShipments(),
    getReturnableShipments(),
  ]);

  return (
    <ReturnedShipmentsClient
      returnedShipments={returnedShipments}
      returnableShipments={returnableShipments}
    />
  );
}
