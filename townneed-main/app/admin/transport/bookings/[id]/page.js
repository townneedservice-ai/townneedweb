import { TransportDispatchDetail } from "@/components/TransportDispatchDetail";
export default async function TransportBookingDetailPage({ params }) {
  const { id } = await params;
  return <TransportDispatchDetail id={id} />;
}
