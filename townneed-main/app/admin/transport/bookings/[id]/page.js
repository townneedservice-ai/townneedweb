import { TransportDispatchDetail } from "@/components/TransportDispatch";
export default async function TransportBookingDetailPage({ params }) {
  const { id } = await params;
  return <TransportDispatchDetail id={id} />;
}
