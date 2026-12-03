const bookingSlots = ["9-11 AM", "11-1 PM", "1-3 PM", "3-5 PM", "5-7 PM", "7-9 PM"];

const seedCatalog = [
  {
    label: "Plumbing",
    meta: "Leaks, taps, tank fitting",
    icon: "plumbing",
    image: "/categories/plumbing.png",
    subcategories: [
      { label: "Leak fixing", meta: "Pipe, sink and tap leaks", icon: "plumbing" },
      { label: "Tap repair", meta: "Mixer, faucet and shower work", icon: "plumbing" },
      { label: "Tank fitting", meta: "Overhead and sump tank installs", icon: "plumbing" },
    ],
  },
  {
    label: "Electrical",
    meta: "Wiring, switches, fans",
    icon: "electrical",
    image: "/categories/electrical.png",
    subcategories: [
      { label: "Wiring", meta: "New wiring and rewiring", icon: "electrical" },
      { label: "Switch repair", meta: "Sockets, boards and circuits", icon: "electrical" },
      { label: "Fan installation", meta: "Ceiling and wall fan fitting", icon: "electrical" },
    ],
  },
  {
    label: "Home cleaning",
    meta: "Deep clean, bathroom, kitchen",
    icon: "cleaning",
    image: "/categories/cleaning.png",
    subcategories: [
      { label: "Deep cleaning", meta: "Full apartment deep clean", icon: "cleaning" },
      { label: "Bathroom cleaning", meta: "Scrub, disinfect and descale", icon: "cleaning" },
      { label: "Kitchen cleaning", meta: "Grease removal and wipe down", icon: "cleaning" },
    ],
  },
  {
    label: "AC repair & service",
    meta: "Gas fill, service, install",
    icon: "ac",
    image: "/categories/ac.png",
    subcategories: [
      { label: "AC service", meta: "Routine maintenance and cleaning", icon: "ac" },
      { label: "Gas refill", meta: "Cooling gas top-up", icon: "ac" },
      { label: "AC installation", meta: "Split and window AC fitting", icon: "ac" },
    ],
  },
  {
    label: "Carpentry",
    meta: "Furniture, doors, fittings",
    icon: "carpentry",
    image: "/categories/carpentry.png",
    subcategories: [
      { label: "Furniture repair", meta: "Tables, chairs and wardrobes", icon: "carpentry" },
      { label: "Door fitting", meta: "Door alignment and hardware", icon: "carpentry" },
      { label: "Shelf installation", meta: "Wall shelves and storage", icon: "carpentry" },
    ],
  },
  {
    label: "Pest control",
    meta: "Cockroach, termite, rodent",
    icon: "pest",
    image: "/categories/pest.png",
    subcategories: [
      { label: "Cockroach control", meta: "Kitchen and bathroom treatment", icon: "pest" },
      { label: "Termite treatment", meta: "Wood and wall protection", icon: "pest" },
      { label: "Rodent control", meta: "Rat-proofing and baiting", icon: "pest" },
    ],
  },
  {
    label: "Appliance repair",
    meta: "Washing machine, fridge, TV",
    icon: "appliance",
    image: "/categories/appliance.png",
    subcategories: [
      { label: "Washing machine repair", meta: "Spin, drain and drum issues", icon: "appliance" },
      { label: "Fridge repair", meta: "Cooling, compressor and gas", icon: "appliance" },
      { label: "TV repair", meta: "Display, sound and power faults", icon: "appliance" },
    ],
  },
  {
    label: "Painting",
    meta: "Rooms, touch-up, waterproof",
    icon: "painting",
    image: "/categories/painting.png",
    subcategories: [
      { label: "Interior painting", meta: "Walls, ceilings and trims", icon: "painting" },
      { label: "Touch-up painting", meta: "Small patch and repaint work", icon: "painting" },
      { label: "Waterproof coating", meta: "Leak protection and sealing", icon: "painting" },
    ],
  },
];

const seedCategories = seedCatalog.map(({ subcategories, ...category }) => category);
const seedSubcategories = seedCatalog.flatMap((category) =>
  category.subcategories.map((subcategory) => ({
    ...subcategory,
    parentLabel: category.label,
  }))
);

const legacyCategoryAliases = {
  "AC repair": "AC repair & service",
  "AC repair, Appliance": "Appliance repair",
};

