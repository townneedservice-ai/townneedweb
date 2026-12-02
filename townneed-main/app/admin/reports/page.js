import { AdminReportsClient } from "@/components/AdminReportsClient";

export const metadata = {
  title: "Reports - TownNeed Admin",
};
export const dynamic = "force-dynamic";

export default function AdminReportsPage() {
  return <AdminReportsClient />;
}
