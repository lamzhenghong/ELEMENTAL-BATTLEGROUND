export function canAnimatePreview(visible: boolean, pageVisible: boolean, reducedMotion: boolean) {
  return visible && pageVisible && !reducedMotion;
}

export function previewFrameInterval(width: number) {
  return width < 360 ? 1000 / 24 : 1000 / 30;
}
