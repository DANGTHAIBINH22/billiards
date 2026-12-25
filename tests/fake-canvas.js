// Just enough of a canvas for the table to be built on Node. Records every piece of text anyone draws.
export const drawnText = [];

function context() {
  const known = {
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
    fillText: (t) => drawnText.push(t),
    strokeText: (t) => drawnText.push(t),
  };
  return new Proxy(known, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
}

globalThis.document = { createElement: (tag) => { if (tag !== 'canvas') throw new Error(`unexpected <${tag}>`); return { width: 0, height: 0, getContext: context }; } };
