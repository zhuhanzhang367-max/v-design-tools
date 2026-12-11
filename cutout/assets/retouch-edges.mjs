const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function makeBinaryAlpha(context) {
  const {width, height} = context.canvas;
  const image = context.getImageData(0, 0, width, height);
  for (let i = 3; i < image.data.length; i += 4) {
    image.data[i] = image.data[i] >= 128 ? 255 : 0;
  }
  context.putImageData(image, 0, 0);
}

// Estimate coverage from the original colors on opposite sides of the mask.
export function refineEdges(context, original, region, {allowExpansion = true, snapToEdges = false} = {}) {
  const {width, height} = context.canvas;
  const radius = snapToEdges
    ? clamp(Math.round(Math.max(width, height) / 200), 5, 20)
    : region ? clamp(Math.round(Math.max(width, height) / 400), 3, 10)
    : clamp(Math.round(Math.max(width, height) / 500), 2, 8);
  const x = Math.max(0, (region?.x ?? 0) - radius);
  const y = Math.max(0, (region?.y ?? 0) - radius);
  const right = Math.min(width, region ? region.x + region.width + radius : width);
  const bottom = Math.min(height, region ? region.y + region.height + radius : height);
  const w = right - x;
  const h = bottom - y;
  const output = context.getImageData(x, y, w, h);
  const data = output.data;
  const source = new OffscreenCanvas(w, h).getContext('2d', {willReadFrequently: true});
  source.drawImage(original, x, y, w, h, 0, 0, w, h);
  const colors = source.getImageData(0, 0, w, h).data;
  const alpha = new Uint8Array(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[4 * i + 3];

  let changed = 0;
  const offsets = [1, w, w + 1, w - 1];
  for (let py = radius; py < h - radius; py++) {
    for (let px = radius; px < w - radius; px++) {
      const p = py * w + px;
      const a = alpha[p];
      const pixel = p * 4;
      if (colors[pixel + 3] < 250) continue;

      let normal = 0;
      let gradient = 0;
      for (const step of offsets) {
        const difference = alpha[p + step] - alpha[p - step];
        if (Math.abs(difference) > gradient) {
          normal = difference > 0 ? step : -step;
          gradient = Math.abs(difference);
        }
      }
      if (gradient < 12) continue;
      let front = -1;
      let back = -1;
      for (let distance = 1; distance <= radius; distance++) {
        // For brush cleanup, look beyond a thin leftover rim to the original
        // foreground/background colors rather than sampling that rim as foreground.
        if ((front < 0 || snapToEdges) && alpha[p + normal * distance] >= 245) front = (p + normal * distance) * 4;
        if ((back < 0 || snapToEdges) && alpha[p - normal * distance] <= 10) back = (p - normal * distance) * 4;
      }
      if (front < 0 || back < 0 || colors[front + 3] < 250 || colors[back + 3] < 250) continue;

      let contrast = 0;
      let projection = 0;
      for (let c = 0; c < 3; c++) {
        const delta = colors[front + c] - colors[back + c];
        contrast += delta * delta;
        projection += (colors[pixel + c] - colors[back + c]) * delta;
      }
      if (contrast < 36 ** 2) continue;
      const coverage = clamp(projection / contrast, 0, 1);
      let residual = 0;
      for (let c = 0; c < 3; c++) {
        const expected = colors[back + c] + coverage * (colors[front + c] - colors[back + c]);
        residual += (colors[pixel + c] - expected) ** 2;
      }
      if (residual > contrast * .045) continue;
      const strength = snapToEdges ? .95 : .75;
      const maxShift = snapToEdges ? 255 : 180;
      const estimated = Math.round(clamp(a + clamp((coverage * 255 - a) * strength, -maxShift, maxShift), 0, 255));
      // Manual retouch may soften an existing edge, but must never refill an erase.
      const next = allowExpansion ? estimated : Math.min(a, estimated);
      if (Math.abs(next - a) < 3) continue;
      if (!a) {
        for (let c = 0; c < 3; c++) data[pixel + c] = colors[pixel + c];
      }
      data[pixel + 3] = next;
      changed++;
    }
  }
  if (changed) context.putImageData(output, x, y);
  return changed;
}
