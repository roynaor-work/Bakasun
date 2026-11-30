// Benchmark-only venue adapter. The game already builds the court, baskets, stands and lights.
import {Mesh, MeshStandardMaterial, SphereGeometry} from '../../../vendor/three.module.js';
import {ballTexture} from '../../../minigames/hoops-textures.mjs';

export function useProceduralCourt(court) {
  const texture = ballTexture(256);
  const material = new MeshStandardMaterial({map: texture, roughness: .85});
  const geometry = new SphereGeometry(court.ballR, 16, 12);
  const ball = new Mesh(geometry, material);
  return {
    ball,
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    }
  };
}
