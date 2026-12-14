import { CustomerChrome } from "@/components/CustomerChrome";
import Link from "next/link";
import { TransportBookingsRedesign } from "@/components/TransportBookingsRedesign";
import { BookingsHub } from "@/components/BookingsHub";
import { apiJson } from "@/lib/api";
import { cookies } from "next/headers";
import { CUSTOMER_AUTH_COOKIE, ADMIN_AUTH_COOKIE } from "@/lib/session";

export const metadata = {
  title: "My bookings - TownNeed",
  description: "Track the status of your TownNeed service bookings, from request to vendor assignment to completion.",
  robots: {
    index: false,
    follow: true,
  },
};
export const dynamic = "force-dynamic";

export default async function BookingsPage({ searchParams }) {
  const resolvedSearchParams = await Promise.resolve(searchParams);
  if (resolvedSearchParams?.type === "transport") {
    return <CustomerChrome active="booking" showFooter={false}><TransportBookingsRedesign /></CustomerChrome>;
  }
  const cookieStore = await cookies();
  const authToken =
    cookieStore.get(CUSTOMER_AUTH_COOKIE)?.value || cookieStore.get(ADMIN_AUTH_COOKIE)?.value || "";
  let bookings = [];

  try {
    const result = await apiJson("/api/v1/bookings", {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
    });
    bookings = result.data || [];
  } catch (_error) {
    bookings = [];
  }

  return (
    <CustomerChrome active="booking" showFooter={false}>
      <main className="min-h-[calc(100vh-72px)] bg-[radial-gradient(900px_420px_at_10%_0%,rgba(30,158,90,0.09),transparent_60%),linear-gradient(180deg,#F7F8F5_0%,#FFFFFF_100%)]">
        <div className="tn-container pt-4"><Link href="/bookings?type=transport" className="font-semibold text-tn-blue">Transport bookings</Link></div>
        <BookingsHub initialBookings={bookings} focusBookingId={resolvedSearchParams?.bookingId || ""} />
      </main>
    </CustomerChrome>
  );
}
