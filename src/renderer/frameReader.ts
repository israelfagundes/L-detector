import { FRAME_BYTES, HEIGHT, WIDTH } from '../shared/video'

// Cada pixel RGBA desenhado carrega 4 bytes seguidos do quadro YUV 4:2:0 planar.
// Converter na GPU corta a leitura, o IPC e o trabalho do ffmpeg para 1,5 byte por pixel.
const OUT_W = WIDTH / 4
const OUT_H = FRAME_BYTES / WIDTH

const VERTEX = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D src;
out vec4 bytes;
const vec2 SIZE = vec2(${WIDTH}.0, ${HEIGHT}.0);
// BT.601, faixa limitada.
const vec4 Y = vec4(65.481, 128.553, 24.966, 16.0) / 255.0;
const vec4 U = vec4(-37.797, -74.203, 112.0, 128.0) / 255.0;
const vec4 V = vec4(112.0, -93.786, -18.214, 128.0) / 255.0;

float value(int x, int row) {
  if (row < ${HEIGHT}) return dot(Y, vec4(texture(src, (vec2(x, row) + 0.5) / SIZE).rgb, 1.0));
  int chroma = row - ${HEIGHT};
  bool isV = chroma >= ${HEIGHT / 4};
  if (isV) chroma -= ${HEIGHT / 4};
  // Cada linha de ${WIDTH} bytes guarda duas linhas de croma.
  ivec2 at = x < ${WIDTH / 2} ? ivec2(x, chroma * 2) : ivec2(x - ${WIDTH / 2}, chroma * 2 + 1);
  return dot(isV ? V : U, vec4(texture(src, (vec2(at) + 0.5) * 2.0 / SIZE).rgb, 1.0));
}

void main() {
  int x = int(gl_FragCoord.x) * 4;
  int row = int(gl_FragCoord.y);
  bytes = vec4(value(x, row), value(x + 1, row), value(x + 2, row), value(x + 3, row));
}`

/** A GPU reiniciou e levou junto o que estava nela. */
export class GpuLostError extends Error {}

/** Lê um canvas como quadro YUV 4:2:0, sem travar a thread à espera da GPU. */
export class FrameReader {
  private readonly gl: WebGL2RenderingContext
  private readonly pixels: WebGLBuffer
  private pending = false

  constructor() {
    const gl = new OffscreenCanvas(OUT_W, OUT_H).getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: false })
    if (!gl) throw new Error('WebGL2 indisponível')
    this.gl = gl
    const program = gl.createProgram()
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, code)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.bindAttribLocation(program, 0, 'p')
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Shader: ${gl.getProgramInfoLog(program)}`)
    gl.useProgram(program)

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

    this.pixels = gl.createBuffer()!
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pixels)
    gl.bufferData(gl.PIXEL_PACK_BUFFER, FRAME_BYTES, gl.STREAM_READ)
  }

  /** Devolve null se a leitura anterior ainda não terminou. */
  async read(canvas: TexImageSource): Promise<Uint8Array | null> {
    if (this.pending) return null
    this.pending = true
    try {
      const { gl } = this
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.readPixels(0, 0, OUT_W, OUT_H, gl.RGBA, gl.UNSIGNED_BYTE, 0)
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!
      gl.flush()
      while (!gl.isContextLost() && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) await new Promise((done) => setTimeout(done, 2))
      // Sem esta checagem a leitura devolveria zeros, que em YUV é uma tela verde.
      if (gl.isContextLost()) throw new GpuLostError('a GPU reiniciou')
      gl.deleteSync(fence)
      const frame = new Uint8Array(FRAME_BYTES)
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, frame)
      return frame
    } finally {
      this.pending = false
    }
  }
}