const seedVendors = [
  {
    name: "Suresh Cool Care",
    category: "AC repair & service",
    subcategories: ["AC service", "Gas refill"],
    zone: "Gachibowli",
    rating: 4.7,
    jobs: 52,
    status: "online",
    distanceKm: 0.9,
    price: 349,
    badge: "SC",
  },
  {
    name: "Reliable FixIt Services",
    category: "Appliance repair",
    subcategories: ["Fridge repair", "Washing machine repair"],
    zone: "Kondapur",
    rating: 4.9,
    jobs: 78,
    status: "online",
    distanceKm: 1.8,
    price: 399,
    badge: "RF",
  },
  {
    name: "ArctiCool Technicians",
    category: "AC repair & service",
    subcategories: ["AC service"],
    zone: "Madhapur",
    rating: 4.8,
    jobs: 91,
    status: "busy",
    distanceKm: 3.2,
    price: 399,
    badge: "AC",
  },
  {
    name: "HomeCool Experts",
    category: "AC repair & service",
    subcategories: ["AC installation"],
    zone: "Nallagandla",
    rating: 4.6,
    jobs: 40,
    status: "online",
    distanceKm: 4.5,
    price: 449,
    badge: "HC",
  },
  {
    name: "Venkat Technical Works",
    category: "Electrical",
    subcategories: ["Fan installation"],
    zone: "Kondapur",
    rating: 4.5,
    jobs: 34,
    status: "busy",
    distanceKm: 2.4,
    price: 399,
    badge: "VT",
  },
  {
    name: "Lakshmi Facility Services",
    category: "Home cleaning",
    subcategories: ["Deep cleaning", "Kitchen cleaning"],
    zone: "Madhapur",
    rating: 4.8,
    jobs: 104,
    status: "online",
    distanceKm: 3.7,
    price: 499,
    badge: "LF",
  },
];

function normalizeCatalogLabel(label) {
  return legacyCategoryAliases[String(label || "").trim()] || String(label || "").trim();
}

async function ensureCatalogTree(prisma) {
  const existing = await prisma.category.findMany({
    orderBy: [{ parentId: "asc" }, { id: "asc" }],
  });

  const byParent = new Map();
  for (const row of existing) {
    const key = row.parentId == null ? "root" : String(row.parentId);
    if (!byParent.has(key)) {
      byParent.set(key, []);
    }
    byParent.get(key).push(row);
  }

  const topLevelRows = byParent.get("root") || [];
  const topLevelByLabel = new Map(topLevelRows.map((row) => [normalizeCatalogLabel(row.label), row]));

  for (const category of seedCategories) {
    const existingCategory = topLevelByLabel.get(category.label);

    if (existingCategory) {
      if (
        existingCategory.label !== category.label ||
        existingCategory.meta !== category.meta ||
        existingCategory.icon !== category.icon ||
        (!existingCategory.image && category.image)
      ) {
        await prisma.category.update({
          where: { id: existingCategory.id },
          data: {
            label: category.label,
            meta: category.meta,
            icon: category.icon,
            image: existingCategory.image || category.image || null,
          },
        });
      }
      continue;
    }

    const alias = topLevelRows.find((row) => normalizeCatalogLabel(row.label) === category.label);
    if (alias) {
      await prisma.category.update({
        where: { id: alias.id },
        data: {
          label: category.label,
          meta: category.meta,
          icon: category.icon,
          image: alias.image || category.image || null,
        },
      });
      topLevelByLabel.set(category.label, alias);
      continue;
    }

    const created = await prisma.category.create({
      data: {
        label: category.label,
        meta: category.meta,
        icon: category.icon,
        image: category.image || null,
        parentId: null,
      },
    });

    topLevelByLabel.set(category.label, created);
  }

  const refreshed = await prisma.category.findMany({
    where: { parentId: null },
    orderBy: { id: "asc" },
  });
  const refreshedByLabel = new Map(refreshed.map((row) => [row.label, row]));

  for (const category of seedCategories) {
    const parent = refreshedByLabel.get(category.label);
    if (!parent) {
      continue;
    }

    const children = await prisma.category.findMany({
      where: { parentId: parent.id },
      orderBy: { id: "asc" },
    });
    const childrenByLabel = new Map(children.map((row) => [normalizeCatalogLabel(row.label), row]));

    for (const subcategory of seedSubcategories.filter((item) => item.parentLabel === category.label)) {
      const existingChild = childrenByLabel.get(subcategory.label);
      if (existingChild) {
        if (
          existingChild.label !== subcategory.label ||
          existingChild.meta !== subcategory.meta ||
          existingChild.icon !== subcategory.icon
        ) {
          await prisma.category.update({
            where: { id: existingChild.id },
            data: {
              label: subcategory.label,
              meta: subcategory.meta,
              icon: subcategory.icon,
              parentId: parent.id,
            },
          });
        }
        continue;
      }

      await prisma.category.create({
        data: {
          label: subcategory.label,
          meta: subcategory.meta,
          icon: subcategory.icon,
          parentId: parent.id,
        },
      });
    }
  }
}

