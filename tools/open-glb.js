// Opens a .glb in Node with the game's own copy of three.js, for the tools and tests. Pictures are skipped. No installs.
'use strict';
const fs = require('fs'), path = require('path'), V = path.join(__dirname, '../play/vendor/three');
globalThis.self = globalThis.self || globalThis;
const THREE = globalThis.THREE = require(path.join(V, 'three.min.js'));
if (!globalThis.document) globalThis.document = { createElementNS: () => ({}) };
if (!THREE.GLTFLoader) for (const f of ['GLTFLoader.js', 'SkeletonUtils.js']) (0, eval)(fs.readFileSync(path.join(V, f), 'utf8'));
THREE.ImageLoader.prototype.load = function (url, ok) { setTimeout(() => ok && ok({ width: 1, height: 1 }), 0); return {}; };
URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {};
const loader = new THREE.GLTFLoader(); loader.setMeshoptDecoder(globalThis.MeshoptDecoder);
const loadGlb = file => new Promise((ok, no) => { const b = fs.readFileSync(file); loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', ok, no); });
module.exports = { THREE, loadGlb };
