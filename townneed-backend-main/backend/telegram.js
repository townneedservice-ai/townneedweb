function isTelegramConfigured() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

function buildBookingNotificationMessage(booking) {
  const location = booking.address ? `${booking.address}, ${booking.locality}` : booking.locality;

  return `🔔 New TownNeed Booking

📋 Booking ID: ${booking.bookingId}
🔧 Service: ${booking.serviceName || booking.service}
👤 Customer: ${booking.customerName}
📞 Mobile: ${booking.contactNumber}
📍 Location: ${location}
📅 Date: ${booking.date}
⏰ Time: ${booking.slot}
📝 Requirement: ${booking.description || "-"}

Please open the Admin Panel to assign a vendor.`;
}

// Never throws — booking creation must succeed regardless of Telegram's availability.
// Returns the resulting telegramStatus so the caller can reflect it without a second query.
async function sendBookingTelegramNotification(prisma, booking) {
  if (booking.telegramStatus === "SENT") {
    return { status: "SENT" };
  }

  if (!isTelegramConfigured()) {
    console.warn(
      `[telegram] TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID not configured — skipping notification for booking ${booking.bookingId}`
    );
    return { status: booking.telegramStatus };
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  const text = buildBookingNotificationMessage(booking);

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(8000),
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok || !payload?.ok) {
      throw new Error(payload?.description || `Telegram API responded with status ${response.status}`);
    }

    await prisma.booking.update({ where: { id: booking.id }, data: { telegramStatus: "SENT" } });
    return { status: "SENT" };
  } catch (error) {
    console.error(`[telegram] Failed to send notification for booking ${booking.bookingId}:`, error.message);

    try {
      await prisma.booking.update({ where: { id: booking.id }, data: { telegramStatus: "FAILED" } });
    } catch (updateError) {
      console.error(`[telegram] Failed to record FAILED status for booking ${booking.bookingId}:`, updateError.message);
    }

    return { status: "FAILED" };
  }
}

function buildTransportBookingNotificationMessage(booking, options = {}) {
  const trip = booking.trip || {};
  const fare = booking.fare || {};
  const bookingReference = booking.reference || booking.bookingId || (() => {
    const digits = String(booking.id || "").replace(/\D/g, "");
    return `#TN-${digits.slice(-5).padStart(5, "0")}`;
  })();
  const locationText = (label, address, landmark, point) => {
    const coordinates = Array.isArray(point) && point.length >= 2
      ? `${Number(point[1]).toFixed(6)}, ${Number(point[0]).toFixed(6)}`
      : "-";
    const fullAddress = [address, landmark].filter(Boolean).join(", ") || coordinates;
    return `${label || "-"}\n${fullAddress}`;
  };
  const amount = Number.isFinite(Number(fare.totalMinor))
    ? `${fare.currency || "INR"} ${(Number(fare.totalMinor) / 100).toFixed(2)}`
    : "-";
  const distance = Number.isFinite(Number(fare.distanceMinor))
    ? `${(Number(fare.distanceMinor) / 1000).toFixed(2)} km`
    : "-";
  const status = options.status || "Booking Requested";

  return [
    "New TownNeed Transport Booking",
    `Booking ID: ${bookingReference}`,
    `Customer: ${booking.customerName || "-"}`,
    `Mobile: ${booking.customerMobile || "-"}`,
    `City: ${booking.cityKey || "-"}`,
    `Vehicle: ${trip.vehicleName || `Vehicle ${booking.vehicleTypeId}`}`,
    `Pickup:\n${locationText(trip.pickupLabel, trip.pickupAddress, trip.pickupLandmark, trip.pickup)}`,
    `Drop:\n${locationText(trip.dropLabel, trip.dropAddress, trip.dropLandmark, trip.drop)}`,
    `Distance: ${distance}`,
    `Fare: ${amount}`,
    `Status: ${status}`,
    ...(options.reason ? [`Cancellation reason: ${options.reason}`] : []),
    status === "Booking Cancelled"
      ? "The customer cancelled this transport booking."
      : "Please open the Transport Management panel to assign a driver.",
  ].join("\n");
}

// Transport bookings use a separate Prisma model, so they do not have the
// normal booking telegramStatus field. Notification failure must never fail a
// successfully-created transport booking.
async function sendTransportBookingTelegramNotification(booking, options = {}) {
  if (!isTelegramConfigured()) {
    console.warn("[telegram] transport notification skipped: bot is not configured");
    return { status: "NOT_CONFIGURED" };
  }

  try {
    const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: process.env.TELEGRAM_CHAT_ID,
        text: buildTransportBookingNotificationMessage(booking, options),
      }),
      signal: AbortSignal.timeout(8000),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.ok) {
      throw new Error(payload?.description || `Telegram API responded with status ${response.status}`);
    }
    return { status: "SENT" };
  } catch (error) {
    console.error(`[telegram] Failed to send transport notification for booking ${booking.id}:`, error.message);
    return { status: "FAILED" };
  }
}

module.exports = {
  isTelegramConfigured,
  buildBookingNotificationMessage,
  sendBookingTelegramNotification,
  buildTransportBookingNotificationMessage,
  sendTransportBookingTelegramNotification,
};