async function ensureCategoryTreeSchema(prisma) {
  await prisma.$executeRawUnsafe('ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "parentId" INTEGER;');
  await prisma.$executeRawUnsafe('ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "image" TEXT;');
  await prisma.$executeRawUnsafe(`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Category_label_key'
      ) THEN
        ALTER TABLE "Category" DROP CONSTRAINT "Category_label_key";
      END IF;
    END
    $$;
  `);
  await prisma.$executeRawUnsafe('DROP INDEX IF EXISTS "Category_parentId_label_key";');
  await prisma.$executeRawUnsafe('CREATE UNIQUE INDEX IF NOT EXISTS "Category_root_label_key" ON "Category" ("label") WHERE "parentId" IS NULL;');
  await prisma.$executeRawUnsafe(
    'CREATE UNIQUE INDEX IF NOT EXISTS "Category_parentId_label_key" ON "Category" ("parentId", "label") WHERE "parentId" IS NOT NULL;'
  );
  await prisma.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS "Category_parentId_idx" ON "Category" ("parentId");');
  await prisma.$executeRawUnsafe(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Category_parentId_fkey'
      ) THEN
        ALTER TABLE "Category"
        ADD CONSTRAINT "Category_parentId_fkey"
        FOREIGN KEY ("parentId") REFERENCES "Category"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
      END IF;
    END
    $$;
  `);
}

async function ensureVendorSchema(prisma) {
  await prisma.$executeRawUnsafe(
    'ALTER TABLE "Vendor" ADD COLUMN IF NOT EXISTS "subcategories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];'
  );
  await prisma.$executeRawUnsafe(
    'ALTER TABLE "Vendor" ADD COLUMN IF NOT EXISTS "image" TEXT;'
  );
}

const seedBookings = [
  {
    bookingId: "BK-48219",
    reference: "#TN-48219",
    service: "AC Repair & Service",
    customerName: "Priya Menon",
    address: "Flat 402, Sri Sai Residency",
    locality: "Kondapur",
    contactNumber: "+91 98xxxxxx21",
    description: "AC not cooling",
    slot: "4-6 PM",
    date: "2026-07-17",
    status: "unassigned",
    urgency: "urgent",
    vendorId: null,
    vendorName: null,
    createdAt: new Date("2026-07-17T08:30:00.000Z"),
  },
  {
    bookingId: "BK-48220",
    reference: "#TN-48220",
    service: "Plumbing",
    customerName: "Arjun Rao",
    address: "12, Green Valley",
    locality: "Gachibowli",
    contactNumber: "+91 97xxxxxx18",
    description: "Kitchen sink leak",
    slot: "9-11 AM",
    date: "2026-07-18",
    status: "unassigned",
    urgency: "normal",
    vendorId: null,
    vendorName: null,
    createdAt: new Date("2026-07-17T09:10:00.000Z"),
  },
  {
    bookingId: "BK-48213",
    reference: "#TN-48213",
    service: "AC Repair & Service",
    customerName: "Rohit Verma",
    address: "Hitech Residency",
    locality: "Gachibowli",
    contactNumber: "+91 99xxxxxx11",
    description: "Gas refill + service",
    slot: "11 AM-1 PM",
    date: "2026-07-17",
    status: "assigned",
    urgency: "normal",
    vendorId: null,
    vendorName: "Suresh Cool Care",
    createdAt: new Date("2026-07-17T07:15:00.000Z"),
  },
  {
    bookingId: "BK-48210",
    reference: "#TN-48210",
    service: "Electrical",
    customerName: "Kavya Reddy",
    address: "Vertex Heights",
    locality: "Kondapur",
    contactNumber: "+91 98xxxxxx74",
    description: "Fan installation",
    slot: "3-5 PM",
    date: "2026-07-17",
    status: "assigned",
    urgency: "normal",
    vendorId: null,
    vendorName: "Venkat Technical Works",
    createdAt: new Date("2026-07-17T06:50:00.000Z"),
  },
  {
    bookingId: "BK-48198",
    reference: "#TN-48198",
    service: "Pest control",
    customerName: "Sanjay Gupta",
    address: "Palm Grove",
    locality: "Madhapur",
    contactNumber: "+91 97xxxxxx09",
    description: "Cockroach treatment",
    slot: "On site",
    date: "2026-07-17",
    status: "in_progress",
    urgency: "normal",
    vendorId: null,
    vendorName: "ArctiCool Technicians",
    createdAt: new Date("2026-07-17T05:45:00.000Z"),
  },
  {
    bookingId: "BK-48180",
    reference: "#TN-48180",
    service: "Appliance repair",
    customerName: "Meena Iyer",
    address: "Lake View Enclave",
    locality: "Gachibowli",
    contactNumber: "+91 98xxxxxx66",
    description: "Fridge not cooling",
    slot: "Completed",
    date: "2026-07-17",
    status: "completed",
    urgency: "normal",
    vendorId: null,
    vendorName: "Reliable FixIt Services",
    createdAt: new Date("2026-07-17T04:40:00.000Z"),
  },
  {
    bookingId: "BK-48176",
    reference: "#TN-48176",
    service: "Carpentry",
    customerName: "Vikram Shah",
    address: "Meadow Apartments",
    locality: "Kondapur",
    contactNumber: "+91 99xxxxxx43",
    description: "Wardrobe hinge fix",
    slot: "Completed",
    date: "2026-07-17",
    status: "completed",
    urgency: "normal",
    vendorId: null,
    vendorName: "Venkat Technical Works",
    createdAt: new Date("2026-07-17T04:05:00.000Z"),
  },
];

function formatBookingSeed(seed) {
  return seed;
}

function normalizeBookingStatus(status) {
  return String(status || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function toBoardCard(booking) {
  const status = normalizeBookingStatus(booking.status);

  return {
    id: booking.reference,
    service: booking.service,
    serviceName: booking.serviceName || null,
    customer: booking.customerName,
    city: booking.city || null,
    zone: booking.locality,
    address: booking.address || null,
    status,
    urgency: String(booking.urgency || "").toLowerCase() === "urgent" ? "Urgent" : "Normal",
    time: status === "completed" ? "Completed" : `${booking.date}, ${booking.slot}`,
    distance: "TBD",
    vendor: booking.vendorName || null,
    note: booking.description || null,
  };
}

function toVendorRow(vendor) {
  return {
    id: vendor.id,
    name: vendor.name,
    category: vendor.category,
    subcategories: vendor.subcategories || [],
    city: vendor.city || null,
    zone: vendor.zone,
    rating: typeof vendor.rating === "number" ? vendor.rating.toFixed(1) : vendor.rating,
    jobs: vendor.jobs,
    status: vendor.status === "busy" ? "On a job" : "Online",
    statusTone: vendor.status === "busy" ? "busy" : "on",
    badge: vendor.badge || "VN",
    image: vendor.image || null,
    price: vendor.price || 0,
    distanceKm: vendor.distanceKm || 0,
  };
}

function buildStats(bookings, vendors) {
  const counts = bookings.reduce(
    (acc, booking) => {
      const status = normalizeBookingStatus(booking.status);
      acc.total += 1;
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    },
    { total: 0, unassigned: 0, assigned: 0, in_progress: 0, completed: 0, canceled: 0 }
  );

  const onlineVendors = vendors.filter((vendor) => vendor.status === "online").length;
  const busyVendors = vendors.filter((vendor) => vendor.status === "busy").length;

  return {
    counts,
    stats: [
      { value: String(counts.unassigned), label: "Unassigned bookings", tone: "warn" },
      { value: String(counts.assigned), label: "Assigned, not started" },
      { value: String(counts.in_progress), label: "In progress" },
      { value: String(counts.completed), label: "Completed today", tone: "good" },
      { value: String(onlineVendors), label: "Vendors online now", tone: "good" },
      { value: String(busyVendors), label: "Vendors on a job", tone: "warn" },
    ],
  };
}

async function seedDatabase(prisma) {
  await ensureCatalogTree(prisma);

  const [vendorCount, bookingCount] = await Promise.all([prisma.vendor.count(), prisma.booking.count()]);

  if (vendorCount === 0) {
    await prisma.vendor.createMany({
      data: seedVendors,
    });
  }

  if (bookingCount === 0) {
    await prisma.booking.createMany({
      data: seedBookings.map(formatBookingSeed),
    });
  }
}

module.exports = {
  bookingSlots,
  buildStats,
  formatBookingSeed,
  ensureCategoryTreeSchema,
  seedBookings,
  seedCategories,
  seedDatabase,
  seedSubcategories,
  seedVendors,
  ensureVendorSchema,
  normalizeBookingStatus,
  toBoardCard,
  toVendorRow,
};
