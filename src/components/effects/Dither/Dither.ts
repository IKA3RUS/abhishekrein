import { wrapEffect } from "@react-three/postprocessing";
import { Effect } from "postprocessing";
import * as THREE from "three";

import ditherShader from "./shaders/dither.glsl?raw";

/**
 * Interface for dithering effect options
 */
interface DitherEffectOptions {
  time?: number;
  resolution?: THREE.Vector2;
  gridSize?: number;
  luminanceMethod?: number;
  invertColor?: boolean;
  pixelSizeRatio?: number;
  grayscaleOnly?: boolean;
  shade?: number;
  shadeColor?: THREE.ColorRepresentation;
  /** Least tint on any cloud in shaded mode */
  shadeFloor?: number;
  /** Extra tint on puffs denser than their surroundings in shaded mode */
  shadeContrast?: number;
  /**
   * Darkness behind the dither dots in shaded mode. 0 leaves them clear, for
   * drawing over other content.
   */
  shadow?: number;
}

/**
 * Implementation of the dithering effect
 * Applies a dithering pattern to the rendered scene
 */
class DitherEffect extends Effect {
  /**
   * Map of uniforms used by the shader
   */
  uniforms: Map<string, THREE.Uniform<number | THREE.Vector2 | THREE.Color>>;

  /**
   * Creates a new dithering effect instance
   * @param options - Configuration options for the effect
   */
  constructor({
    time = 0,
    resolution = new THREE.Vector2(1, 1),
    gridSize = 4.0,
    luminanceMethod = 0,
    invertColor = false,
    pixelSizeRatio = 1,
    grayscaleOnly = false,
    shade = 0,
    shadeColor = "#000000",
    shadeFloor = 0.25,
    shadeContrast = 3,
    shadow = 1,
  }: DitherEffectOptions = {}) {
    // Initialize uniforms with default values
    const uniforms = new Map<
      string,
      THREE.Uniform<number | THREE.Vector2 | THREE.Color>
    >([
      ["time", new THREE.Uniform(time)],
      ["resolution", new THREE.Uniform(resolution)],
      ["gridSize", new THREE.Uniform(gridSize)],
      ["luminanceMethod", new THREE.Uniform(luminanceMethod)],
      ["invertColor", new THREE.Uniform(invertColor ? 1 : 0)],
      ["ditheringEnabled", new THREE.Uniform(1)], // Enabled by default
      ["pixelSizeRatio", new THREE.Uniform(pixelSizeRatio)],
      ["grayscaleOnly", new THREE.Uniform(grayscaleOnly ? 1 : 0)],
      ["shade", new THREE.Uniform(shade)],
      ["shadeColor", new THREE.Uniform(new THREE.Color(shadeColor))],
      ["shadeFloor", new THREE.Uniform(shadeFloor)],
      ["shadeContrast", new THREE.Uniform(shadeContrast)],
      ["shadow", new THREE.Uniform(shadow)],
      ["soften", new THREE.Uniform(0)],
    ]);

    super("DitheringEffect", ditherShader, {
      // blendFunction: BlendFunction.SCREEN,
      uniforms,
    });

    this.uniforms = uniforms;
  }

  /**
   * Updates the effect parameters on each frame
   * @param renderer - The WebGL renderer
   * @param _inputBuffer - The input render target, unused
   * @param deltaTime - Time elapsed since the last frame
   */
  update(
    renderer: THREE.WebGLRenderer,
    _inputBuffer: THREE.WebGLRenderTarget,
    deltaTime: number,
  ): void {
    // Update time uniform
    const timeUniform = this.uniforms.get("time");
    if (timeUniform !== undefined && typeof timeUniform.value === "number") {
      timeUniform.value += deltaTime;
    }

    // Matches the output rather than the input, which may be rendered smaller
    const resolutionUniform = this.uniforms.get("resolution");
    if (
      resolutionUniform !== undefined &&
      resolutionUniform.value instanceof THREE.Vector2
    ) {
      renderer.getDrawingBufferSize(resolutionUniform.value);
    }
  }

  /**
   * Sets how strongly cloud is modelled in shaded mode.
   * @param shade - Strength of the tint.
   * @param soften - Radius in px over which the density is averaged
   */
  setModelling(shade: number, soften: number): void {
    const shadeUniform = this.uniforms.get("shade");
    const softenUniform = this.uniforms.get("soften");
    if (shadeUniform !== undefined) shadeUniform.value = shade;
    if (softenUniform !== undefined) softenUniform.value = soften;
  }

  /**
   * Sets the grid size for the dithering pattern
   * @param size - The grid size value
   */
  setGridSize(size: number): void {
    const gridSizeUniform = this.uniforms.get("gridSize");
    if (gridSizeUniform !== undefined) {
      gridSizeUniform.value = size;
    }
  }

  /**
   * Sets the pixel size ratio for the pixelation effect
   * @param ratio - The pixel size ratio
   */
  setPixelSizeRatio(ratio: number): void {
    const pixelSizeRatioUniform = this.uniforms.get("pixelSizeRatio");
    if (pixelSizeRatioUniform !== undefined) {
      pixelSizeRatioUniform.value = ratio;
    }
  }

  /**
   * Enables or disables grayscale-only mode
   * @param grayscaleOnly - Whether to use grayscale only
   */
  setGrayscaleOnly(grayscaleOnly: boolean): void {
    const grayscaleOnlyUniform = this.uniforms.get("grayscaleOnly");
    if (grayscaleOnlyUniform !== undefined) {
      grayscaleOnlyUniform.value = grayscaleOnly ? 1 : 0;
    }
  }
}

export { DitherEffect };
export const Dither = wrapEffect(DitherEffect);
