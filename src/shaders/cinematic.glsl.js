export const CinematicShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: null },
    uTime: { value: 0 },
    uFlareStrength: { value: 0.35 },
    uExposure: { value: 1.05 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;

    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uFlareStrength;
    uniform float uExposure;

    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    vec3 acesFilm(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;

      // Subtle IMAX anamorphic horizontal lens streak off blazing highlights
      if (uFlareStrength > 0.001) {
        vec3 streak = vec3(0.0);
        float texelX = 1.0 / max(uResolution.x, 1.0);
        for (int i = -6; i <= 6; i++) {
          float fi = float(i);
          float offset = fi * texelX * 14.0;
          vec2 uvS = vec2(clamp(vUv.x + offset, 0.0, 1.0), vUv.y);
          vec3 s = texture2D(tDiffuse, uvS).rgb;
          float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
          float bright = max(lum - 0.85, 0.0);
          float w = exp(-abs(fi) * 0.42);
          streak += s * (bright / max(lum, 0.001)) * w;
        }
        // Subtle warm-cyan optical lens tint
        col += streak * vec3(1.0, 0.88, 0.72) * (0.042 * uFlareStrength);
      }

      // Exposure & ACES Filmic tone mapping
      col *= uExposure;
      col = acesFilm(col);

      // Slight warm-shadow / crisp-highlight cinema contrast
      col = pow(col, vec3(1.0 / 2.2));

      // Gentle optical vignette to frame the monumental scale
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * 0.48;
      col *= clamp(vig, 0.65, 1.0);

      // Ultra-fine 70mm film grain
      float grain = (hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0) - 0.5) * 0.014;
      col += grain;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `
};
