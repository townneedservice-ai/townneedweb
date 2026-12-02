import { AdminServicesClient } from "@/components/AdminServicesClient";

export const metadata = { title: "Services - TownNeed Admin" };
export const dynamic = "force-dynamic";

export default function AdminServicesPage() {
  return <AdminServicesClient />;
}
