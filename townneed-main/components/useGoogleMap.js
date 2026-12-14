"use client";

import { useEffect, useState } from "react";
import { apiJson } from "@/lib/api";

let googleMapsPromise;

function loadGoogleMaps() {
  if (window.google?.maps?.Map) return Promise.resolve(window.google.maps);
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!key) return Promise.reject(new Error("The browser Google Maps key is missing."));
  if (!googleMapsPromise) {
    googleMapsPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const callback = "townNeedGoogleMapsReady";
      function finish(error) {
        clearTimeout(timer);
        delete window[callback];
        if (error) {
          script.remove();
          reject(error);
        } else resolve(window.google.maps);
      }
      const timer = setTimeout(() => finish(new Error("Google Maps timed out.")), 15000);
      window[callback] = () => finish();
        script.src = "https://maps.googleapis.com/maps/api/js?" + new URLSearchParams({ key, v: "weekly", libraries: "places", loading: "async", callback });
      script.async = true;
      script.onerror = () => finish(new Error("Google Maps could not be loaded."));
      document.head.appendChild(script);
    }).catch((failure) => {
      googleMapsPromise = null;
      throw failure;
    });
  }
  return googleMapsPromise;
}

// Shared loader for Places (New) consumers that need autocomplete without
// duplicating the Google Maps script or creating a second global callback.
export function loadGoogleMapsApi() {
  return loadGoogleMaps();
}

export function useGoogleMap(container) {
  const [context, setContext] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let instance;
    const authFailure = window.gm_authFailure;
    const handleAuthFailure = () => {
      authFailure?.();
      if (active) setError("Google Maps authorization failed. Check the browser key and allowed referrers.");
    };
    window.gm_authFailure = handleAuthFailure;
    // Defer once so React Strict Mode can cancel its initial development mount.
    const start = setTimeout(async () => {
      try {
        if (!process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) throw new Error("The browser Google Maps key is missing.");
        await apiJson("/api/v1/transport/map-load", { method: "POST" });
        if (!active) return;
        const maps = await loadGoogleMaps();
        if (!active) return;
        instance = new maps.Map(container.current, {
          center: { lat: 22, lng: 79 }, zoom: 5, gestureHandling: "cooperative",
          mapTypeControl: false, streetViewControl: false, fullscreenControl: false,
        });
        setContext({ maps, instance });
      } catch (failure) {
        if (active) setError(failure.message);
      }
    }, 0);

    return () => {
      active = false;
      clearTimeout(start);
      if (instance) window.google?.maps?.event.clearInstanceListeners(instance);
      if (window.gm_authFailure === handleAuthFailure) window.gm_authFailure = authFailure;
    };
  }, [container]);

  return { context, error };
}

export function googlePoint([lng, lat]) {
  return { lat, lng };
}
