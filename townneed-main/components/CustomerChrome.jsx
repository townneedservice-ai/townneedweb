"use client";

import Link from "next/link";
import { FirstVisitCityPicker } from "@/components/FirstVisitCityPicker";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, Grid2x2, Home as HomeIcon, UserCircle } from "lucide-react";
import { customerNav } from "@/lib/site-data";
import { clearBrowserCookie, CUSTOMER_AUTH_COOKIE, CUSTOMER_AUTH_STORAGE_KEY, decodeJwtPayload, readStoredAuthToken } from "@/lib/session";

function NavLink({ href, label, active }) {
  return (
    <Link
      href={href}
      className={`font-semibold transition-colors hover:text-tn-blue-deep ${
        active ? "text-tn-blue-deep" : "text-tn-muted"
      }`}
    >
      {label}
    </Link>
  );
}

function MobileNavItem({ href, label, active, icon: Icon }) {
  return (
    <Link
      href={href}
      className={`flex min-w-[60px] flex-col items-center gap-1 px-2 py-1 text-[10.5px] font-semibold transition-colors ${
        active ? "text-tn-blue" : "text-tn-faint"
      }`}
    >
      <span
        className={`grid h-7 w-7 place-items-center rounded-full transition-colors ${
          active ? "bg-tn-blue-tint text-tn-blue-deep" : "bg-transparent text-tn-faint"
        }`}
      >
        <Icon className="h-[21px] w-[21px]" strokeWidth={2} />
      </span>
      {label}
    </Link>
  );
}

function ProfileIcon({ initials = "TN" }) {
  return (
    <div className="grid h-9 w-9 place-items-center rounded-full bg-tn-blue-tint font-mono text-[12px] font-bold text-tn-blue-deep">
      {initials}
    </div>
  );
}

