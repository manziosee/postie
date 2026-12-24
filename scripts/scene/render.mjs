// Renders the landing page landscapes: node render.mjs <width> <height> <night 0|1> <out.png> [layout: 0 landing, 1 wide header, 2 phone header]
// Needs Playwright and Chrome. The finished pictures are already in web/public/scene.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const { chromium } = createRequire(path.resolve(process.cwd(), "x.js"))("playwright");
const [w, h, night, out, strip = 0] = process.argv.slice(2);
const frag = fs.readFileSync(new URL("./scene.frag", import.meta.url), "utf8");
const browser = await chromium.launch({ channel: "chrome", args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=gl-egl"] });
const page = await browser.newPage();
page.on("console", (m) => console.log(m.text()));
const url = await page.evaluate(async ({ w, h, night, strip, frag }) => {
  const T = 256, c = document.createElement("canvas"); c.width = c.height = T;
  const gl = c.getContext("webgl2", { preserveDrawingBuffer: true });
  const info = gl.getExtension("WEBGL_debug_renderer_info"); console.log(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "webgl");
  const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, "#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}"));
  gl.attachShader(p, mk(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(p); gl.useProgram(p);
  gl.uniform2f(gl.getUniformLocation(p, "res"), w, h); gl.uniform1f(gl.getUniformLocation(p, "night"), night); gl.uniform1f(gl.getUniformLocation(p, "strip"), strip);
  const off = gl.getUniformLocation(p, "off"), full = document.createElement("canvas"); full.width = w; full.height = h; const x = full.getContext("2d");
  for (let j = 0; j < h; j += T) for (let i = 0; i < w; i += T) { gl.uniform2f(off, i, j); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); x.drawImage(c, i, h - j - T); await new Promise((r) => setTimeout(r)); }
  return full.toDataURL("image/png");
}, { w: +w, h: +h, night: +night, strip: +strip, frag });
fs.writeFileSync(out, Buffer.from(url.split(",")[1], "base64"));
await browser.close();
