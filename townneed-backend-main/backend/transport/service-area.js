const MAX_RING_POINTS = 500;

function isCoordinate(point) {
  return Array.isArray(point) && point.length === 2 &&
    Number.isFinite(point[0]) && Math.abs(point[0]) <= 180 &&
    Number.isFinite(point[1]) && Math.abs(point[1]) <= 90;
}

function pointOnSegment([x, y], [ax, ay], [bx, by]) {
  if (ax === bx && ay === by) return x === ax && y === ay;
  const cross = (x - ax) * (by - ay) - (y - ay) * (bx - ax);
  return Math.abs(cross) < 1e-12 &&
    x >= Math.min(ax, bx) && x <= Math.max(ax, bx) &&
    y >= Math.min(ay, by) && y <= Math.max(ay, by);
}

function orientation([ax, ay], [bx, by], [cx, cy]) {
  return Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
}

function intersects(a, b, c, d) {
  return pointOnSegment(a, c, d) || pointOnSegment(b, c, d) ||
    pointOnSegment(c, a, b) || pointOnSegment(d, a, b) ||
    (orientation(a, b, c) * orientation(a, b, d) < 0 &&
      orientation(c, d, a) * orientation(c, d, b) < 0);
}

function isServiceBoundary(boundary) {
  if (boundary?.type !== "Polygon" || !Array.isArray(boundary.coordinates) || boundary.coordinates.length !== 1) return false;
  const [ring] = boundary.coordinates;
  if (!Array.isArray(ring) || ring.length < 4 || ring.length > MAX_RING_POINTS ||
      !ring.every(isCoordinate)) return false;

  const end = ring.length - 1;
  if (ring[0][0] !== ring[end][0] || ring[0][1] !== ring[end][1]) return false;
  if (new Set(ring.slice(0, end).map((point) => point.join(","))).size !== end) return false;

  let area = 0;
  for (let i = 0; i < end; i += 1) {
    area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    for (let j = i + 2; j < end; j += 1) {
      if (i === 0 && j === end - 1) continue;
      if (intersects(ring[i], ring[i + 1], ring[j], ring[j + 1])) return false;
    }
  }
  return Math.abs(area) > 1e-12;
}

function isInsideServiceBoundary(point, boundary) {
  if (!isCoordinate(point)) return false;
  const [x, y] = point;
  const [ring] = boundary.coordinates;
  let inside = false;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[i + 1];
    if (pointOnSegment(point, ring[i], ring[i + 1])) return true;
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) {
      inside = !inside;
    }
  }
  return inside;
}

module.exports = { isCoordinate, isServiceBoundary, isInsideServiceBoundary };
