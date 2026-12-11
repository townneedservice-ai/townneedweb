const { prisma } = require("./prisma");

async function category(label, parentId = null, bookingType = "transport") {
  const existing = await prisma.category.findFirst({ where: { label, parentId } });
  if (existing) {
    return prisma.category.update({ where: { id: existing.id }, data: { bookingType } });
  }
  return prisma.category.create({ data: { label, parentId, bookingType, meta: "Local transport demo", icon: "car" } });
}

async function main() {
  const cityKey = "agar";
  const city = await prisma.city.findUniqueOrThrow({ where: { key: cityKey } });
  const parent = await category("Transport");
  const vehicles = [
    { label: "Auto Rickshaw", passengers: 3, loading: null, goods: false, start: 3000, perKm: 1000, minimum: 4000 },
    { label: "E-Rickshaw", passengers: 4, loading: null, goods: false, start: 2500, perKm: 900, minimum: 3500 },
    { label: "Cab", passengers: 4, loading: null, goods: false, start: 6000, perKm: 1500, minimum: 10000 },
    { label: "Loading Auto", passengers: null, loading: 700, goods: true, start: 4000, perKm: 1200, minimum: 5000 },
  ];
  const boundary = { type: "Polygon", coordinates: [[[75.95, 23.65], [76.25, 23.65], [76.25, 23.95], [75.95, 23.95], [75.95, 23.65]]] };
  await prisma.transportServiceArea.upsert({ where: { cityKey }, create: { cityKey, boundary, active: true }, update: { boundary, active: true } });

  const vendor = await prisma.vendor.upsert({ where: { name: "Agar Transport Demo Driver" }, create: {
    name: "Agar Transport Demo Driver", category: "Transport", subcategories: vehicles.map((item) => item.label), city: city.name,
    zone: city.name, rating: 5, jobs: 0, status: "online", distanceKm: 0, price: 0, badge: "Verified transport driver",
    mobileNumber: "9999999999", whatsappNumber: "9999999999", availabilityStatus: "available", transportVerification: "verified",
  }, update: { city: city.name, zone: city.name, mobileNumber: "9999999999", whatsappNumber: "9999999999", availabilityStatus: "available", transportVerification: "verified" } });

  for (const item of vehicles) {
    const subcategory = await category(item.label, parent.id);
    const type = await prisma.transportVehicleType.upsert({ where: { subcategoryId: subcategory.id }, create: {
      subcategoryId: subcategory.id, description: item.goods ? "Goods transport" : "Local passenger ride", passengerCapacity: item.passengers,
      loadingCapacityKg: item.loading, requiresGoods: item.goods, active: true,
    }, update: { description: item.goods ? "Goods transport" : "Local passenger ride", passengerCapacity: item.passengers, loadingCapacityKg: item.loading, requiresGoods: item.goods, active: true } });
    await prisma.transportCityVehicle.upsert({ where: { cityKey_vehicleTypeId: { cityKey, vehicleTypeId: type.id } }, create: { cityKey, vehicleTypeId: type.id, active: true }, update: { active: true } });
    await prisma.transportFareRule.upsert({ where: { cityKey_vehicleTypeId: { cityKey, vehicleTypeId: type.id } }, create: {
      cityKey, vehicleTypeId: type.id, startingMinor: item.start, perKmMinor: item.perKm, minimumMinor: item.minimum, helperMinor: item.goods ? 2000 : 0, otherCharges: [], currency: "INR", active: true,
    }, update: { startingMinor: item.start, perKmMinor: item.perKm, minimumMinor: item.minimum, helperMinor: item.goods ? 2000 : 0, otherCharges: [], currency: "INR", active: true } });
    await prisma.transportVehicle.upsert({ where: { registrationNumber: `AGAR-${type.id}-DEMO` }, create: {
      vendorId: vendor.id, vehicleTypeId: type.id, registrationNumber: `AGAR-${type.id}-DEMO`, passengerCapacity: item.passengers, loadingCapacityKg: item.loading, verification: "verified", active: true,
    }, update: { vendorId: vendor.id, vehicleTypeId: type.id, passengerCapacity: item.passengers, loadingCapacityKg: item.loading, verification: "verified", active: true } });
  }
  console.log("Local Agar transport demo data is ready.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
