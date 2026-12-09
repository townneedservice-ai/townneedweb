import { CustomerChrome } from "@/components/CustomerChrome";
import { TransportRoutePlanner } from "@/components/TransportRoutePlanner";

export const metadata = { title: "Transport Booking - TownNeed" };

export default async function TransportPage({ searchParams }) {
  const params = await searchParams;
  return <CustomerChrome><TransportRoutePlanner preferredSubcategory={typeof params?.subcategory === "string" ? params.subcategory : ""} /></CustomerChrome>;
}
