export default function sitemap() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const routes = [
    "", "/about", "/services", "/cancellation", "/contact", "/help",
    "/policies/privacy-policy", "/policies/terms-and-conditions", "/policies/cancellation-refund",
    "/policies/transport-safety", "/policies/vendor-driver-terms", "/policies/payment-policy",
    "/policies/grievance-redressal", "/policies/cookie-policy",
  ];

  return routes.map((route) => ({
    url: `${siteUrl}${route}`,
    lastModified: new Date(),
  }));
}
