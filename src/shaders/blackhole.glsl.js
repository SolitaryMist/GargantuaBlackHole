export const blackholeVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const blackholeFragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform vec2 uResolution;
  uniform float uTime;
  uniform vec3 uCameraPos;
  uniform mat3 uCameraBasis; // columns: right, up, forward
  uniform float uFovTan;
  uniform float uSpin;
  uniform float uDoppler;
  uniform float uGravity;
  uniform float uDiskIntensity;
  uniform int uMaxSteps;
  uniform sampler2D uNoiseTex;

  const float PI = 3.14159265359;
  const float RS = 1.0;

  // --- Ultra-fast hardware-filtered noise via tileable 256x256 DataTexture ---
  float fastNoise2D(vec2 p) {
    return texture2D(uNoiseTex, p * 0.0625).r;
  }

  float fastFbm2D(vec2 p) {
    float v = 0.0;
    float a = 0.54;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 3; i++) {
      v += a * fastNoise2D(p);
      p = rot * p * 2.08 + vec2(3.7, 1.9);
      a *= 0.48;
    }
    return v;
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 hash33(vec3 p3) {
    p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yxz + 33.33);
    return fract((p3.xxy + p3.yxx) * p3.zyx);
  }

  // --- Blackbody-inspired Gargantua plasma color ramp ---
  vec3 blackbodyPalette(float temp) {
    vec3 deepRed    = vec3(0.30, 0.042, 0.010);
    vec3 burntOrg   = vec3(0.95, 0.27,  0.045);
    vec3 moltenGold = vec3(1.00, 0.66,  0.23);
    vec3 creamWhite = vec3(1.00, 0.93,  0.78);
    vec3 hotBlueWht = vec3(0.92, 0.96,  1.00);

    vec3 col = mix(deepRed, burntOrg, smoothstep(0.0, 0.34, temp));
    col = mix(col, moltenGold, smoothstep(0.28, 0.70, temp));
    col = mix(col, creamWhite, smoothstep(0.66, 1.12, temp));
    col = mix(col, hotBlueWht, smoothstep(1.10, 1.62, temp));
    return col;
  }

  // --- Gravitationally-Lensed Deep Cosmos (fast, crisp) ---
  vec3 sampleCosmos(vec3 dir) {
    vec3 d = normalize(dir);
    vec3 col = vec3(0.0018, 0.0025, 0.0046);

    // Tilted Galactic Plane
    vec3 gAxis = normalize(vec3(0.34, 0.84, -0.42));
    vec3 gRight = normalize(cross(vec3(0.0, 1.0, 0.0), gAxis));
    vec3 gFwd = cross(gAxis, gRight);
    float gLat = dot(d, gAxis);
    float gLon = atan(dot(d, gFwd), dot(d, gRight));

    float band = exp(-gLat * gLat * 14.0);
    if (band > 0.005) {
      vec2 mwUv = vec2(gLon * 0.45, gLat * 1.8);
      float neb1 = fastFbm2D(mwUv * 2.4 + vec2(1.3, 2.7));
      float neb2 = fastFbm2D(mwUv * 5.2 - vec2(2.1, 0.9));
      float dustLane = smoothstep(0.36, 0.72, fastFbm2D(mwUv * 4.0 + vec2(0.4, 3.1)));

      float core = exp(-pow(gLon - 0.7, 2.0) * 0.8) * exp(-gLat * gLat * 24.0);
      vec3 mwWarm = vec3(0.26, 0.17, 0.10) * (0.45 + 0.9 * neb1);
      vec3 mwCool = vec3(0.06, 0.10, 0.20) * (0.4 + 0.9 * neb2);
      vec3 mw = mix(mwCool, mwWarm, smoothstep(0.25, 0.78, neb1)) * band;
      mw += vec3(0.38, 0.25, 0.14) * core * neb1;
      mw *= (1.0 - 0.65 * dustLane * exp(-gLat * gLat * 45.0));
      col += mw * 0.45;
    }

    // Two crisp starfield layers (pinpoint O/B/A/G/K stars)
    for (int layer = 0; layer < 2; layer++) {
      float scale = (layer == 0) ? 140.0 : 285.0;
      vec3 p = d * scale;
      vec3 cell = floor(p);
      vec3 f = fract(p) - 0.5;
      vec3 rnd = hash33(cell + float(layer) * 71.3);

      float threshold = (layer == 0) ? 0.962 : 0.974;
      if (rnd.x > threshold) {
        vec3 offset = (rnd - 0.5) * 0.66;
        float dist2 = dot(f - offset, f - offset);
        float mag = (rnd.x - threshold) / (1.0 - threshold);
        float radius = mix(0.048, 0.115, mag);
        float star = exp(-dist2 / (radius * radius * 0.26));

        vec3 starCol = mix(
          vec3(0.72, 0.84, 1.00),
          mix(vec3(1.0, 0.98, 0.95), vec3(1.0, 0.76, 0.52), smoothstep(0.45, 1.0, rnd.y)),
          smoothstep(0.0, 0.55, rnd.y)
        );
        float twinkle = 0.88 + 0.12 * sin(uTime * (1.2 + rnd.z * 2.8) + rnd.y * 40.0);
        float boost = (layer == 0) ? 1.65 : 0.90;
        col += starCol * star * (0.28 + 1.65 * mag * mag) * boost * twinkle;
      }
    }

    return col;
  }

  // --- Volumetric Accretion Disk Sampling (Texture-Accelerated) ---
  void sampleDisk(
    vec3 pos,
    vec3 rayDir,
    float r,
    out vec3 emission,
    out float opticalDensity
  ) {
    emission = vec3(0.0);
    opticalDensity = 0.0;

    float rIn = 2.08 * RS;
    float rOut = 15.6 * RS;
    if (r < 1.52 * RS || r > rOut) return;

    float radialSpan = max(r - rIn, 0.0);
    float halfHeight = 0.075 + 0.036 * pow(radialSpan, 0.72);
    float yNorm = abs(pos.y) / halfHeight;
    if (yNorm > 2.3) return;

    float verticalProfile = exp(-yNorm * yNorm * 2.15);

    float innerFade = smoothstep(1.52 * RS, rIn + 0.32, r);
    float outerFade = 1.0 - smoothstep(rOut * 0.50, rOut, r);
    float radialFalloff = pow(clamp(rIn / max(r, rIn), 0.0, 1.0), 1.45);

    // Keplerian differential shear
    float angle = atan(pos.z, pos.x);
    float keplerSpeed = uSpin * (2.5 / pow(max(r, 1.6), 1.25));
    float shearedAngle = angle + uTime * keplerSpeed * 0.52 - 2.3 * log(max(r, 1.0));

    // Seamless polar coordinates into tileable 2D FBM
    vec2 uv1 = vec2(cos(shearedAngle), sin(shearedAngle)) * (1.35 + r * 0.18) + vec2(r * 0.38, -uTime * 0.04 * uSpin);
    float nLarge = fastFbm2D(uv1);

    vec2 uv2 = vec2(cos(shearedAngle * 2.0 - r * 0.48), sin(shearedAngle * 2.0 - r * 0.48)) * 2.1 + vec2(nLarge * 2.2, r * 0.72);
    float nFine = fastNoise2D(uv2 * 1.8) * 0.65 + fastNoise2D(uv2 * 3.7) * 0.35;

    // Signature Interstellar incandescent concentric plasma bands
    float rings = 0.54 + 0.46 * sin(r * 3.85 + nLarge * 5.0 - uTime * 0.24 * uSpin);
    float fineRings = 0.66 + 0.34 * sin(r * 11.2 - nFine * 3.8);
    float filament = smoothstep(0.16, 0.86, nLarge * 0.58 + nFine * 0.42);

    float structure = mix(0.28, 1.38, filament) * mix(0.62, 1.20, rings) * fineRings;
    float innerRim = exp(-pow((r - 2.36 * RS) * 1.48, 2.0)) * 1.55;

    // Relativistic Doppler beaming (left side approaches -> blinding cream-white)
    vec3 tangent = normalize(vec3(pos.z, 0.0, -pos.x));
    float orbitalBeta = clamp(sqrt(0.46 * RS / max(r, 1.3)), 0.0, 0.64);
    float cosTheta = dot(tangent, -rayDir);
    float dopplerShift = clamp(1.0 + uDoppler * orbitalBeta * cosTheta, 0.38, 1.95);
    float beaming = pow(dopplerShift, 2.35);

    float gravRedshift = sqrt(clamp(1.0 - RS / max(r, 1.05 * RS), 0.08, 1.0));
    float temp = (0.18 + 1.06 * radialFalloff + 0.34 * innerRim)
               * mix(0.76, 1.24, filament)
               * pow(dopplerShift, 0.55)
               * mix(0.65, 1.0, gravRedshift);

    vec3 baseCol = blackbodyPalette(temp);

    float density = verticalProfile * innerFade * outerFade * (0.28 + 0.92 * structure);
    float energy = density * (0.55 + 2.40 * radialFalloff + innerRim) * beaming * uDiskIntensity;

    opticalDensity = density * mix(0.65, 1.45, smoothstep(3.5, 11.0, r));
    emission = baseCol * energy * 1.95;
  }

  void main() {
    vec2 ndc = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
    float aspect = uResolution.x / uResolution.y;

    vec3 rayDir = normalize(
      uCameraBasis[2] +
      uCameraBasis[0] * (ndc.x * aspect * uFovTan) +
      uCameraBasis[1] * (ndc.y * uFovTan)
    );

    vec3 pos = uCameraPos;
    vec3 vel = rayDir;

    vec3 hVec = cross(pos, vel);
    float h2 = dot(hVec, hVec);

    float jitter = hash12(gl_FragCoord.xy + fract(uTime * 0.13) * 100.0);

    vec3 accumLight = vec3(0.0);
    float transmittance = 1.0;
    bool hitHorizon = false;
    float minR = length(pos);
    float totalDeflection = 0.0;

    float maxDist = max(length(uCameraPos) + 14.0, 26.0);

    // Symplectic Leapfrog geodesic integration (1 force eval per step -> ~2x faster than RK2)
    for (int i = 0; i < 140; i++) {
      if (i >= uMaxSteps) break;

      float r2 = dot(pos, pos);
      float r = sqrt(r2);
      minR = min(minR, r);

      if (r <= RS * 1.02) {
        hitHorizon = true;
        break;
      }

      if (r > maxDist && dot(pos, vel) > 0.0) {
        break;
      }

      // Adaptive step size: fine near photon sphere & equatorial disk, fast in empty space
      float diskProximity = clamp(abs(pos.y) / (0.18 + 0.055 * r), 0.0, 1.0);
      float baseDt = clamp(r * 0.072, 0.042, 1.25);
      float dt = baseDt * mix(0.45, 1.0, diskProximity);

      if (r < 3.2 * RS) {
        dt = min(dt, max(0.030, (r - RS) * 0.11));
      }
      if (i == 0) {
        dt *= (0.55 + 0.45 * jitter);
      }

      // Null geodesic acceleration: a = -1.5 * RS * uGravity * h^2 / r^5 * pos
      float invR5 = 1.0 / max(r2 * r2 * r, 1e-4);
      vec3 acc = (-1.5 * RS * uGravity * h2 * invR5) * pos;

      vec3 prevVel = vel;
      vel = normalize(vel + acc * dt);
      vec3 midPos = pos + vel * (0.5 * dt);
      pos += vel * dt;

      totalDeflection += length(vel - prevVel);

      // Sample volumetric accretion disk only when near the equatorial slab
      if (abs(midPos.y) < 1.85) {
        float mr = length(midPos);
        if (mr > 1.5 * RS && mr < 15.8 * RS) {
          vec3 diskEm;
          float diskDens;
          sampleDisk(midPos, vel, mr, diskEm, diskDens);

          if (diskDens > 0.0006) {
            float stepTau = diskDens * dt * 0.92;
            float stepTrans = exp(-stepTau);
            accumLight += transmittance * diskEm * dt * 1.15;
            transmittance *= stepTrans;
            if (transmittance < 0.006) {
              break;
            }
          }
        }
      }
    }

    if (!hitHorizon) {
      // Razor-sharp Photon Ring caustic glint on rays grazing the photon sphere
      float photonRingProximity = exp(-pow((minR - 1.54 * RS) * 9.0, 2.0));
      float highDeflect = smoothstep(1.3, 3.6, totalDeflection);
      vec3 ringCol = vec3(1.0, 0.90, 0.72) * (0.90 * photonRingProximity * highDeflect * uDiskIntensity);
      accumLight += transmittance * ringCol;

      accumLight += transmittance * sampleCosmos(vel);
    } else {
      float rimGlow = smoothstep(2.5, 5.0, totalDeflection) * 0.07 * uDiskIntensity;
      accumLight += transmittance * vec3(1.0, 0.72, 0.36) * rimGlow;
    }

    gl_FragColor = vec4(max(accumLight, vec3(0.0)), 1.0);
  }
`;
