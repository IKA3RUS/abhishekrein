// Dithering shader. Applies an ordered dither to the rendered scene.
// Original dithering pattern: https://www.shadertoy.com/view/ltSSzW
uniform float ditheringEnabled;
uniform vec2 resolution;
uniform float gridSize;
uniform float luminanceMethod;
uniform float invertColor;
uniform float pixelSizeRatio;
uniform float grayscaleOnly;
uniform float shade;
uniform vec3 shadeColor;
uniform float shadeFloor;
uniform float shadeContrast;
uniform float shadow;
uniform float soften;

/**
 * Ordered dithering matrix lookup
 * Returns true if the pixel should be colored based on its position in the dither matrix
 * @param brightness - Normalized brightness value (0.0 to 1.0)
 * @param pos - Pixel position in screen space
 * @return boolean - Whether the pixel should be colored or not
 */
bool getValue(float brightness, vec2 pos) {
  // Early return for extreme values
  if (brightness > 16.0 / 17.0) return false;
  if (brightness < 1.0 / 17.0) return true;

  // Calculate position in 4x4 dither matrix
  vec2 pixel = floor(mod(pos.xy / gridSize, 4.0));
  int x = int(pixel.x);
  int y = int(pixel.y);

  // 4x4 Bayer matrix threshold map
  // Efficiently determine the threshold based on x,y position
  if (x == 0) {
    if (y == 0) return brightness < 16.0 / 17.0;
    if (y == 1) return brightness < 5.0 / 17.0;
    if (y == 2) return brightness < 13.0 / 17.0;
    return brightness < 1.0 / 17.0; // y == 3
  }
  else if (x == 1) {
    if (y == 0) return brightness < 8.0 / 17.0;
    if (y == 1) return brightness < 12.0 / 17.0;
    if (y == 2) return brightness < 4.0 / 17.0;
    return brightness < 9.0 / 17.0; // y == 3
  }
  else if (x == 2) {
    if (y == 0) return brightness < 14.0 / 17.0;
    if (y == 1) return brightness < 2.0 / 17.0;
    if (y == 2) return brightness < 15.0 / 17.0;
    return brightness < 3.0 / 17.0; // y == 3
  }
  else { // x == 3
    if (y == 0) return brightness < 6.0 / 17.0;
    if (y == 1) return brightness < 10.0 / 17.0;
    if (y == 2) return brightness < 7.0 / 17.0;
    return brightness < 11.0 / 17.0; // y == 3
  }
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 fragCoord = uv * resolution;
  vec3 baseColor;

  // Apply pixelation effect based on grid size and ratio
  float pixelSize = gridSize * pixelSizeRatio;
  // Samples each block at its centre, which is a texel centre when the input
  // is rendered at 1 / pixelSize of the output
  vec2 pixelatedUV = (floor(fragCoord / pixelSize) + 0.5) * pixelSize / resolution;
  baseColor = texture2D(inputBuffer, pixelatedUV).rgb;

  // Shaded mode dithers on coverage, then tints thick cloud towards shadeColor.
  // Clouds are drawn white and lights (sun, horizon) pure blue, so the red
  // channel carries cloud density alone. Every output is a valid premultiplied
  // colour, so HDR displays render it the same as everything else.
  if (shade > 0.0) {
    float coverage = texture2D(inputBuffer, pixelatedUV).a;
    if (getValue(coverage * 3.0, fragCoord)) {
      outputColor = vec4(0.0, 0.0, 0.0, coverage * shadow);
      return;
    }

    // Any cloud gets a tint of at least shadeFloor, deeper with density. Puffs
    // denser than their surroundings are pushed darker by shadeContrast, so
    // each one reads as a shape whether it's in the thin upper layer or the
    // dense bank below.
    float cloud = smoothstep(0.0, 0.05, baseColor.r);
    vec2 spread = vec2(20.0) / resolution;
    float surroundings = (
      texture2D(inputBuffer, pixelatedUV + vec2(spread.x, 0.0)).r +
      texture2D(inputBuffer, pixelatedUV - vec2(spread.x, 0.0)).r +
      texture2D(inputBuffer, pixelatedUV + vec2(0.0, spread.y)).r +
      texture2D(inputBuffer, pixelatedUV - vec2(0.0, spread.y)).r
    ) / 4.0;
    // Soften to averages the density over two rings and melting single puffs
    // into larger forms.
    float density = baseColor.r;
    if (soften > 0.0) {
      for (int i = 0; i < 8; i++) {
        float angle = float(i) * 0.785398;
        vec2 ray = vec2(cos(angle), sin(angle)) * soften / resolution;
        density += texture2D(inputBuffer, pixelatedUV + ray).r;
        density += texture2D(inputBuffer, pixelatedUV + ray * 0.5).r;
      }
      density /= 17.0;
    }
    float depth = clamp(
      smoothstep(0.1, 0.9, density) + (baseColor.r - surroundings) * shadeContrast,
      0.0,
      1.0
    );
    // Fade back to white along the bottom so the hero meets the page cleanly
    float amount = cloud * mix(shadeFloor, 1.0, depth) * smoothstep(0.05, 0.3, uv.y) * shade;
    outputColor = vec4(mix(vec3(1.0), shadeColor, amount), 1.0);
    return;
  }

  // Calculate luminance for each pixel (original implementation)
  float luminance = dot(baseColor, vec3(1.,1.,1.));

  // Apply grayscale if enabled
  if (grayscaleOnly > 0.0) {
    baseColor = vec3(luminance);
  }

  // Apply dither pattern based on pixel position and luminance
  bool dithered = getValue(luminance, fragCoord);

  // Create dithered version of the pixel
  vec3 ditherColor = dithered ? vec3(0.0) : baseColor;

  // Apply dither only to the specific pixelated UV coordinate
  vec2 currentPixel = floor(fragCoord / pixelSize);
  vec2 originalPixel = floor(uv * resolution / pixelSize);

  baseColor = (currentPixel == originalPixel) ? ditherColor : baseColor;

  // Invert color if requested
  if (invertColor > 0.0) {
    baseColor = 1.0 - baseColor;
  }

  // Output final color preserving alpha
  outputColor = vec4(baseColor, inputColor.a);
}
