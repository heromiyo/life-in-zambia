// A tiny stand-in for three.js, for players who see pictures (almost everyone). The real library is 600 KB, and the
// pictures never draw with it: the game only needs to know where people stand. This file keeps those positions and
// does nothing else. index.html loads the real library after this one when the player has switched 3D on.
'use strict';
(function () {
  const hex = c => { if (typeof c === 'number') return c; let s = String(c || '#fff').replace('#', ''); if (s.length === 3) s = s.replace(/./g, '$&$&'); return parseInt(s, 16) || 0; };
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; this.isVector3 = true; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    setScalar(s) { return this.set(s, s, s); }
    copy(v) { return this.set(v.x, v.y, v.z); }
    clone() { return new Vector3(this.x, this.y, this.z); }
    add(v) { return this.set(this.x + v.x, this.y + v.y, this.z + v.z); }
    sub(v) { return this.set(this.x - v.x, this.y - v.y, this.z - v.z); }
    addVectors(a, b) { return this.copy(a).add(b); }
    subVectors(a, b) { return this.copy(a).sub(b); }
    multiplyScalar(s) { return this.set(this.x * s, this.y * s, this.z * s); }
    addScaledVector(v, s) { return this.set(this.x + v.x * s, this.y + v.y * s, this.z + v.z * s); }
    lerp(v, k) { return this.lerpVectors(this, v, k); }
    lerpVectors(a, b, k) { return this.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k); }
    dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
    length() { return Math.hypot(this.x, this.y, this.z); }
    setLength(n) { return this.normalize().multiplyScalar(n); }
    lengthSq() { return this.dot(this); }
    normalize() { const l = this.length() || 1; return this.multiplyScalar(1 / l); }
    distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
    distanceToSquared(v) { return this.distanceTo(v) ** 2; }
    equals(v) { return this.x === v.x && this.y === v.y && this.z === v.z; }
    project() { return this; }
  }
  class Color {
    constructor(c) { this.r = this.g = this.b = 1; this.isColor = true; if (c != null) this.set(c); }
    set(c) { if (c && c.isColor) return this.copy(c); const n = hex(c); this.r = (n >> 16 & 255) / 255; this.g = (n >> 8 & 255) / 255; this.b = (n & 255) / 255; return this; }
    copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
    clone() { return new Color().copy(this); }
    lerp(c, k) { this.r += (c.r - this.r) * k; this.g += (c.g - this.g) * k; this.b += (c.b - this.b) * k; return this; }
    convertLinearToSRGB() { return this; }
    convertSRGBToLinear() { return this; }
  }
  class Object3D {
    constructor() { this.children = []; this.parent = null; this.position = new Vector3(); this.rotation = new Vector3(); this.scale = new Vector3(1, 1, 1); this.visible = true; this.userData = {}; }
    add(...list) { for (const o of list) { if (o.parent) o.parent.remove(o); o.parent = this; this.children.push(o); } return this; }
    remove(...list) { for (const o of list) { const i = this.children.indexOf(o); if (i >= 0) { this.children.splice(i, 1); o.parent = null; } } return this; }
    traverse(f) { f(this); for (const o of [...this.children]) o.traverse(f); }
    getWorldPosition(v) { return v.copy(this.position); }
    getWorldDirection(v) { return v.set(0, 0, -1); }
    lookAt() {}
    updateMatrix() {}
    updateMatrixWorld() {}
  }
  class Mesh extends Object3D { constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; this.isMesh = true; } }
  class Light extends Object3D { constructor() { super(); this.color = new Color(); this.intensity = 1; this.target = new Object3D(); this.shadow = { mapSize: new Vector3(), camera: {} }; } }
  class Camera extends Object3D { setViewOffset() {} clearViewOffset() {} updateProjectionMatrix() {} }
  class Shape { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; return this; } translate() { return this; } dispose() {} } // geometry
  class Skin { constructor(o) { this.color = new Color(); if (o) for (const k in o) k === 'color' ? this.color.set(o[k]) : (this[k] = o[k]); } dispose() {} } // material or texture
  class Raycaster { set() {} setFromCamera() {} intersectObject() { return []; } intersectObjects() { return []; } }
  class Clock { constructor() { this.last = performance.now(); } getDelta() { const n = performance.now(), d = (n - this.last) / 1000; this.last = n; return d; } }
  window.THREE = { lite: true, Vector3, Color, Object3D, Group: class extends Object3D {}, Scene: class extends Object3D {}, Mesh, Points: Mesh, Sprite: class extends Object3D { constructor(m) { super(); this.material = m; } },
    HemisphereLight: Light, DirectionalLight: Light, PointLight: Light, PerspectiveCamera: Camera, OrthographicCamera: Camera, Fog: class { constructor(c) { this.color = new Color(c); } },
    BoxGeometry: Shape, PlaneGeometry: Shape, CylinderGeometry: Shape, SphereGeometry: Shape, BufferGeometry: Shape, BufferAttribute: class { constructor(a) { this.array = a; } },
    MeshLambertMaterial: Skin, MeshBasicMaterial: Skin, SpriteMaterial: Skin, PointsMaterial: Skin, CanvasTexture: Skin, TextureLoader: class { load(u, ok) { ok && ok(new Skin()); return new Skin(); } }, Raycaster, Clock };
})();
