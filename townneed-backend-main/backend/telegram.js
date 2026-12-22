function isTelegramConfigured() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

function telegramApiUrl(method) {
  return `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`;
}

async function sendTelegramMessage(chatId, text, replyMarkup) {
  if (!process.env.TELEGRAM_BOT_TOKEN || !chatId) return { status: "NOT_CONFIGURED" };
  const response = await fetch(telegramApiUrl("sendMessage"), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, reply_markup: replyMarkup }),
    signal: AbortSignal.timeout(8000),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) throw new Error(payload?.description || `Telegram API responded with status ${response.status}`);
  return { status: "SENT", messageId: payload.result?.message_id };
}

function mapLink(point) {
  return Array.isArray(point) && point.length >= 2
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${point[1]},${point[0]}`)}` : null;
}

function buildDriverRideRequestMessage(booking, driverName, attempt) {
  const trip = booking.trip || {};
  const fare = booking.fare || {};
  const amount = Number.isFinite(Number(fare.totalMinor)) ? `₹${(Number(fare.totalMinor) / 100).toFixed(2)}` : "-";
  const pickup = trip.pickupLabel || trip.pickupAddress || "Pickup location confirmed";
  const drop = trip.dropLabel || trip.dropAddress || "Drop location confirmed";
  return [
    "🚖 TOWNNEED TRANSPORT", "", "🔔 NEW RIDE REQUEST", "",
    `Hello ${driverName || "Driver"}, a new ride request is waiting for your response.`, "",
    `Booking ID: #${String(booking.id).slice(-8).toUpperCase()}`,
    `Vehicle: ${trip.vehicleName || "Transport"}`,
    `Pickup: ${pickup}`,
    `Drop: ${drop}`,
    `Fare: ${amount} · Cash`,
    `Response deadline: ${attempt.responseDeadline ? new Date(attempt.responseDeadline).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "-"}`,
    "", "Please accept or decline this ride using the buttons below.", "Thank you for partnering with TownNeed.",
  ].join("\n");
}

async function sendDriverRideRequest(booking, driver, attempt) {
  const pickupUrl = mapLink(booking.trip?.pickup);
  const dropUrl = mapLink(booking.trip?.drop);
  const replyMarkup = { inline_keyboard: [
    [{ text: "✅ Accept Ride", callback_data: `tn_accept:${attempt.id}` }, { text: "❌ Decline Ride", callback_data: `tn_decline:${attempt.id}` }],
    [{ text: "📍 View Pickup", url: pickupUrl || "https://maps.google.com" }, { text: "🏁 View Drop", url: dropUrl || "https://maps.google.com" }],
  ] };
  return sendTelegramMessage(driver.telegramConnection.chatId, buildDriverRideRequestMessage(booking, driver.name, attempt), replyMarkup);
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
  sendDriverRideRequest,
  buildDriverRideRequestMessage,
  sendTelegramMessage,
};