export function CustomerChrome({ active = "home", children, showFooter = true }) {
  const router = useRouter();
  const menuRef = useRef(null);
  const [auth, setAuth] = useState(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const syncAuth = () => {
      try {
        const raw = window.sessionStorage.getItem("townneed-auth");
        if (raw) {
          setAuth(JSON.parse(raw));
          return;
        }
      } catch (_error) {
        // Fall back to cookie-backed auth below.
      }

      const token = readStoredAuthToken(CUSTOMER_AUTH_STORAGE_KEY);
      if (token) {
        const payload = decodeJwtPayload(token);
        setAuth(
          payload
            ? {
                token,
                user: {
                  id: payload.userId || null,
                  contactNumber: payload.contactNumber,
                  fullName: payload.fullName,
                  role: payload.role || "customer",
                },
              }
            : null
        );
        return;
      }

      setAuth(null);
    };

    syncAuth();

    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("storage", syncAuth);

    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("storage", syncAuth);
    };
  }, []);

  const user = auth?.user || null;
  const displayName = user?.fullName || user?.contactNumber || "Guest";
  const initials = user?.fullName
    ? user.fullName
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || "")
        .join("") || "TN"
    : user?.contactNumber
      ? user.contactNumber.slice(-2)
      : "TN";
  const showAuthControls = !user;

  const handleLogout = () => {
    window.sessionStorage.removeItem("townneed-auth");
    clearBrowserCookie(CUSTOMER_AUTH_COOKIE);
    setAuth(null);
    setOpen(false);
    router.push("/");
  };

  return (
    <div className="min-h-screen bg-tn-bg/50">
      <header className="sticky top-0 z-50 border-b border-tn-border/60 bg-tn-bg/80 backdrop-blur-lg transition-all duration-300">
        <div className="tn-container flex w-full items-center gap-2.5 py-2.5 max-[359px]:gap-1.5 sm:gap-4">
          <Link href="/" className="group flex shrink-0 items-center whitespace-nowrap">
            <img
              src="/logo.png"
              alt="TownNeed - Your Home. Our Service."
              className="h-9 w-auto transition-transform duration-300 group-hover:scale-[1.03] max-[359px]:h-8 sm:h-10"
            />
          </Link>

          <nav className="ml-auto hidden items-center gap-8 text-[14.5px] md:flex">
            {customerNav.map((item, index) => (
              <NavLink key={item.href} href={item.href} label={item.label} active={active === ["services", "how", "trust"][index]} />
            ))}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2.5 max-[359px]:gap-1.5 sm:gap-3 md:ml-0">
            <Link href="/bookings" className="tn-btn tn-btn-ghost hidden px-4 py-2.5 text-[13.5px] sm:inline-flex">
              My bookings
            </Link>
            <Link href="/support" className="tn-btn tn-btn-ghost hidden px-4 py-2.5 text-[13.5px] lg:inline-flex">
              Support
            </Link>
            <Link
              href="/services"
              className="tn-btn tn-btn-primary h-[50px] w-[118px] shrink-0 px-2 py-0 text-center text-[12.5px] leading-tight max-[359px]:h-[48px] max-[359px]:w-[104px] max-[359px]:text-[12px] sm:h-auto sm:w-auto sm:px-5 sm:py-2.5 sm:text-[13.5px] sm:leading-normal"
            >
              Book a service
            </Link>
            {showAuthControls ? (
              <Link href="/login" className="tn-btn tn-btn-ghost hidden px-4 py-2.5 text-[13.5px] sm:inline-flex">
                Login
              </Link>
            ) : null}
            {user ? (
              <div className="relative shrink-0" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setOpen((current) => !current)}
                  className="inline-flex items-center gap-2 rounded-full border border-tn-border/80 bg-white p-0.5 text-left shadow-sm transition-all duration-200 hover:border-tn-blue hover:bg-tn-blue-tint/20 hover:shadow md:ml-1 md:pr-2.5"
                  aria-haspopup="menu"
                  aria-expanded={open}
                  aria-label="Open profile menu"
                >
                  <ProfileIcon initials={initials} />
                  <span className="hidden text-[13px] font-semibold text-tn-ink md:inline-block">
                    Menu
                  </span>
                </button>

                {open ? (
                  <div
                    className="absolute right-0 top-[calc(100%+12px)] w-[280px] max-w-[calc(100vw-2rem)] origin-top-right overflow-hidden rounded-[20px] border border-tn-border bg-white shadow-[0_20px_50px_rgba(13,38,96,0.15)] animate-in fade-in slide-in-from-top-2 duration-200"
                    role="menu"
                  >
                    <div className="border-b border-tn-border bg-tn-bg/30 p-4">
                      <div className="flex items-center gap-3">
                        <ProfileIcon initials={initials} />
                        <div className="min-w-0">
                          <div className="truncate text-[14.5px] font-bold text-tn-ink">{displayName}</div>
                          <div className="truncate text-[12px] font-mono text-tn-muted">{user.contactNumber}</div>
                        </div>
                      </div>
                    </div>

                    <div className="p-2">
                      <Link
                        href="/bookings"
                        onClick={() => setOpen(false)}
                        className="flex items-center justify-between rounded-[12px] px-3.5 py-3 text-[14px] font-semibold text-tn-ink transition-colors hover:bg-tn-blue-tint/40"
                        role="menuitem"
                      >
                        <span>My bookings</span>
                        <span className="text-[12.5px] text-tn-blue font-bold">View</span>
                      </Link>

                      <button
                        type="button"
                        onClick={handleLogout}
                        className="mt-1 flex w-full items-center justify-between rounded-[12px] px-3.5 py-3 text-[14px] font-semibold text-red-600 transition-colors hover:bg-red-50"
                        role="menuitem"
                      >
                        <span>Logout</span>
                        <span className="text-[12px] text-red-500 font-medium">Sign out</span>
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <FirstVisitCityPicker />
      {children}

      {showFooter ? (
        <footer className="mt-20 border-t border-white/5 bg-tn-blue-deep py-16 pb-28 text-white/70 md:pb-12">
          <div className="tn-container">
            <div className="grid gap-10 pb-12 md:grid-cols-2 lg:grid-cols-4">
              <div className="lg:col-span-1">
                <Link href="/" className="flex items-center">
                  <img src="/logo.png" alt="TownNeed" className="h-8 w-auto brightness-0 invert" />
                </Link>
                <p className="mt-4 max-w-[28ch] text-[14px] leading-relaxed text-white/60">
                  Serving Singapore Township, One Booking at a Time.
                </p>
              </div>
              <div>
                <h5 className="mb-4 text-[13px] font-bold uppercase tracking-wider text-white">Services</h5>
                <ul className="space-y-2.5 text-[14px]">
                  <li><Link href="/services?category=Plumbing" className="transition-colors hover:text-white">Plumbing Services</Link></li>
                  <li><Link href="/services?category=Electrical" className="transition-colors hover:text-white">Electrical Repairs</Link></li>
                  <li><Link href="/services?category=Home%20cleaning" className="transition-colors hover:text-white">Deep Home Cleaning</Link></li>
                  <li><Link href="/services?category=AC%20repair%20%26%20service" className="transition-colors hover:text-white">AC Repair & Service</Link></li>
                </ul>
              </div>
              <div>
                <h5 className="mb-4 text-[13px] font-bold uppercase tracking-wider text-white">Company</h5>
                <ul className="space-y-2.5 text-[14px]">
                  <li><Link href="/about" className="transition-colors hover:text-white">About TownNeed</Link></li>
                  <li><a href="https://docs.google.com/forms/d/e/1FAIpQLSfsgk4OTr4dxg49funDQLI7rKlRt4i4a7VnD0TZaOhw08wWPQ/viewform?usp=sharing&ouid=106387310334150386125" target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-white">Become a Vendor</a></li>
                </ul>
              </div>
              <div>
                <h5 className="mb-4 text-[13px] font-bold uppercase tracking-wider text-white">Support</h5>
                <ul className="space-y-2.5 text-[14px]">
                  <li><Link href="/support" className="transition-colors hover:text-white">My Support Tickets</Link></li>
                  <li><Link href="/support/new" className="transition-colors hover:text-white">Raise a Ticket</Link></li>
                  <li><Link href="/help" className="transition-colors hover:text-white">Help Center</Link></li>
                  <li><Link href="/cancellation" className="transition-colors hover:text-white">Cancellations</Link></li>
                  <li><Link href="/contact" className="transition-colors hover:text-white">Contact Us</Link></li>
                </ul>
              </div>
            </div>
            <div className="flex flex-wrap justify-between gap-4 border-t border-white/10 pt-6 text-[13px] text-white/70">
              <span>&copy; {new Date().getFullYear()} TownNeed. All rights reserved.</span>
              <span>Serving Singapore Township, One Booking at a Time.</span>
            </div>
          </div>
        </footer>
      ) : null}

      <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-tn-border bg-white/95 backdrop-blur-md px-2 py-2 pb-[calc(8px+env(safe-area-inset-bottom))] md:hidden shadow-[0_-8px_30px_rgba(0,0,0,0.06)]">
        <div className="flex items-center justify-around">
          <MobileNavItem href="/" label="Home" active={active === "home"} icon={HomeIcon} />
          <MobileNavItem href="/services" label="Services" active={active === "services"} icon={Grid2x2} />
          <MobileNavItem href="/bookings" label="Bookings" active={active === "booking"} icon={CalendarCheck} />
          <MobileNavItem
            href={user ? "/bookings" : "/login"}
            label={user ? "Account" : "Login"}
            active={false}
            icon={UserCircle}
          />
        </div>
      </nav>
    </div>
  );
}
