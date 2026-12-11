// Re-run small subjects at a higher effective resolution. Leave already large
// subjects alone, and keep every separated subject inside the detail crop.
export function chooseDetailRegion(pixels, width, height) {
  if (Math.max(width, height) < 640) return null;
  let left = width, top = height, right = -1, bottom = -1, core = 0;
  for (let y = 0, i = 3; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const alpha = pixels[i];
      if (alpha >= 192) core++;
      if (alpha < 16) continue;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
  }
  if (right < left || core < Math.max(32, width * height * .001)) return null;
  const padX = Math.max(24, Math.round((right - left + 1) * .14));
  const padY = Math.max(24, Math.round((bottom - top + 1) * .14));
  left = Math.max(0, left - padX); top = Math.max(0, top - padY);
  right = Math.min(width - 1, right + padX); bottom = Math.min(height - 1, bottom + padY);
  const region = {x:left, y:top, width:right - left + 1, height:bottom - top + 1};
  if (region.width * region.height > width * height * .68 || Math.max(region.width, region.height) < 96) return null;
  return region;
}

export function mergeDetailAlpha(pixels, width, height, detail, region) {
  if (detail.length !== region.width * region.height * 4) throw new Error('主体细节尺寸不匹配');
  let beforeCore = 0, afterCore = 0;
  for (let y = 0, p = 3; y < region.height; y++) {
    for (let x = 0; x < region.width; x++, p += 4) {
      if (pixels[((y + region.y) * width + x + region.x) * 4 + 3] >= 192) beforeCore++;
      if (detail[p] >= 192) afterCore++;
    }
  }
  // A zoomed model can mistake a close-up for background. Keep the first result
  // if the second pass loses the subject or suddenly includes most of the crop.
  if (afterCore < beforeCore * .4 || afterCore > beforeCore * 2.5) return false;
  const radius = Math.max(2, Math.min(8, Math.round(Math.max(width, height) / 300)));
  const count = region.width * region.height;
  const nearby = new Uint8Array(count);
  const expanded = new Uint8Array(count);
  for (let y = 0; y < region.height; y++) {
    for (let x = 0; x < region.width; x++) {
      let peak = 0;
      for (let dx = -radius; dx <= radius; dx++) {
        const px = x + dx;
        if (px >= 0 && px < region.width) peak = Math.max(peak, pixels[((y + region.y) * width + px + region.x) * 4 + 3]);
      }
      nearby[y * region.width + x] = peak;
    }
  }
  for (let y = 0; y < region.height; y++) {
    for (let x = 0; x < region.width; x++) {
      let peak = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const py = y + dy;
        if (py >= 0 && py < region.height) peak = Math.max(peak, nearby[py * region.width + x]);
      }
      expanded[y * region.width + x] = peak;
    }
  }
  for (let y = 0, p = 0; y < region.height; y++) {
    for (let x = 0; x < region.width; x++, p++) {
      const i = ((y + region.y) * width + x + region.x) * 4 + 3;
      const initial = pixels[i], refined = detail[p * 4 + 3];
      if (initial >= 245) continue; // Keep confident interiors and small accessories.
      if (initial >= 16) pixels[i] = Math.round(Math.max(initial * .8, initial * .3 + refined * .7));
      else if (expanded[p] >= 96 && refined >= 96) pixels[i] = Math.round(refined * .8);
    }
  }
  return true;
}
