import * as THREE from 'three';
import { OrbitControls } from './vendor/three/OrbitControls.js';

// Rendering only: the independent packing engine owns coordinates and constraints.
let renderer, scene, camera, controls, container, currentPlan, units = [], observer;
let failed = false;
function draw() { if (renderer && scene && camera) renderer.render(scene, camera); }
function disposeScene() {
    if (!scene) return;
    scene.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        for (const material of Array.isArray(object.material) ? object.material : object.material ? [object.material] : []) {
            if (material.map) material.map.dispose();
            material.dispose();
        }
    });
}
function label(value, position, scale = 18) {
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 96;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#102b43'; ctx.font = 'bold 44px Arial'; ctx.textAlign = 'center';
    ctx.fillText(String(value), 256, 62);
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true }));
    sprite.position.set(...position); sprite.scale.set(scale * 5.3, scale, 1); return sprite;
}
function box(group, x, y, z, l, w, h, color, opacity = 1) {
    const geometry = new THREE.BoxGeometry(l, h, w);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color, transparent: opacity < 1, opacity }));
    mesh.position.set(x + l / 2, z + h / 2, y + w / 2); group.add(mesh);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: .7 }));
    edges.position.copy(mesh.position); group.add(edges);
    return mesh;
}
function outline(group, x, y, z, l, w, h, color) {
    const geometry = new THREE.BoxGeometry(l, h, w);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color, transparent: true, opacity: .6 }));
    geometry.dispose(); edges.position.set(x + l / 2, z + h / 2, y + w / 2); group.add(edges);
}
function setup(el) {
    container = el; container.textContent = '';
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setClearColor('#f3f7f8');
    renderer.domElement.setAttribute('aria-label', '3D truck and pallet load. Drag to rotate, scroll to zoom, right-drag to pan.');
    renderer.domElement.setAttribute('role', 'img');
    container.appendChild(renderer.domElement);
    camera = new THREE.PerspectiveCamera(42, 1, .1, 20000);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false; controls.maxPolarAngle = Math.PI * .49; controls.minDistance = 10;
    controls.addEventListener('change', draw);
    observer = new ResizeObserver(() => {
        const width = container.clientWidth, height = container.clientHeight;
        if (!width || !height) return;
        renderer.setSize(width, height); camera.aspect = width / height; camera.updateProjectionMatrix(); draw();
    });
    observer.observe(container);
}
function resetCamera() {
    if (!currentPlan || !camera) return;
    const t = currentPlan.truck, max = Math.max(t.length, t.width, t.height);
    const center = new THREE.Vector3(t.length / 2, (t.height + (currentPlan.displayPallet ? currentPlan.displayPallet.baseHeight : 0)) / 2, t.width / 2);
    controls.target.copy(center);
    camera.position.set(center.x + max * 1.15, center.y + max * 1.1, center.z + max * 1.35);
    controls.maxDistance = max * 6; controls.update(); draw();
}
function build(plan) {
    disposeScene(); currentPlan = plan; units = []; scene = new THREE.Scene();
    const t = plan.truck, base = plan.displayPallet ? plan.displayPallet.baseHeight : 0;
    scene.add(new THREE.HemisphereLight('#ffffff', '#9ba8b5', 2.6));
    const light = new THREE.DirectionalLight('#ffffff', 2); light.position.set(t.length, t.height * 3, t.width * 3); scene.add(light);
    const surroundings = new THREE.Group(); scene.add(surroundings);
    box(surroundings, 0, 0, base ? 0 : -2, t.length, t.width, base || 2, base ? '#b99668' : '#d7e0e4');
    outline(surroundings, 0, 0, 0, t.length, t.width, t.height + base, '#678093');
    const grid = new THREE.GridHelper(Math.max(t.length, t.width), 20, '#c6d6dd', '#dfE7eb');
    grid.position.set(t.length / 2, base + .05, t.width / 2); scene.add(grid);
    surroundings.add(label('FRONT', [-5, 1, t.width / 2], 6));
    surroundings.add(label(base ? 'PALLET DECK' : 'REAR DOOR', [t.length + 15, 1, t.width / 2], 6));
    for (const p of plan.placements) {
        const group = new THREE.Group(); group.userData.step = p.step; scene.add(group);
        const pallet = plan.palletPlans && plan.palletPlans.find(pal => pal.id === p.palletId);
        if (pallet) {
            box(group, p.x, p.y, p.z, p.l, p.w, pallet.profile.baseHeight, '#b99668');
            outline(group, p.x, p.y, p.z, p.l, p.w, p.height, '#96a5b1');
            for (const child of pallet.contents) {
                const x = p.rotated ? p.x + pallet.profile.width - child.y - child.w : p.x + child.x;
                const y = p.rotated ? p.y + child.x : p.y + child.y;
                box(group, x, y, p.z + pallet.profile.baseHeight + child.z, p.rotated ? child.w : child.l, p.rotated ? child.l : child.w, child.height, child.color);
            }
        } else box(group, p.x, p.y, p.z + base, p.l, p.w, p.height, p.color);
        group.add(label(String(p.step), [p.x + p.l / 2, p.z + base + p.height + 3, p.y + p.w / 2], Math.max(3, Math.min(6, p.w / 5))));
        units.push(group);
    }
    resetCamera();
}
function render(el, plan, upto) {
    if (failed) return;
    try {
        if (!renderer) setup(el);
        // Pallet display wrappers change identity on each step; compare actual placement arrays.
        if (!currentPlan || currentPlan.placements !== plan.placements) build(plan);
        units.forEach(unit => { unit.visible = unit.userData.step <= upto; });
        const width = el.clientWidth, height = el.clientHeight;
        if (width && height) { renderer.setSize(width, height); camera.aspect = width / height; camera.updateProjectionMatrix(); }
        draw();
    } catch (error) {
        failed = true; el.textContent = '3D rendering is unavailable on this device. Use Top view and the PDF; the calculation is unchanged.';
        el.classList.add('lp-three-error'); console.warn('WMS 3D viewer unavailable:', error.message);
    }
}
function clear() { disposeScene(); scene = null; currentPlan = null; units = []; if (renderer) renderer.clear(); }
window.WMSLoad3D = { render, clear, resetCamera };
window.addEventListener('pagehide', () => { clear(); if (observer) observer.disconnect(); if (controls) controls.dispose(); if (renderer) renderer.dispose(); });
window.dispatchEvent(new CustomEvent('wms:load-3d-ready'));
