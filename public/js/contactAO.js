import * as THREE from "three";

// High only. Reconstruct nearby geometry from the main depth buffer, so
// characters, the moving lift and all three floors can shadow their contacts
// without rendering a shadow map for each ceiling lamp.
const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const occlusion = `
  varying vec2 vUv;
  uniform sampler2D depth;
  uniform mat4 inverseProjection;
  uniform vec2 texel;
  uniform float focal;

  vec3 positionAt(vec2 uv) {
    uv = clamp(uv, 0.5 * texel, 1.0 - 0.5 * texel);
    vec4 h = inverseProjection * vec4(uv * 2.0 - 1.0, texture2D(depth, uv).x * 2.0 - 1.0, 1.0);
    return h.xyz / h.w;
  }

  void main() {
    // Sample exact depth texel centres, including at odd viewport sizes.
    vec2 uv = (floor(gl_FragCoord.xy) * 2.0 + 0.5) * texel;
    vec3 p = positionAt(uv);
    vec3 dx = positionAt(uv + vec2(texel.x, 0.0)) - p;
    vec3 dy = positionAt(uv + vec2(0.0, texel.y)) - p;
    vec3 left = p - positionAt(uv - vec2(texel.x, 0.0));
    vec3 down = p - positionAt(uv - vec2(0.0, texel.y));
    // Take derivatives from the closer side at silhouette edges.
    vec3 normal = cross(abs(left.z) < abs(dx.z) ? left : dx,
                        abs(down.z) < abs(dy.z) ? down : dy);
    vec3 n = normal / max(length(normal), 1e-10);
    const float radius = 0.56;
    float pixels = clamp(focal * radius / -p.z, 2.0, 70.0);
    float phi = 6.283185 * fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.005838))));
    vec2 dir = vec2(cos(phi), sin(phi));
    float sum = 0.0;
    for (int i = 0; i < 16; ++i) {
      float t = (float(i) + 0.5) / 16.0;
      vec2 offset = dir * (1.0 + t * t * pixels);
      vec3 delta = positionAt(uv + floor(offset + 0.5) * texel) - p;
      float dist = max(0.001, length(delta));
      float cosine = (dot(delta, n) - 0.002) / dist;
      sum += max(0.0, cosine - 0.055) * max(0.0, 1.0 - dist * dist / (radius * radius));
      dir = mat2(-0.73737, 0.67549, -0.67549, -0.73737) * dir;
    }
    gl_FragColor = vec4(max(0.24, 1.0 - 3.2 * sum / 16.0), -p.z, 0.0, 1.0);
  }
`;

const composite = `
  varying vec2 vUv;
  uniform sampler2D frame;
  uniform sampler2D depth;
  uniform sampler2D ao;
  uniform mat4 inverseProjection;
  uniform vec2 texel;
  void main() {
    vec4 h = inverseProjection * vec4(0.0, 0.0, texture2D(depth, vUv).x * 2.0 - 1.0, 1.0);
    float z = -h.z / h.w;
    // Depth-aware upsampling avoids a dark halo around the scanner and signs.
    vec2 total = vec2(0.05);
    for (int j = -1; j <= 1; ++j) {
      for (int i = -1; i <= 1; ++i) {
        vec2 s = texture2D(ao, vUv + vec2(float(i), float(j)) * texel * 2.0).rg;
        float dz = (z - s.g) / (0.023 + 0.014 * z);
        float weight = 1.0 / (1.0 + dz * dz + 0.35 * float(i * i + j * j));
        total += vec2(s.r, 1.0) * weight;
      }
    }
    float shade = mix(1.0, total.x / total.y, smoothstep(0.36, 0.95, z));
    vec3 color = texture2D(frame, vUv).rgb * shade;
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createContactAO(renderer) {
  const gl = renderer.getContext();
  if (!renderer.extensions.has("EXT_color_buffer_float")) return null;
  const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
  const msaa = samples.find((n) => n <= 4);
  if (!msaa) return null;
  const frame = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthTexture: new THREE.DepthTexture(1, 1),
    samples: msaa,
  });
  const ao = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false,
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  });
  const uniforms = {
    depth: { value: frame.depthTexture }, frame: { value: frame.texture },
    ao: { value: ao.texture }, inverseProjection: { value: null },
    texel: { value: new THREE.Vector2() }, focal: { value: 1 },
  };
  const makePass = (fragmentShader) => new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false,
  });
  const gather = makePass(occlusion);
  const combine = makePass(composite);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), gather);
  quad.frustumCulled = false;
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  return {
    sceneTarget: frame,
    render(scene, camera) {
      const { width, height } = renderer.domElement;
      frame.setSize(width, height);
      ao.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
      uniforms.texel.value.set(1 / width, 1 / height);
      uniforms.focal.value = camera.projectionMatrix.elements[5] * height / 2;
      uniforms.inverseProjection.value = camera.projectionMatrixInverse;
      renderer.setRenderTarget(frame);
      renderer.render(scene, camera);
      quad.material = gather;
      renderer.setRenderTarget(ao);
      renderer.render(quad, ortho);
      quad.material = combine;
      renderer.setRenderTarget(null);
      renderer.render(quad, ortho);
    },
    dispose() {
      frame.dispose();
      ao.dispose();
      quad.geometry.dispose();
      gather.dispose();
      combine.dispose();
    },
  };
}
