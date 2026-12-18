#include <flutter/runtime_effect.glsl>

uniform float uSteps;
uniform float uSwap;
out vec4 fragColor;

void main() {
  vec2 p = FlutterFragCoord().xy - vec2(16.0, 28.0);
  float phase = p.x * 0.19 + p.y * 0.31;
  float wave = 0.0;
  for (int i = 0; i < 64; i++) {
    if (float(i) >= uSteps) break;
    wave = sin(phase + 0.73 * wave + float(i) * 0.37);
  }
  fragColor = vec4(1.0, 0.68 + 0.19 * wave, 0.62 + 0.13 * wave, 1.0);
  if (uSwap > 0.5) fragColor = fragColor.bgra;
}
