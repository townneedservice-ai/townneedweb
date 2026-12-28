"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, ChevronDown, ChevronRight, ClipboardList, FileText, FolderTree, Headset, LayoutDashboard, MapPin, Menu, Settings, Truck, UserRound, Users, Wrench, X } from "lucide-react";
import { ADMIN_AUTH_COOKIE, ADMIN_AUTH_STORAGE_KEY, clearBrowserCookie, decodeJwtPayload, readStoredAuthToken } from "@/lib/session";

const links = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/bookings", label: "Service Bookings", icon: ClipboardList },
  { href: "/admin/transport", label: "Transport Management", icon: Truck, children: [
    { href: "/admin/transport", label: "Transport Dashboard", icon: LayoutDashboard },
    { href: "/admin/transport/bookings", label: "Transport Bookings", icon: ClipboardList },
    { href: "/admin/transport/availability", label: "City Availability", icon: MapPin },
    { href: "/admin/transport/auto-assignment", label: "Auto Assignment", icon: Settings },
    { href: "/admin/transport#vehicle-types", label: "Vehicle Types", icon: Truck },
    { href: "/admin/transport#service-area", label: "Service Area", icon: MapPin },
    { href: "/admin/transport#fare-management", label: "Fare Management", icon: BarChart3 },
    { href: "/admin/transport#platform-fee-tax", label: "Platform Fee & Tax", icon: Settings },
    { href: "/admin/transport/drivers", label: "Driver Management", icon: UserRound },
    { href: "/admin/transport/wallet", label: "Driver Wallet", icon: BarChart3 },
    { href: "/admin/transport/wallet", label: "Transaction Ledger", icon: BarChart3 },
    { href: "/admin/transport/wallet", label: "Revenue & Earnings", icon: BarChart3 },
    { href: "/admin/transport#transport-settings", label: "Transport Settings", icon: Settings },
  ] },
  { href: "/admin/vendors", label: "Vendors", icon: Users },
  { href: "/admin/vendor-registrations", label: "Vendor Requests", icon: FileText },
  { href: "/admin/services", label: "Services", icon: Wrench },
  { href: "/admin/categories", label: "Categories", icon: FolderTree },
  { href: "/admin/category-priority", label: "Category Priority", icon: BarChart3 },
  { href: "/admin/customers", label: "Customers", icon: UserRound },
  { href: "/admin/support", label: "Support", icon: Headset },
  { href: "/admin/reports", label: "Reports", icon: BarChart3 },
  { href: "/admin/policies", label: "Policies", icon: FileText },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

function NavLinks({ active, onNavigate }) {
  const [openMenu, setOpenMenu] = useState(null);
  return (
    <nav className="space-y-1">
      {links.map((item) => {
        const isActive = item.href === active;
        const Icon = item.icon;
        const hasChildren = Boolean(item.children?.length);
        const isOpen = openMenu === item.label;
        return <div key={item.label}>
          <Link href={item.href} onClick={() => { if (hasChildren) setOpenMenu((current) => current === item.label ? null : item.label); onNavigate?.(); }} className={`flex items-center gap-3 rounded-sm px-3 py-2.5 text-[13.5px] font-semibold transition-colors hover:bg-white/5 hover:text-white ${isActive ? "bg-white/10 text-white" : ""}`}>
            <span className="flex w-5 shrink-0 items-center justify-center"><Icon className={`h-[18px] w-[18px] text-white ${isActive ? "opacity-100" : "opacity-80"}`} /></span>
            {item.label}
            {hasChildren && <span className="ml-auto">{isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</span>}
          </Link>
          {hasChildren && isOpen && item.children.map((child) => { const ChildIcon = child.icon; return <Link key={`${child.href}-${child.label}`} href={child.href} onClick={onNavigate} className={`ml-8 flex items-center gap-2 rounded-sm px-3 py-2 text-[12.5px] font-semibold transition-colors hover:bg-white/5 hover:text-white ${active === child.href ? "bg-white/10 text-white" : "text-white/60"}`}><ChildIcon className="h-4 w-4 shrink-0 opacity-80" />{child.label}</Link>; })}
        </div>;
      })}
    </nav>
  );
}

export function AdminShell({ title, active = "/admin/dashboard", action, children }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [admin, setAdmin] = useState(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setMobileNavOpen(false);
      }
    };

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [mobileNavOpen]);

  useEffect(() => {
    const syncAdmin = () => {
      try {
        const raw = window.sessionStorage.getItem("admin-auth");
        const nextAdmin = raw ? JSON.parse(raw) : null;
        if (nextAdmin?.token) {
          setAdmin(nextAdmin.user || null);
          setReady(true);
          return;
        }
      } catch (_error) {
        // Fall back to cookie-backed auth below.
      }

      const token = readStoredAuthToken(ADMIN_AUTH_STORAGE_KEY);
      if (token) {
        const payload = decodeJwtPayload(token);
        setAdmin(
          payload
            ? {
                email: payload.email,
                name: payload.name,
                role: payload.role || "admin",
              }
            : null
        );
        setReady(true);
        if (!payload) {
          router.replace("/admin");
        }
        return;
      }

      setAdmin(null);
      setReady(true);
      router.replace("/admin");
    };

    syncAdmin();
  }, [router]);

  const adminLabel = useMemo(() => admin?.name || admin?.email || "Admin", [admin]);

  const handleLogout = () => {
    window.sessionStorage.removeItem("admin-auth");
    clearBrowserCookie(ADMIN_AUTH_COOKIE);
    router.replace("/admin");
  };

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center bg-tn-bg text-tn-muted">
        Loading admin session...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-tn-bg lg:flex">
      <aside className="hidden w-[224px] shrink-0 flex-col gap-1 bg-tn-blue-deep px-3 py-5 text-white/75 lg:sticky lg:top-0 lg:flex lg:h-screen">
        <Link href="/" className="flex items-center px-2 pb-6">
          <img src="/logo.png" alt="TownNeed" className="h-8 w-auto brightness-0 invert" />
        </Link>
        <NavLinks active={active} />
      </aside>

      {mobileNavOpen ? (
        <div className="fixed inset-0 z-[100] lg:hidden" role="dialog" aria-modal="true" aria-label="Admin navigation">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileNavOpen(false)} />
          <aside className="absolute left-0 top-0 flex h-full w-[260px] max-w-[80vw] flex-col gap-1 overflow-y-auto bg-tn-blue-deep px-3 py-5 text-white/75 shadow-[0_0_40px_rgba(0,0,0,0.35)]">
            <div className="mb-4 flex items-center justify-between px-2">
              <Link href="/" className="flex items-center" onClick={() => setMobileNavOpen(false)}>
                <img src="/logo.png" alt="TownNeed" className="h-8 w-auto brightness-0 invert" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close menu"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-white/80 transition-colors hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <NavLinks active={active} onNavigate={() => setMobileNavOpen(false)} />
          </aside>
        </div>
      ) : null}

      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-10 border-b border-tn-border bg-tn-surface">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-4 sm:px-7">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open menu"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] border border-tn-border text-tn-ink lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="min-w-0 truncate text-[19px] font-bold text-tn-blue-deep">{title}</h1>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="hidden rounded-full border border-tn-border bg-white px-3 py-2 text-[12.5px] font-semibold text-tn-muted sm:block">
                {adminLabel}
              </div>
              {action}
              <button type="button" onClick={handleLogout} className="tn-btn tn-btn-ghost py-2 text-[13px]">
                Logout
              </button>
            </div>
          </div>
        </div>
        <main className="px-4 pb-24 pt-6 sm:px-7">{children}</main>
      </div>
    </div>
  );
}
