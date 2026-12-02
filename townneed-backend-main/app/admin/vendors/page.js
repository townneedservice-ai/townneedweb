import { AdminVendorsClient } from "@/components/AdminVendorsClient";

export const metadata = {
  title: "Vendors - TownNeed Admin",
};
export const dynamic = "force-dynamic";

export default function AdminVendorsPage() {
  return <AdminVendorsClient />;
}
