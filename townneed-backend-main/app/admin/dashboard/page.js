import { AdminShell } from "@/components/AdminShell";
import { AdminAnalyticsClient } from "@/components/AdminAnalyticsClient";
import {
  adminStats as fallbackStats,
  assignedCards as fallbackAssigned,
  canceledCards as fallbackCanceled,
  completedCards as fallbackCompleted,
  dispatchCards as fallbackUnassigned,
  inProgressCards as fallbackProgress,
} from "@/lib/site-data";
import { apiJson } from "@/lib/api";
import { cookies } from "next/headers";
import { ADMIN_AUTH_COOKIE } from "@/lib/session";

export const metadata = {
  title: "Dashboard - TownNeed Admin",
};
export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  let dashboard = {
    stats: fallbackStats,
    counts: {
      unassigned: fallbackUnassigned.length,
      assigned: fallbackAssigned.length,
      in_progress: fallbackProgress.length,
      completed: fallbackCompleted.length,
      canceled: fallbackCanceled.length,
    },
    unassigned: fallbackUnassigned,
    assigned: fallbackAssigned,
    inProgress: fallbackProgress,
    completed: fallbackCompleted,
    canceled: fallbackCanceled,
  };

  let vendors = [];
  let vendorsSummary = { online: 0, busy: 0, total: 0, averageRating: "0.0" };

  const cookieStore = await cookies();
  const authToken = cookieStore.get(ADMIN_AUTH_COOKIE)?.value || "";
  const authHeaders = authToken ? { Authorization: `Bearer ${authToken}` } : undefined;

  const [dashboardResult, vendorsResult] = await Promise.allSettled([
    apiJson("/api/v1/admin/dashboard", { headers: authHeaders }),
    apiJson("/api/v1/admin/vendors", { headers: authHeaders }),
  ]);

  if (dashboardResult.status === "fulfilled") {
    dashboard = dashboardResult.value.data || dashboard;
  }

  if (vendorsResult.status === "fulfilled") {
    vendors = vendorsResult.value.data || [];
    vendorsSummary = vendorsResult.value.summary || vendorsSummary;
  }

  return (
    <AdminShell title="Dashboard" active="/admin/dashboard">
      <AdminAnalyticsClient
        counts={dashboard.counts || {}}
        unassigned={dashboard.unassigned || []}
        assigned={dashboard.assigned || []}
        progress={dashboard.inProgress || []}
        completed={dashboard.completed || []}
        canceled={dashboard.canceled || []}
        vendors={vendors}
        vendorsSummary={vendorsSummary}
      />
    </AdminShell>
  );
}
