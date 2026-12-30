// Pool balls styled after tournament phenolic sets (glossy, big white number discs, red-dot cue ball).
import * as THREE from 'three';
import { R } from './physics.js';
import { TIERS } from './quality.js';
import { analyticShadows, feedBalls, receiveLamp, reflectionGLSL } from './shading.js';

export const BALL_COLORS = [
  '#f3f0e6', '#f7c600', '#0a3f94', '#d4161f', '#4a2685', '#f26a12', '#0b7d3d', '#7a1517',
  '#0c0c0e', '#f7c600', '#0a3f94', '#d4161f', '#4a2685', '#f26a12', '#0b7d3d', '#7a1517',
];

function ballTexture(id) {
  const W = 1024;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const color = BALL_COLORS[id];
  const stripe = id >= 9;
  g.fillStyle = id === 0 || stripe ? '#f3f0e6' : color;
  g.fillRect(0, 0, W, H);
  if (stripe) {
    g.fillStyle = color;
    g.fillRect(0, H * 0.27, W, H * 0.46);
  }
  if (id === 0) {
    g.fillStyle = '#c4202a';
    const dots = [[0, 0.5], [0.25, 0.5], [0.5, 0.5], [0.75, 0.5], [1, 0.5], [0.125, 0.2], [0.375, 0.8], [0.625, 0.2], [0.875, 0.8]];
    for (const [u, v] of dots) {
      g.beginPath();
      g.ellipse(u * W, v * H, 15 / Math.sin(v * Math.PI), 15, 0, 0, Math.PI * 2); // widened towards the poles
      g.fill();
    }
  } else {
    for (const u of [0.25, 0.75]) {
      const x = u * W;
      g.fillStyle = '#f7f4ea';
      g.beginPath();
      g.arc(x, H / 2, 62, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#101010';
      g.font = 'bold 84px Arial, Helvetica, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(id), x, H / 2 + 6);
      if (id === 6 || id === 9) {
        g.fillRect(x - 24, H / 2 + 52, 48, 7); // underline so 6 and 9 can be told apart
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const ballGeo = new THREE.SphereGeometry(R, 64, 40);
const materials = [];
let reflectLevel = TIERS.high.ballReflection;

// Polished phenolic: a plain dielectric coat over the colour. The mirror image of the lamp, the cloth and the other
// balls is traced in the shader, because an environment map cannot hold things this close to the ball.
function polish(shader) {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${reflectionGLSL(BALL_COLORS)}`)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
	// The ball blocks its own light from the cloth close to where it stands.
	reflectedLight.indirectDiffuse *= mix( 0.35, 1.0, smoothstep( 0.0, 0.045, vLampWorld.y ) );
	// Down in a pocket hardly any of the lamp is left, and on the floor beside the table not much.
	float sunken = vLampWorld.y < -0.4 ? 0.3 : mix( 0.05, 1.0, pow( smoothstep( -0.17, 0.02, vLampWorld.y ), 2.0 ) );
	reflectedLight.directDiffuse *= sunken;
	reflectedLight.indirectDiffuse *= sunken;
	vec3 ballN = inverseTransformDirection( normal, viewMatrix );
	vec3 ballV = normalize( cameraPosition - vLampWorld );
	float ballNV = saturate( dot( ballN, ballV ) );
	float ballF = min( 0.05 + 0.95 * pow( 1.0 - ballNV, 5.0 ), 0.5 );
	reflectedLight.directDiffuse *= 1.0 - ballF;
	reflectedLight.indirectDiffuse *= 1.0 - ballF;
	reflectedLight.directSpecular = vec3( 0.0 );
	// Limited, or the lamp mirrored in the hair-thin rim sparkles from pixel to pixel.
	reflectedLight.indirectSpecular = min( ballF * seenByBall( vLampWorld, reflect( - ballV, ballN ), vLampWorld - ballN * BALL_R, uSelf ), vec3( mix( 0.06, 0.55, smoothstep( 0.02, 0.3, ballNV ) ) ) ) * max( sunken, 0.25 );`);
}

export function makeBallMesh(id) {
  const mat = new THREE.MeshStandardMaterial({ map: ballTexture(id), roughness: 0.08, metalness: 0, shadowSide: THREE.FrontSide }); // front: a back-face shadow leaves a lit gap at the contact
  mat.defines.BALL_REFLECT = reflectLevel;
  mat.defines.LAMP_MATTE = ''; // the traced mirror image replaces the built-in highlights
  receiveLamp(mat, { key: 'ball', self: id, edit: polish });
  materials.push(mat);
  const m = new THREE.Mesh(ballGeo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  m.userData.id = id;
  return m;
}

/** How much a ball mirrors: 'low' lamp only, 'medium' + cloth and cushions, 'high' + the other balls. */
export function setBallQuality(tier) {
  reflectLevel = TIERS[tier].ballReflection;
  for (const m of materials) {
    if (m.defines.BALL_REFLECT === reflectLevel) continue;
    m.defines.BALL_REFLECT = reflectLevel;
    m.needsUpdate = true;
  }
}

/** Positions for the shadows and mirror images. table.update() already does this; use it for balls without a table. */
export function updateBallShading(meshes, balls) {
  feedBalls(balls);
}

const _q = new THREE.Quaternion();
const _axis = new THREE.Vector3();

/** Sync a mesh with engine state, integrating spin into orientation. Engine (wx,wy,wz) -> Three (wx,wz,-wy). */
export function syncBall(mesh, b, dt = 0) {
  mesh.visible = b.active;
  mesh.castShadow = !analyticShadows(); // the shader draws ball shadows, softer than the map can
  mesh.position.set(b.x, R + b.z, -b.y);
  if (dt > 0) {
    _axis.set(b.wx, b.wz, -b.wy);
    const w = _axis.length();
    if (w > 1e-6) {
      _q.setFromAxisAngle(_axis.multiplyScalar(1 / w), w * dt);
      mesh.quaternion.premultiply(_q);
    }
  }
}
