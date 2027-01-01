// Takes the loading screen (css/loading.css) away. Every page calls loaded() after each drawing; the first call counts.
//
// gl: the page's WebGL context, if it has one. A draw call only hands the work to the graphics card, which may take
// seconds over the first one. Reading one pixel back waits until the card has finished. (gl.finish() does not wait in
// every browser. A fence does not hold the page up, but the card may report it late while the page goes on drawing.)
const FADE = 350;      // ms until the fade in css/loading.css is over
let called = false;

export function loaded(gl) {
  if (called) return;
  called = true;
  if (gl) {
    const was = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was);
    if (gl.isContextLost()) return;      // no picture after all: the page's own message shows instead
  }
  const box = document.getElementById('loading');
  if (!box) return;      // a page kept by the browser from before there was a loading screen
  box.classList.add('done');
  setTimeout(() => box.remove(), FADE);
}
