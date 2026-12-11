// Detect a closed, light-colored rectangular border within a user-selected area.
// Coordinates are in the sampled image and returned normalized to that image.
export function detectFrame(image) {
  const {data, width, height} = image;
  if (width < 30 || height < 30) return null;
  const white = new Uint8Array(width * height);
  let count = 0;
  for (let i = 0, p = 0; i < white.length; i++, p += 4) {
    const r = data[p], g = data[p + 1], b = data[p + 2];
    if (data[p + 3] >= 240 && Math.min(r, g, b) >= 180 && Math.max(r, g, b) - Math.min(r, g, b) <= 45) {
      white[i] = 1;
      count++;
    }
  }
  if (count < Math.min(width, height) * 2) return null;
  const peaks = (vertical, slope) => {
    const span = vertical ? height : width;
    const extent = vertical ? width : height;
    const padding = Math.ceil(span * 0.36) + 4;
    const votes = new Uint16Array(extent + padding * 2);
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        if (!white[i]) continue;
        const along = vertical ? y : x;
        const across = vertical ? x : y;
        votes[Math.round(across - slope * along) + padding]++;
      }
    }
    const candidates = [];
    for (let i = 2; i < votes.length - 2; i++) {
      const local = votes[i - 2] + votes[i - 1] + votes[i] + votes[i + 1] + votes[i + 2];
      if (local < span * 1.7 || votes[i] < votes[i - 1] || votes[i] < votes[i + 1]) continue;
      candidates.push({intercept: i - padding, strength: local / (span * 5)});
    }
    candidates.sort((a, b) => b.strength - a.strength);
    const selected = [];
    for (const candidate of candidates) {
      if (selected.every(item => Math.abs(item.intercept - candidate.intercept) > 5)) selected.push(candidate);
      if (selected.length === 12) break;
    }
    return selected;
  };
  let best = null;
  for (let step = -7; step <= 7; step++) {
    const horizontalSlope = step * .025;
    const verticalSlope = -horizontalSlope;
    const horizontal = peaks(false, horizontalSlope);
    const vertical = peaks(true, verticalSlope);
    for (let h1 = 0; h1 < horizontal.length; h1++) {
      for (let h2 = h1 + 1; h2 < horizontal.length; h2++) {
        const top = Math.min(horizontal[h1].intercept, horizontal[h2].intercept);
        const bottom = Math.max(horizontal[h1].intercept, horizontal[h2].intercept);
        if (bottom - top < height * .4) continue;
        for (let v1 = 0; v1 < vertical.length; v1++) {
          for (let v2 = v1 + 1; v2 < vertical.length; v2++) {
            const left = Math.min(vertical[v1].intercept, vertical[v2].intercept);
            const right = Math.max(vertical[v1].intercept, vertical[v2].intercept);
            if (right - left < width * .4) continue;
            const intersection = (h, v) => {
              const x = (v + verticalSlope * h) / (1 - verticalSlope * horizontalSlope);
              return {x, y: h + horizontalSlope * x};
            };
            const corners = [intersection(top, left), intersection(top, right), intersection(bottom, right), intersection(bottom, left)];
            if (corners.some(p => p.x < -2 || p.x > width + 2 || p.y < -2 || p.y > height + 2)) continue;
            const area = (right - left) * (bottom - top) / (width * height);
            if (area < .25 || area > .98) continue;
            const strength = (horizontal[h1].strength + horizontal[h2].strength + vertical[v1].strength + vertical[v2].strength) / 4;
            const score = strength * Math.sqrt(area);
            if (!best || score > best.score) best = {corners, score, area};
          }
        }
      }
    }
  }
  if (!best || best.score < .27) return null;
  for (let edge = 0; edge < 4; edge++) {
    const start = best.corners[edge];
    const end = best.corners[(edge + 1) % 4];
    let hits = 0;
    const samples = Math.max(1, Math.round(Math.hypot(end.x - start.x, end.y - start.y)));
    for (let i = 0; i <= samples; i++) {
      const x = Math.round(start.x + (end.x - start.x) * i / samples);
      const y = Math.round(start.y + (end.y - start.y) * i / samples);
      let found = false;
      for (let dy = -3; dy <= 3 && !found; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const px = x + dx, py = y + dy;
          if (px >= 0 && px < width && py >= 0 && py < height && white[py * width + px]) {
            found = true;
            break;
          }
        }
      }
      if (found) hits++;
    }
    if (hits / (samples + 1) < .72) return null;
  }
  return best.corners.map(point => ({x: Math.max(0, Math.min(1, point.x / width)), y: Math.max(0, Math.min(1, point.y / height))}));
}
