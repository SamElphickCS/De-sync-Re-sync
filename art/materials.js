import * as THREE from 'three';

export const PALETTE = {
  voidDark: 0x0b0e14,
  clientCyan: 0x00f0ff,
  serverMagenta: 0xff0055,
  hazardAmber: 0xffb800,
  safeMint: 0x00ff88,
};

export function createCyberBodyMaterial(colorHex = PALETTE.voidDark, emissiveHex = PALETTE.clientCyan, emissiveIntensity = 0.25) {
  return new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: emissiveHex,
    emissiveIntensity,
    roughness: 0.35,
    metalness: 0.7,
    flatShading: true,
  });
}

export function createNeonEdgeMaterial(colorHex = PALETTE.clientCyan, opacity = 0.9) {
  return new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: opacity < 1,
    opacity,
  });
}

export function createGhostWireMaterial(colorHex = PALETTE.serverMagenta, opacity = 0.45) {
  return new THREE.MeshBasicMaterial({
    color: colorHex,
    wireframe: true,
    transparent: true,
    opacity,
  });
}

export function attachNeonEdges(mesh, colorHex = PALETTE.clientCyan) {
  const edges = new THREE.EdgesGeometry(mesh.geometry, 15);
  const line = new THREE.LineSegments(edges, createNeonEdgeMaterial(colorHex));
  mesh.add(line);
  return line;
}
