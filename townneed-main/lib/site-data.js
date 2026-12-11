export const customerNav = [
  { href: "/services", label: "Browse services" },
  { href: "/#how", label: "How it works" },
  { href: "/#trust", label: "Why TownNeed" },
];

export const categories = [
  { label: "Plumbing", meta: "Leaks, taps, tank fitting", icon: "plumbing" },
  { label: "Electrical", meta: "Wiring, switches, fans", icon: "electrical" },
  { label: "Home cleaning", meta: "Deep clean, bathroom, kitchen", icon: "cleaning" },
  { label: "AC repair & service", meta: "Gas fill, service, install", icon: "ac" },
  { label: "Carpentry", meta: "Furniture, doors, fittings", icon: "carpentry" },
  { label: "Pest control", meta: "Cockroach, termite, rodent", icon: "pest" },
  { label: "Appliance repair", meta: "Washing machine, fridge, TV", icon: "appliance" },
  { label: "Painting", meta: "Rooms, touch-up, waterproof", icon: "painting" },
];

export const categoryImages = {
  Plumbing: "/categories/plumbing-premium.png",
  Electrical: "/categories/electrical-premium.png",
  "Home cleaning": "/categories/cleaning.png",
  "AC repair & service": "/categories/ac-premium.png",
  Carpentry: "/categories/carpentry.png",
  "Pest control": "/categories/pest-premium.png",
  "Appliance repair": "/categories/appliance-premium.png",
  "Event Management": "/categories/event-premium.png",
  "Event Services": "/categories/event-premium.png",
  Transport: "/categories/transport-lineup.png",
  "Transport Services": "/categories/transport-lineup.png",
  Painting: "/categories/painting.png",
  "Water & Utility Services": "/categories/watertanker.png",
};

export const subcategories = [
  { parentLabel: "Plumbing", label: "Leak fixing", meta: "Pipe, sink and tap leaks", icon: "plumbing" },
  { parentLabel: "Plumbing", label: "Tap repair", meta: "Mixer, faucet and shower work", icon: "plumbing" },
  { parentLabel: "Plumbing", label: "Tank fitting", meta: "Overhead and sump tank installs", icon: "plumbing" },
  { parentLabel: "Electrical", label: "Wiring", meta: "New wiring and rewiring", icon: "electrical" },
  { parentLabel: "Electrical", label: "Switch repair", meta: "Sockets, boards and circuits", icon: "electrical" },
  { parentLabel: "Electrical", label: "Fan installation", meta: "Ceiling and wall fan fitting", icon: "electrical" },
  { parentLabel: "Home cleaning", label: "Deep cleaning", meta: "Full apartment deep clean", icon: "cleaning" },
  { parentLabel: "Home cleaning", label: "Bathroom cleaning", meta: "Scrub, disinfect and descale", icon: "cleaning" },
  { parentLabel: "Home cleaning", label: "Kitchen cleaning", meta: "Grease removal and wipe down", icon: "cleaning" },
  { parentLabel: "AC repair & service", label: "AC service", meta: "Routine maintenance and cleaning", icon: "ac" },
  { parentLabel: "AC repair & service", label: "Gas refill", meta: "Cooling gas top-up", icon: "ac" },
  { parentLabel: "AC repair & service", label: "AC installation", meta: "Split and window AC fitting", icon: "ac" },
  { parentLabel: "Carpentry", label: "Furniture repair", meta: "Tables, chairs and wardrobes", icon: "carpentry" },
  { parentLabel: "Carpentry", label: "Door fitting", meta: "Door alignment and hardware", icon: "carpentry" },
  { parentLabel: "Carpentry", label: "Shelf installation", meta: "Wall shelves and storage", icon: "carpentry" },
  { parentLabel: "Pest control", label: "Cockroach control", meta: "Kitchen and bathroom treatment", icon: "pest" },
  { parentLabel: "Pest control", label: "Termite treatment", meta: "Wood and wall protection", icon: "pest" },
  { parentLabel: "Pest control", label: "Rodent control", meta: "Rat-proofing and baiting", icon: "pest" },
  { parentLabel: "Appliance repair", label: "Washing machine repair", meta: "Spin, drain and drum issues", icon: "appliance" },
  { parentLabel: "Appliance repair", label: "Fridge repair", meta: "Cooling, compressor and gas", icon: "appliance" },
  { parentLabel: "Appliance repair", label: "TV repair", meta: "Display, sound and power faults", icon: "appliance" },
  { parentLabel: "Painting", label: "Interior painting", meta: "Walls, ceilings and trims", icon: "painting" },
  { parentLabel: "Painting", label: "Touch-up painting", meta: "Small patch and repaint work", icon: "painting" },
  { parentLabel: "Painting", label: "Waterproof coating", meta: "Leak protection and sealing", icon: "painting" },
];

