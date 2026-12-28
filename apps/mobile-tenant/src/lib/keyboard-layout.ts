// React Native keyboard coordinates are window-relative. Account for secondary
// screens with headers, tab bars, safe areas and already-resized modal windows.
export function keyboardOverlap(top: number, height: number, keyboardTop: number): number {
  return Math.max(0, Math.min(height, top + height - keyboardTop));
}

export function focusScrollDelta(top: number, height: number, viewportHeight: number): number {
  const margin = 12;
  // Leave room for the next action when it fits, but prioritize the field.
  const spaceBelow = Math.max(0, Math.min(80, viewportHeight - height - margin));
  if (top < margin) return top - margin;
  return Math.max(0, top + height + spaceBelow - viewportHeight);
}
