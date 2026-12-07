"use client";

import { useEffect, useState } from "react";

export function AnimatedNumber({ value, duration = 900 }) {
  const target = Math.max(0, Number(value) || 0);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    let frameId;
    const startedAt = performance.now();

    const tick = (now) => {
      const progress = Math.min((now - startedAt) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCurrent(Math.round(target * eased));
      if (progress < 1) frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [target, duration]);

  return <>{current}</>;
}
