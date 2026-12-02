import { AdminCustomersClient } from "@/components/AdminCustomersClient";

export const metadata = {
  title: "Customers - TownNeed Admin",
};
export const dynamic = "force-dynamic";

export default function AdminCustomersPage() {
  return <AdminCustomersClient />;
}
