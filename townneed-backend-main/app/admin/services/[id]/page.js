import { AdminServiceDetailClient } from "@/components/AdminServiceDetailClient";

export const metadata = { title: "Service details - TownNeed Admin" };
export const dynamic = "force-dynamic";

export default async function AdminServiceDetailPage({ params }) {
  const { id } = await params;
  return <AdminServiceDetailClient serviceId={id} />;
}
