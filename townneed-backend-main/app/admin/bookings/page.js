import { AdminShell } from "@/components/AdminShell";
import { AdminBookingsClient } from "@/components/AdminBookingsClient";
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
  title: "Bookings - TownNeed Admin",
};
export const dynamic = "force-dynamic";

export default async function AdminBookingsPage() {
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

  try {
    const cookieStore = await cookies();
    const authToken = cookieStore.get(ADMIN_AUTH_COOKIE)?.value || "";
    const { data } = await apiJson("/api/v1/admin/dashboard", {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
    });
    dashboard = data || dashboard;
  } catch (_error) {
    // Keep the local demo data if the backend is unavailable.
  }

  return (
    <AdminShell
      title="Bookings"
      active="/admin/bookings"
      action={
        <>
          <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-tn-green-tint-2 bg-tn-green-tint px-3 py-2 font-mono text-[12.5px] font-semibold text-tn-green-deep">
            Live - Gachibowli zone
          </span>
          <div className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-tn-blue-tint font-display text-[13px] font-bold text-tn-blue-deep">
            NA
          </div>
        </>
      }
    >
      <AdminBookingsClient
        stats={dashboard.stats || []}
        counts={dashboard.counts || {}}
        unassigned={dashboard.unassigned || []}
        assigned={dashboard.assigned || []}
        progress={dashboard.inProgress || []}
        completed={dashboard.completed || []}
        canceled={dashboard.canceled || []}
      />
    </AdminShell>
  );
}
