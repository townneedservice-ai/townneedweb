import Link from "next/link";
import { CustomerChrome } from "@/components/CustomerChrome";
import { BookingFlow } from "@/components/BookingFlow";

export async function generateMetadata({ searchParams }) {
  const params = await searchParams;
  const service = typeof params?.service === "string" ? params.service : "";

  return {
    title: service ? `Book ${service} - TownNeed` : "Book a service - TownNeed",
    description: service
      ? `Book ${service} in Singapore Township, Indore with a verified TownNeed professional.`
      : "Book a verified local service professional in Singapore Township, Indore.",
    robots: {
      index: false,
      follow: true,
    },
  };
}

export default async function BookingPage({ searchParams }) {
  const params = await searchParams;
  const vendorName = typeof params?.vendor === "string" ? params.vendor : "";
  const category = typeof params?.service === "string" ? params.service : "";
  const serviceName = typeof params?.serviceName === "string" ? params.serviceName : "";
  const city = typeof params?.city === "string" ? params.city : "";
  const serviceId = typeof params?.serviceId === "string" ? params.serviceId : "";
  const headerLabel = vendorName ? `Booking - ${vendorName}` : serviceName ? `Booking - ${serviceName}` : category ? `Booking - ${category}` : "Booking";

  return (
    <CustomerChrome active="booking" showFooter={false}>
      <main>
        <div className="border-b border-tn-border bg-tn-surface">
          <div className="tn-container py-4">
            <div className="text-[13px] font-semibold text-tn-faint">{headerLabel}</div>
          </div>
        </div>
        {city && serviceId ? (
          <BookingFlow vendorName={vendorName} serviceName={category} bookedServiceName={serviceName} city={city} serviceId={serviceId} />
        ) : (
          <div className="tn-container py-10">
            <Link href="/services" className="font-semibold text-tn-blue-deep">Select a city and service to book</Link>
          </div>
        )}
      </main>
    </CustomerChrome>
  );
}

