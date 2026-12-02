import { AdminVendorDetailClient } from "@/components/AdminVendorDetailClient";

export const metadata = { title: "Vendor details - TownNeed Admin" };
export const dynamic = "force-dynamic";

export default async function AdminVendorDetailPage({ params }) {
  const { id } = await params;
  return <AdminVendorDetailClient vendorId={id} />;
}
