const { TextEncoder, TextDecoder } = require('node:util');
const { webcrypto } = require('node:crypto');

process.env.BASE_URL = process.env.BASE_URL || '/';

if (!globalThis.TextEncoder) globalThis.TextEncoder = TextEncoder;
if (!globalThis.TextDecoder) globalThis.TextDecoder = TextDecoder;
if (!globalThis.crypto && webcrypto) globalThis.crypto = webcrypto;

if (globalThis.Response === undefined) {
  class SimpleResponse {
    constructor(body = '', init = {}) {
      this._body = typeof body === 'string' ? body : String(body ?? '');
      this.status = Number(init.status ?? 200);
      this.ok = this.status >= 200 && this.status < 300;
      this.headers = new Map(Object.entries(init.headers || {}));
    }
    async text() {
      return this._body;
    }
    async json() {
      return JSON.parse(this._body || 'null');
    }
  }
  globalThis.Response = SimpleResponse;
}

if (globalThis.DOMMatrix === undefined) {
  globalThis.DOMMatrix = class DOMMatrix {
    isIdentity = true;
  };
}

if (typeof window !== 'undefined') {
  if (!window.matchMedia) {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() {
        return false;
      },
    });
  }
  if (!window.scrollTo) window.scrollTo = () => {};
  if (!window.HTMLElement.prototype.scrollIntoView) {
    window.HTMLElement.prototype.scrollIntoView = () => {};
  }
  if (!window.HTMLElement.prototype.scrollTo) {
    window.HTMLElement.prototype.scrollTo = () => {};
  }
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class ResizeObserver {
      _observed = null;
      observe(target) {
        this._observed = target ?? null;
      }
      unobserve() {
        this._observed = null;
      }
      disconnect() {
        this._observed = null;
      }
    };
  }
  if (!globalThis.IntersectionObserver) {
    globalThis.IntersectionObserver = class IntersectionObserver {
      _observed = null;
      constructor(cb) {
        this._cb = typeof cb === 'function' ? cb : () => {};
      }
      observe(target) {
        this._observed = target ?? null;
        this._cb([{ isIntersecting: true, intersectionRatio: 1, target }], this);
      }
      unobserve() {
        this._observed = null;
      }
      disconnect() {
        this._observed = null;
      }
    };
  }
  if (!globalThis.PointerEvent && typeof window.MouseEvent === 'function') {
    class MockPointerEvent extends window.MouseEvent {
      constructor(type, params = {}) {
        super(type, params);
        this.pointerId = params.pointerId ?? 1;
        this.pointerType = params.pointerType ?? 'mouse';
      }
    }
    globalThis.PointerEvent = MockPointerEvent;
    window.PointerEvent = MockPointerEvent;
  }
  if (globalThis.Blob !== undefined && !globalThis.Blob.prototype.arrayBuffer) {
    globalThis.Blob.prototype.arrayBuffer = function arrayBuffer() {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        const readBuffer = 'readAsArrayBuffer';
        reader[readBuffer](this);
      });
    };
  }
  if (!globalThis.URL.createObjectURL) {
    globalThis.URL.createObjectURL = () => 'blob:jest-mock';
  }
  if (!globalThis.URL.revokeObjectURL) {
    globalThis.URL.revokeObjectURL = () => {};
  }
}
