export const SERVICE_CITY_COOKIE = "townneed-service-city";
export const SERVICE_CITY_CHANGED = "townneed:service-city-changed";

export function saveServiceCity(city) {
  document.cookie = `${SERVICE_CITY_COOKIE}=${encodeURIComponent(city)}; Path=/; Max-Age=${city ? 31536000 : 0}; SameSite=Lax`;
}

export function readServiceCity(cookies) {
  const prefix = `${SERVICE_CITY_COOKIE}=`;
  const value = cookies.split(";").map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(prefix));
  try {
    return value ? decodeURIComponent(value.slice(prefix.length)) : "";
  } catch {
    return "";
  }
}
