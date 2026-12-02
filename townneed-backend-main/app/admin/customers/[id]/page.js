import { AdminCustomerDetailClient } from "@/components/AdminCustomerDetailClient";

export const metadata = { title: "Customer details - TownNeed Admin" };
export const dynamic = "force-dynamic";

export default async function AdminCustomerDetailPage({ params }) {
  const { id } = await params;
  return <AdminCustomerDetailClient customerId={id} />;
}
