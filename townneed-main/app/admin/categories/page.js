import { AdminCategoriesClient } from "@/components/AdminCategoriesClient";

export const metadata = {
  title: "Categories - TownNeed Admin",
};
export const dynamic = "force-dynamic";

export default function AdminCategoriesPage() {
  return <AdminCategoriesClient />;
}
