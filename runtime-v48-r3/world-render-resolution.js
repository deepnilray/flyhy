import { WebGLView as BaseWebGLView } from './visual-L7ZALETR.js';

// WORLD-01: Give deliberately selected Low quality a bounded sharpness floor
// on small viewports. Preserve the original renderer, terrain, camera, and
// adaptive Auto path. Three.js setPixelRatio resizes its drawing buffer itself.
export function explicitLowResolutionFloor(width, height, deviceDpr, software) {
  const densityCap = software ? 0.60 : 0.72;
  const areaCap = software ? 180000 : 240000;
  const pixelArea = Math.max(1, width) * Math.max(1, height);
  return Math.min(deviceDpr || 1, densityCap, Math.sqrt(areaCap / pixelArea));
}

export class WebGLView extends BaseWebGLView {
  resize() {
    super.resize();
    if (this.settings.quality !== 'low' || !this.interactiveLite) return;
    const floor = explicitLowResolutionFloor(innerWidth, innerHeight, devicePixelRatio, this.software);
    if (floor > this.renderer.getPixelRatio()) this.renderer.setPixelRatio(floor);
  }
}
