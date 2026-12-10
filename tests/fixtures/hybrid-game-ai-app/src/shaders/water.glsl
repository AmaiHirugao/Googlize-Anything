// Water surface fragment shader (MUST BE EXCLUDED)
precision mediump float;
uniform float u_time;
varying vec2 vUv;

void main() {
  float wave = sin(vUv.x * 10.0 + u_time) * 0.5 + 0.5;
  gl_FragColor = vec4(0.0, wave * 0.6, 0.9, 1.0);
}
