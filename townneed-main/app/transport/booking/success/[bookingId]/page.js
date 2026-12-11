import { CustomerChrome } from "@/components/CustomerChrome";
import TransportBookingSuccess from "@/components/TransportBookingSuccess";

export const dynamic = "force-dynamic";
export const metadata = { title: "Booking Confirmation - TownNeed", robots: { index: false, follow: false } };

export default async function TransportBookingSuccessPage({ params }) {
  const resolvedParams = await params;
  return <CustomerChrome active="booking"><TransportBookingSuccess bookingId={resolvedParams.bookingId} /></CustomerChrome>;
}
