export const BRUSH_STABILITY = .2;

export function stabilizePoint(previous, point) {
  return {
    x: previous.x + (point.x - previous.x) * (1 - BRUSH_STABILITY),
    y: previous.y + (point.y - previous.y) * (1 - BRUSH_STABILITY)
  };
}