export const GENERIC_ISSUE_PLACEHOLDER = "e.g. Tell us about the issue or service you need";

// Keys are normalized with normalizePlaceholderKey() before lookup, so casing,
// punctuation ("&" vs "and") and spacing differences all resolve to the same entry.
export const servicePlaceholderMap = {
  "ac repair and service": "e.g. AC not cooling, water leaking, making noise",
  "ac service": "e.g. AC not cooling, needs regular service",
  "gas refill": "e.g. AC gas refill needed, not cooling properly",
  "ac installation": "e.g. Need new AC installation, mounting required",
  repair: "e.g. AC not cooling, water leaking, making noise",

  plumbing: "e.g. Water leakage, tap not working, pipe blockage",
  "leak fixing": "e.g. Water leakage, tap not working, pipe blockage",
  "tap repair": "e.g. Tap not working, water leakage from tap",
  "tank fitting": "e.g. Need new tank installation, tank fitting issue",

  electrical: "e.g. Fan not working, switch damaged, power issue",
  wiring: "e.g. New wiring needed, wiring fault, short circuit",
  "switch repair": "e.g. Switch damaged, socket not working",
  "fan installation": "e.g. Fan not working, need new fan installation",

  "tv installation": "e.g. Need wall mounting, TV installation, bracket setup",
  "tv repair": "e.g. TV not turning on, display issue, sound not working",
  tv: "e.g. TV not turning on, display issue, sound not working",

  "washing machine service": "e.g. Washing machine not starting, water leakage, unusual noise",
  "washing machine repair": "e.g. Washing machine not starting, water leakage, unusual noise",
  "washing machine": "e.g. Washing machine not starting, water leakage, unusual noise",

  "refrigerator service": "e.g. Fridge not cooling, excessive ice, unusual noise",
  "fridge repair": "e.g. Fridge not cooling, excessive ice, unusual noise",
  refrigerator: "e.g. Fridge not cooling, excessive ice, unusual noise",
  fridge: "e.g. Fridge not cooling, excessive ice, unusual noise",

  "microwave oven service": "e.g. Microwave not heating, sparking, unusual noise",
  microwave: "e.g. Microwave not heating, sparking, unusual noise",

  "dishwasher service": "e.g. Dishwasher not draining, not cleaning properly, water leakage",
  dishwasher: "e.g. Dishwasher not draining, not cleaning properly, water leakage",

  "dryer service": "e.g. Dryer not heating, making noise, not starting",
  dryer: "e.g. Dryer not heating, making noise, not starting",

  "appliance repair": "e.g. Appliance not working, unusual noise, needs repair",
  "appliance services": "e.g. Appliance not working, unusual noise, needs repair",

  "water and utility services": "e.g. Need water tanker, water supply issue, urgent delivery",

  "home cleaning": "e.g. Deep cleaning required, kitchen cleaning, bathroom cleaning",
  "deep cleaning": "e.g. Deep cleaning required, dust and stains removal",
  "full home cleaning": "e.g. Full home deep cleaning required",
  "bathroom cleaning": "e.g. Bathroom cleaning, tile and drain cleaning",
  "kitchen cleaning": "e.g. Kitchen cleaning, grease and stain removal",

  carpentry: "e.g. Furniture repair, door fitting, shelf installation",
  "furniture repair": "e.g. Furniture broken, needs repair",
  "door fitting": "e.g. Door not closing properly, needs fitting",
  "shelf installation": "e.g. Need shelf installation, wall mounting",

  painting: "e.g. Wall paint peeling, need touch-up, waterproofing required",
  "interior painting": "e.g. Interior wall paint needed",
  "touch up painting": "e.g. Small patch or touch-up paint needed",
  "waterproof coating": "e.g. Leak protection, waterproofing needed",

  "pest control": "e.g. Cockroach problem, termite issue, mosquito infestation",
  "cockroach control": "e.g. Cockroach problem in kitchen or bathroom",
  cockroach: "e.g. Cockroach problem in kitchen or bathroom",
  "termite treatment": "e.g. Termite issue, wood damage",
  termite: "e.g. Termite issue, wood damage",
  "rodent control": "e.g. Rat or rodent problem",
  rodent: "e.g. Rat or rodent problem",
  "general pest control": "e.g. General pest control needed",

  "event services": "e.g. Need decoration, DJ, dhol, entry setup for an event",
  "travel and tour": "e.g. Need a tour package, transportation, hotel booking",
};

function normalizePlaceholderKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function matchServicePlaceholder(value) {
  const key = normalizePlaceholderKey(value);
  if (!key || key === "other") return null;
  return servicePlaceholderMap[key] || null;
}

export const trustPoints = [
  {
    title: "ID-Verified Vendors",
    meta: "Every professional is background-verified before accepting any job.",
    tag: "01",
    icon: "shield",
  },
  {
    title: "Human-Assigned Service",
    meta: "A real support executive assigns the nearest available service provider.",
    tag: "02",
    icon: "team",
  },
  {
    title: "Pay After Service",
    meta: "Pay only after the work is completed to your satisfaction.",
    tag: "03",
    icon: "wallet",
  },
  {
    title: "Free Revisit Guarantee",
    meta: "Not satisfied? We'll arrange another visit at no extra cost.",
    tag: "04",
    icon: "refresh",
  },
];

export const serviceProviders = [
  {
    name: "Reliable FixIt Services",
    rating: "4.9",
    jobs: 312,
    zone: "Kondapur",
    distance: "1.8 km",
    status: "Available now",
    price: "Rs 399",
    mrp: "Rs 499",
    badge: "RF",
  },
  {
    name: "Suresh Cool Care",
    rating: "4.7",
    jobs: 198,
    zone: "Gachibowli",
    distance: "0.9 km",
    status: "Available now",
    price: "Rs 349",
    mrp: "Rs 449",
    badge: "SC",
    subcategories: ["AC service", "Gas refill"],
  },
  {
    name: "ArctiCool Technicians",
    rating: "4.8",
    jobs: 455,
    zone: "Madhapur",
    distance: "3.2 km",
    status: "Free in 40 min",
    price: "Rs 399",
    mrp: "Rs 499",
    badge: "AC",
    subcategories: ["AC installation", "AC service"],
    busy: true,
  },
  {
    name: "HomeCool Experts",
    rating: "4.6",
    jobs: 140,
    zone: "Nallagandla",
    distance: "4.5 km",
    status: "Available now",
    price: "Rs 449",
    mrp: "Rs 549",
    badge: "HC",
    subcategories: ["AC service"],
  },
  {
    name: "Venkat Technical Works",
    rating: "4.5",
    jobs: 87,
    zone: "Kondapur",
    distance: "2.4 km",
    status: "Free in 1 hr 15 min",
    price: "Rs 399",
    mrp: "Rs 499",
    badge: "VT",
    subcategories: ["Fan installation"],
    busy: true,
  },
];

