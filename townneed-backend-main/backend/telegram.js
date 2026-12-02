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

module.exports = {
  isTelegramConfigured,
  buildBookingNotificationMessage,
  sendBookingTelegramNotification,
};
