// Soften only inward: preserve fully transparent pixels and original colors.
// A small default avoids a hard binary silhouette without blurring the subject.
export function featherAlpha(context, amount = 1.5) {
  const radius = Math.max(0, Math.min(3, Number(amount) || 0));
  if (!radius) return;
  const {width, height} = context.canvas;
  const pixels = context.getImageData(0, 0, width, height);
  const mask = new OffscreenCanvas(width, height);
  const blurred = new OffscreenCanvas(width, height);
  const maskPixels = new ImageData(width, height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    maskPixels.data[i] = maskPixels.data[i + 1] = maskPixels.data[i + 2] = 255;
    maskPixels.data[i + 3] = pixels.data[i + 3];
  }
  mask.getContext('2d').putImageData(maskPixels, 0, 0);
  const blur = blurred.getContext('2d', {willReadFrequently:true});
  blur.filter = `blur(${radius}px)`;
  blur.drawImage(mask, 0, 0);
  const alpha = blur.getImageData(0, 0, width, height).data;
  for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = Math.min(pixels.data[i], alpha[i]);
  context.putImageData(pixels, 0, 0);
}