export const bookingSteps = ["Details", "Schedule", "Review"];

export const bookingSlots = ["9-11 AM", "11-1 PM", "1-3 PM", "3-5 PM", "5-7 PM", "7-9 PM"];

export const adminStats = [
  { value: "7", label: "Unassigned bookings", tone: "warn" },
  { value: "12", label: "Assigned, not started" },
  { value: "5", label: "In progress" },
  { value: "34", label: "Completed today", tone: "good" },
  { value: "19", label: "Vendors online now", tone: "good" },
];

export const dispatchCards = [
  {
    id: "#TN-48219",
    service: "AC Repair & Service",
    customer: "Priya Menon",
    zone: "Kondapur",
    urgency: "Urgent",
    time: "Today, 4-6 PM",
    distance: "3.1 km",
  },
  {
    id: "#TN-48220",
    service: "Plumbing",
    customer: "Arjun Rao",
    zone: "Gachibowli",
    urgency: "Normal",
    time: "Tomorrow, 9-11 AM",
    distance: "0.8 km",
  },
  {
    id: "#TN-48221",
    service: "Home cleaning",
    customer: "Fatima Sheikh",
    zone: "Nallagandla",
    urgency: "Normal",
    time: "Tomorrow, 2-4 PM",
    distance: "4.4 km",
  },
];

export const assignedCards = [
  {
    id: "#TN-48213",
    service: "AC Repair & Service",
    customer: "Rohit Verma",
    zone: "Gachibowli",
    vendor: "Suresh Cool Care",
    time: "11 AM-1 PM",
  },
  {
    id: "#TN-48210",
    service: "Electrical",
    customer: "Kavya Reddy",
    zone: "Kondapur",
    vendor: "Ramesh K.",
    time: "3-5 PM",
  },
];

export const inProgressCards = [
  {
    id: "#TN-48198",
    service: "Pest control",
    customer: "Sanjay Gupta",
    zone: "Madhapur",
    note: "On site",
  },
];

export const completedCards = [
  {
    id: "#TN-48180",
    service: "Appliance repair",
    customer: "Meena Iyer",
    zone: "Gachibowli",
    note: "Rs 549 collected",
  },
  {
    id: "#TN-48176",
    service: "Carpentry",
    customer: "Vikram Shah",
    zone: "Kondapur",
    note: "Rs 899 collected",
  },
];

export const canceledCards = [
  {
    id: "#TN-48161",
    service: "Electrical",
    customer: "Ananya Das",
    zone: "Madhapur",
    note: "Customer canceled before dispatch",
  },
];

export const vendorRows = [
  {
    name: "Suresh Cool Care",
    category: "AC repair & service",
    zone: "Gachibowli",
    rating: "4.7",
    jobs: 52,
    status: "Online",
    statusTone: "on",
  },
  {
    name: "Reliable FixIt Services",
    category: "Appliance repair",
    zone: "Kondapur",
    rating: "4.9",
    jobs: 78,
    status: "Online",
    statusTone: "on",
  },
  {
    name: "ArctiCool Technicians",
    category: "AC repair & service",
    zone: "Madhapur",
    rating: "4.8",
    jobs: 91,
    status: "On a job",
    statusTone: "busy",
  },
  {
    name: "Ramesh K.",
    category: "Electrical",
    zone: "Kondapur",
    rating: "4.6",
    jobs: 63,
    status: "Online",
    statusTone: "on",
  },
  {
    name: "Lakshmi Facility Services",
    category: "Home cleaning",
    zone: "Madhapur",
    rating: "4.8",
    jobs: 104,
    status: "Online",
    statusTone: "on",
  },
  {
    name: "Vikram Shah",
    category: "Carpentry",
    zone: "Kondapur",
    rating: "4.5",
    jobs: 34,
    status: "Offline",
    statusTone: "off",
  },
];
