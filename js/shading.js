// Shared shader code for the lamp over the table: soft shadows of balls and cue from a long rectangular light,
// contact darkening, and the reflections seen in the balls. Positions are Three world coordinates (y up).
import * as THREE from 'three';
import { R, TABLE, POCKETS } from './physics.js';
import { CLOTHS, DEFAULT_CLOTH } from './table-style.js';

/** The luminous panel of the pendant lamp: height above the cloth and half extents along and across the table. */
export const LAMP = { y: 1.23, halfL: 1.05, halfW: 0.17, color: '#fff0d9', radiance: 10 };
/** Inside of the room, and the point the environment map is rendered from. */
export const ROOM = { floorY: -0.8, height: 3.2, hx: 7, hz: 5.5, bake: [0, 0.3, 0] };

const MAX_BALLS = 16;
const MAX_CAPS = 4;
// Which balls can shade which part of the table: one bit per ball in a coarse grid, so that the open cloth, most of the
// picture, skips the ball loop altogether.
const GRID = { w: 64, h: 32, x: TABLE.hx + 0.2, z: TABLE.hy + 0.2 };
const AO_REACH = 0.11; // m, beyond this a ball takes less than 2 % of the ambient light
const gridData = new Uint8Array(GRID.w * GRID.h * 4);
const gridMap = new THREE.DataTexture(gridData, GRID.w, GRID.h); // nearest filtering, no mipmaps by default

const vec4s = (n) => Array.from({ length: n }, () => new THREE.Vector4());

const lampColor = new THREE.Color(LAMP.color).multiplyScalar(LAMP.radiance);

export const uniforms = {
  uBalls: { value: vec4s(MAX_BALLS) }, // xyz centre, w = ball id
  uBallCount: { value: 0 },
  uBallGrid: { value: gridMap },
  uCapA: { value: vec4s(MAX_CAPS) }, // tapered rods (cue): end point + radius there
  uCapB: { value: vec4s(MAX_CAPS) },
  uCapCount: { value: 0 },
  uLampRadiance: { value: new THREE.Vector3(lampColor.r, lampColor.g, lampColor.b) },
  uClothAlbedo: { value: new THREE.Vector3() }, // see setClothColor
};

/** The cloth the balls stand on, as their undersides mirror it. */
export function setClothColor(color) {
  const c = new THREE.Color(color);
  uniforms.uClothAlbedo.value.set(c.r, c.g, c.b).multiplyScalar(0.86); // mean of the weave map
}
setClothColor(CLOTHS[DEFAULT_CLOTH].bed);

const state = { wanted: true, fed: false };
/** True while the shader draws ball and cue shadows; meshes must then stay out of the shadow map. */
export const analyticShadows = () => state.wanted && state.fed;

const f = (x) => x.toFixed(5);

const OCCLUSION_GLSL = /* glsl */ `
#define LAMP_Y ${f(LAMP.y)}
#define LAMP_L ${f(LAMP.halfL)}
#define LAMP_W ${f(LAMP.halfW)}
#define BALL_R ${f(R)}
uniform vec4 uBalls[ ${MAX_BALLS} ];
uniform int uBallCount;
uniform sampler2D uBallGrid;
uniform vec4 uCapA[ ${MAX_CAPS} ];
uniform vec4 uCapB[ ${MAX_CAPS} ];
uniform int uCapCount;
// Irradiance on a level surface from a strip light, as a function of the angle along the strip.
vec4 stripF( vec4 a ) { return 0.5 * a + 0.25 * sin( 2.0 * a ); }
float stripF1( float a ) { return 0.5 * a + 0.25 * sin( 2.0 * a ); }

// x: share of the lamp seen from P, y: share of the ambient light left by nearby balls.
// The lamp is four strips side by side. In the plane through P and a strip a ball is a disc, so the part of the
// strip it hides has a closed form: no sampling noise along the length of the lamp.
vec2 lampOcclusion( vec3 P, vec3 N, float self ) {
	float h = LAMP_Y - P.y;
	if ( h < 0.02 ) return vec2( 1.0 );
	vec4 z, D, a0, a1, full;
	bool ready = false; // the lamp's angles are only worked out where some ball can shade
	vec4 seen = vec4( 1.0 );
	float ao = 1.0;
	vec2 s0 = ( vec2( -LAMP_L, -LAMP_W ) - P.xz ) / h;
	vec2 s1 = ( vec2( LAMP_L, LAMP_W ) - P.xz ) / h;
	vec2 bits = floor( texture2D( uBallGrid, P.xz / vec2( ${f(2 * GRID.x)}, ${f(2 * GRID.z)} ) + 0.5 ).rg * 255.0 + 0.5 );
	int mask = int( bits.x ) + 256 * int( bits.y );
	for ( int i = 0; mask != 0; i ++, mask >>= 1 ) {
		if ( ( mask & 1 ) == 0 || uBalls[ i ].w == self ) continue;
		vec3 c = uBalls[ i ].xyz - P;
		float d2 = dot( c, c );
		if ( d2 < ${f(AO_REACH ** 2)} ) {
			float inv = inversesqrt( d2 );
			ao *= 1.0 - clamp( dot( N, c ) * inv, 0.0, 1.0 ) * min( 1.0, BALL_R * BALL_R * inv * inv );
		}
		float top = c.y + BALL_R;
		if ( top <= 0.0 ) continue;
		vec2 lo = min( s0 * top, 0.0 ) - BALL_R;
		vec2 hi = max( s1 * top, 0.0 ) + BALL_R;
		if ( any( lessThan( c.xz, lo ) ) || any( greaterThan( c.xz, hi ) ) ) continue;
		if ( ! ready ) {
			ready = true;
			z = vec4( -0.75, -0.25, 0.25, 0.75 ) * LAMP_W - P.z;
			D = sqrt( h * h + z * z );
			a0 = atan( ( -LAMP_L - P.x ) / D );
			a1 = atan( ( LAMP_L - P.x ) / D );
			full = stripF( a1 ) - stripF( a0 );
		}
		vec4 along = ( c.y * h + c.z * z ) / D;
		vec4 off = ( c.z * h - c.y * z ) / D;
		vec4 r2 = max( BALL_R * BALL_R - off * off, 0.0 );
		vec4 mid = atan( vec4( c.x ), max( along, 1e-4 ) );
		vec4 wide = asin( sqrt( min( r2 / ( c.x * c.x + along * along ), 1.0 ) ) );
		vec4 hid = max( stripF( min( mid + wide, a1 ) ) - stripF( max( mid - wide, a0 ) ), 0.0 );
		seen *= 1.0 - min( hid / full, 1.0 );
	}
	float vis = dot( seen, vec4( 0.25 ) );
	for ( int i = 0; i < ${MAX_CAPS}; i ++ ) {
		if ( i >= uCapCount ) break;
		vec3 A = uCapA[ i ].xyz - P;
		vec3 ba = uCapB[ i ].xyz - uCapA[ i ].xyz;
		// Reach of the shadow: nothing further than the rod's height times the flattest ray can matter.
		float baba = dot( ba, ba );
		vec2 flatBa = ba.xz;
		float t = clamp( - dot( A.xz, flatBa ) / max( dot( flatBa, flatBa ), 1e-6 ), 0.0, 1.0 );
		vec3 near = A + ba * t;
		if ( near.y < 0.0 && A.y < 0.0 ) continue;
		if ( length( near.xz ) > 0.05 + max( near.y, 0.0 ) * 1.9 + abs( ba.y ) * 0.5 ) continue;
		float hidden = 0.0;
		float total = 0.0;
		for ( int k = 0; k < 7; k ++ ) {
			vec3 L = vec3( ( float( k ) - 3.0 ) / 3.5 * LAMP_L - P.x, h, - P.z );
			float dist2 = dot( L, L );
			float w = 1.0 / ( dist2 * dist2 );
			float dist = sqrt( dist2 );
			vec3 rd = L / dist;
			float bard = dot( ba, rd );
			float u = clamp( ( bard * dot( rd, A ) - dot( ba, A ) ) / max( baba - bard * bard, 1e-6 ), 0.0, 1.0 );
			vec3 q = A + ba * u;
			float along = dot( q, rd );
			float gap = length( q - rd * along );
			float rad = mix( uCapA[ i ].w, uCapB[ i ].w, u );
			float soft = 0.165 * max( along, 0.0 ) / dist + 0.0008; // the lamp piece as seen through the gap
			float cover = smoothstep( - soft, soft, rad - gap ) - smoothstep( - soft, soft, - rad - gap );
			hidden += w * ( along > 0.0 ? cover : 0.0 );
			total += w;
		}
		vis *= 1.0 - clamp( hidden / total, 0.0, 1.0 );
	}
	return vec2( vis, mix( 0.2, 1.0, ao ) ); // some light always creeps under a ball
}
`;

/**
 * Every lit material: the lamp's area light has no shadow map of its own in Three, so it borrows the one of the
 * spot that sits in the lamp. Must run before the first material compiles.
 */
export function installLampShadow() {
  const chunk = THREE.ShaderChunk;
  if (chunk.lights_fragment_begin.includes('lampShadow')) return;
  const swap = (from, to, name = 'lights_fragment_begin') => {
    if (!chunk[name].includes(from)) throw new Error(`Three shader changed: ${from}`);
    chunk[name] = chunk[name].replace(from, to);
  };
  // LAMP_MATTE: cloth has no mirror-like reflection, so skip the costly lookups for it.
  swap('reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );',
    '#ifndef LAMP_MATTE\n\t\treflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );\n\t\t#endif', 'lights_physical_pars_fragment');
  swap('#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )', '#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular ) && ! defined( LAMP_MATTE )', 'lights_fragment_maps');
  swap('IncidentLight directLight;', `IncidentLight directLight;
float lampShadow = 1.0;
#ifdef LAMP_OCCLUDERS
	vec2 lampSeen = lampOcclusion( vLampWorld, inverseTransformDirection( normal, viewMatrix ), LAMP_SELF );
#else
	vec2 lampSeen = vec2( 1.0 );
#endif`);
  swap('directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;',
    `lampShadow = receiveShadow ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		directLight.color *= lampShadow * lampSeen.x;`);
  // With the area light on, the spot is dark and only its shadow counts: do not shade with it.
  const strike = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const [head, tail] = chunk.lights_fragment_begin.split('directLight.color *= lampShadow * lampSeen.x;');
  chunk.lights_fragment_begin = `${head}directLight.color *= lampShadow * lampSeen.x;${tail.replace(strike, `#if NUM_RECT_AREA_LIGHTS == 0\n\t\t${strike}\n\t\t#endif`)}`;
  swap('rectAreaLight = rectAreaLights[ i ];', `rectAreaLight = rectAreaLights[ i ];
		rectAreaLight.color *= lampShadow * lampSeen.x;`);
}

const patched = new Set();

/**
 * Let a MeshStandardMaterial receive the analytic shadows. `edit(shader)` may change the shader further; `key` must
 * then name the variant, because Three caches programs by it. `self` is the ball id that must not shade itself.
 */
export function receiveLamp(material, { key = 'plain', self = -1, edit } = {}) {
  material.defines.LAMP_SELF = self < 0 ? '-1.0' : 'uSelf';
  if (state.wanted) material.defines.LAMP_OCCLUDERS = '';
  const own = { uSelf: { value: self } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, own);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLampWorld;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvLampWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLampWorld;\nuniform float uSelf;\n${OCCLUSION_GLSL}`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= lampSeen.y;');
    edit?.(shader);
  };
  material.customProgramCacheKey = () => `lamp-${key}`;
  patched.add(material);
  return material;
}

/** Switch between shader shadows and the plain shadow map; recompiles the materials that receive them. */
export function setAnalyticShadows(on) {
  if (state.wanted === on) return;
  state.wanted = on;
  for (const m of patched) {
    if (on) m.defines.LAMP_OCCLUDERS = '';
    else delete m.defines.LAMP_OCCLUDERS;
    m.needsUpdate = true;
  }
}

const _tip = new THREE.Vector3();
const _butt = new THREE.Vector3();
const castState = new WeakMap(); // cue -> last castShadow value written to its parts

function cueCapsule(cue) {
  const [ra, rb] = cue.userData.shadowRadii ?? [0.006, 0.0165];
  cue.updateWorldMatrix(true, false);
  cue.localToWorld(_tip.set(0, 0, 0));
  cue.localToWorld(_butt.set(0, 0, cue.userData.length));
  return { a: _tip, b: _butt, ra, rb };
}

/** Ball positions only; cues stay as last given. */
export function feedBalls(balls) {
  state.fed = true;
  gridData.fill(0);
  let n = 0;
  for (const b of balls) {
    if (!b.active || b.out || n >= MAX_BALLS) continue; // out: down a pocket or on the floor
    markGrid(b.x, R + b.z, -b.y, n);
    uniforms.uBalls.value[n++].set(b.x, R + b.z, -b.y, b.id);
  }
  uniforms.uBallCount.value = n;
  gridMap.needsUpdate = true;
}

/** Set bit `n` in every cell the ball may darken: around itself, and as far as its shadow reaches on the cloth. */
function markGrid(x, y, z, n) {
  const top = Math.min(y + R, LAMP.y - 0.1);
  const k = top / (LAMP.y - top);
  const span = (c, lamp, half, cells) => {
    const lo = Math.min(c - AO_REACH - R, c + (c - lamp) * k - 1.5 * R);
    const hi = Math.max(c + AO_REACH + R, c + (c + lamp) * k + 1.5 * R);
    const cell = (v) => Math.max(0, Math.min(cells - 1, Math.floor((v / (2 * half) + 0.5) * cells)));
    return [cell(lo), cell(hi)];
  };
  const [x0, x1] = span(x, LAMP.halfL, GRID.x, GRID.w);
  const [z0, z1] = span(z, LAMP.halfW, GRID.z, GRID.h);
  for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) gridData[4 * (j * GRID.w + i) + (n >> 3)] |= 1 << (n & 7);
}

/**
 * Per frame: `balls` are engine balls. `extra` holds cues (Object3D from js/cue.js) or plain rods
 * { a, b, ra, rb } with Three world points; at most 4 count. Invisible cues are skipped.
 */
export function feedOccluders(balls, extra = []) {
  feedBalls(balls);
  let c = 0;
  for (const o of extra) {
    if (o.isObject3D && castState.get(o) !== !state.wanted) {
      castState.set(o, !state.wanted);
      o.traverse((m) => { if (m.isMesh) m.castShadow = !state.wanted; });
    }
    if (c >= MAX_CAPS || o.visible === false) continue;
    const { a, b, ra, rb } = o.isObject3D ? cueCapsule(o) : o;
    uniforms.uCapA.value[c].set(a.x, a.y, a.z, ra);
    uniforms.uCapB.value[c++].set(b.x, b.y, b.z, rb ?? ra);
  }
  uniforms.uCapCount.value = c;
}

const tint = (hex) => { const c = new THREE.Color(hex); return `vec3( ${f(c.r)}, ${f(c.g)}, ${f(c.b)} )`; };

/** What a polished ball sees in direction rd from ro. BALL_REFLECT: 0 lamp + room, 1 + table, 2 + other balls. */
export const reflectionGLSL = (ballColors) => /* glsl */ `
#define NOSE vec2( ${f(TABLE.hx)}, ${f(TABLE.hy)} )
uniform vec3 uLampRadiance;
uniform vec3 uClothAlbedo;
#define MIRROR_CLOTH 2.0 // stronger than real, so that the cloth still reads in a black ball on a dim screen
vec3 roomSeen( vec3 ro, vec3 rd ) {
	#ifdef ENVMAP_TYPE_CUBE_UV
		// Aim the lookup at the wall the ray really hits: the map was taken from above the middle of the table.
		vec3 inv = 1.0 / ( rd + step( abs( rd ), vec3( 1e-5 ) ) * 1e-5 );
		vec3 t = max( ( vec3( ${f(-ROOM.hx)}, ${f(ROOM.floorY)}, ${f(-ROOM.hz)} ) - ro ) * inv, ( vec3( ${f(ROOM.hx)}, ${f(ROOM.floorY + ROOM.height)}, ${f(ROOM.hz)} ) - ro ) * inv );
		vec3 hit = ro + rd * min( t.x, min( t.y, t.z ) );
		return textureCubeUV( envMap, normalize( hit - vec3( ${ROOM.bake.map(f).join(', ')} ) ), 0.08 ).rgb * envMapIntensity;
	#else
		return vec3( 0.02 );
	#endif
}
vec3 lampSeenIn( vec3 ro, vec3 rd, vec3 back ) {
	vec2 q = abs( ro.xz + rd.xz * ( LAMP_Y - ro.y ) / rd.y ) - vec2( LAMP_L, LAMP_W );
	vec2 e = max( fwidth( q ), 0.012 );
	vec2 m = smoothstep( e, - e, q );
	float acrossGlow = 0.72 + 0.28 * smoothstep( 0.0, 0.12, - q.y );
	return mix( back, uLampRadiance * acrossGlow, m.x * m.y );
}
float lampIrradiance( vec2 p, float y ) {
	float h = LAMP_Y - y;
	float D2 = h * h + p.y * p.y;
	float D = sqrt( D2 );
	return 2.0 * LAMP_W * h * h / ( D2 * D ) * ( stripF1( atan( ( LAMP_L - p.x ) / D ) ) - stripF1( atan( ( - LAMP_L - p.x ) / D ) ) );
}
#if BALL_REFLECT > 1
vec3 ballTint( float id ) {
	${ballColors.map((c, i) => `if ( id < ${i}.5 ) return ${tint(i >= 9 ? '#e8dcc4' : c)};`).join('\n\t')}
	return vec3( 1.0 );
}
#endif
// The cloth under the ball is in the ball's own shadow.
float ownShade( vec3 ro, vec3 rd, vec3 centre ) {
	return smoothstep( 0.3, 1.5, length( ro.xz - rd.xz * ro.y / rd.y - centre.xz ) / BALL_R );
}
vec3 seenByBall( vec3 ro, vec3 rd, vec3 centre, float self ) {
	vec3 lampE = uLampRadiance * RECIPROCAL_PI;
	#if BALL_REFLECT > 1
		float best = 1e3;
		vec4 ball = vec4( 0.0 );
		for ( int i = 0; i < ${MAX_BALLS}; i ++ ) {
			if ( i >= uBallCount ) break;
			if ( uBalls[ i ].w == self ) continue;
			vec3 oc = ro - uBalls[ i ].xyz;
			float b = dot( oc, rd );
			float disc = b * b - dot( oc, oc ) + BALL_R * BALL_R;
			if ( b > 0.0 || disc < 0.0 ) continue;
			float t = - b - sqrt( disc );
			if ( t > 0.0 && t < best ) { best = t; ball = uBalls[ i ]; }
		}
		if ( best < 1e2 ) {
			vec3 p = ro + rd * best;
			vec3 n = ( p - ball.xyz ) / BALL_R;
			vec3 lit = lampE * lampIrradiance( p.xz, p.y ) * ( 0.5 + 0.5 * n.y ) * ( 0.5 + 0.5 * n.y );
			vec3 glint = lampSeenIn( p, normalize( vec3( 0.0, 1e-3, 0.0 ) + max( reflect( rd, n ), vec3( -1.0, 1e-3, -1.0 ) ) ), vec3( 0.0 ) ) * 0.05;
			return ballTint( ball.w ) * ( lit + 0.02 ) + glint;
		}
	#endif
	#if BALL_REFLECT > 0
		vec2 edge = ( sign( rd.xz ) * NOSE - ro.xz ) / ( rd.xz + step( abs( rd.xz ), vec2( 1e-5 ) ) * 1e-5 );
		float tEdge = min( edge.x, edge.y );
		float yEdge = ro.y + rd.y * tEdge;
		if ( yEdge < 0.0 ) {
			vec3 p = ro - rd * ro.y / rd.y;
			float seen = ownShade( ro, rd, centre );
			#if BALL_REFLECT > 1 && defined( LAMP_OCCLUDERS )
				seen = lampOcclusion( p, vec3( 0.0, 1.0, 0.0 ), -1.0 ).x;
			#endif
			return MIRROR_CLOTH * uClothAlbedo * ( lampE * lampIrradiance( p.xz, 0.0 ) * seen + 0.03 );
		}
		if ( yEdge < 0.05 ) {
			vec3 p = ro + rd * tEdge;
			return MIRROR_CLOTH * uClothAlbedo * lampE * lampIrradiance( p.xz, p.y ) * mix( 0.25, 0.75, yEdge / 0.05 );
		}
	#endif
	vec3 back = roomSeen( ro, rd );
	#if BALL_REFLECT == 0
		if ( rd.y < 0.0 ) return back * ownShade( ro, rd, centre );
	#endif
	return rd.y > 0.02 ? lampSeenIn( ro, rd, back ) : back;
}
`;

/**
 * Shader edit for the outside of the table. The environment map is taken above the cloth, so whatever looks down or out
 * would mirror cloth where the room's floor is: look at the walls instead.
 */
export const flankEdit = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment
    .replace('vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );', 'vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );\nworldNormal = normalize( vec3( worldNormal.x, abs( worldNormal.y ) + 0.7, worldNormal.z ) );')
    .replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );', 'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );\nreflectVec.y = abs( reflectVec.y ) + 0.15;'));
};

/** Shader edit for the cloth: no plastic shine, a faint fuzz at grazing angles, dirt and chalk, shade by the rails. */
export const clothEdit = (macroMap, fuzz) => (shader) => {
  const onBed = !!macroMap;
  shader.uniforms.uMacro = { value: macroMap };
  shader.uniforms.uFuzz = { value: fuzz.map };
  const { hx, hy } = TABLE;
  // Round each pocket mouth, where no cushion stands over the cloth.
  const corner = { x: hx + 0.02, y: hy + 0.02, r: 0.088 };
  const side = { y: hy + 0.03, r: 0.072 };
  shader.fragmentShader = shader.fragmentShader
    .replace('uniform float uSelf;', 'uniform float uSelf;\nuniform sampler2D uMacro;\nuniform sampler2D uFuzz;')
    .replace('#include <map_fragment>', `#include <map_fragment>
	${onBed ? `vec4 macro = texture2D( uMacro, vLampWorld.xz / vec2( ${f(2 * hx + 0.12)}, ${f(2 * hy + 0.12)} ) + 0.5 );
	diffuseColor.rgb *= 0.5 + macro.r;
	diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.30, 0.42, 0.50 ), macro.g );` : ''}
	#ifdef CLOTH_FUZZ
		diffuseColor.rgb *= 0.78 + 0.44 * texture2D( uFuzz, vMapUv * ${f(fuzz.tile / 0.17)} ).r; // loose fibres, uneven dye
	#endif`)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
	${onBed ? `vec2 toRail = vec2( ${f(hx)}, ${f(hy)} ) - abs( vLampWorld.xz );
	float mouth = min( length( abs( vLampWorld.xz ) - vec2( ${f(corner.x)}, ${f(corner.y)} ) ) - ${f(corner.r)}, length( abs( vLampWorld.xz ) - vec2( 0.0, ${f(side.y)} ) ) - ${f(side.r)} );
	float railShade = 1.0 - smoothstep( -0.01, 0.03, mouth ) * 0.62 * exp( - max( min( toRail.x, toRail.y ), 0.0 ) / 0.017 );
	reflectedLight.indirectDiffuse *= railShade;
	reflectedLight.directDiffuse *= mix( 1.0, railShade, 0.6 );` : ''}
	vec3 fuzzLight = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) / max( diffuseColor.rgb, vec3( 0.004 ) );
	float graze = 1.0 - saturate( dot( normalize( vViewPosition ), normal ) );
	reflectedLight.directSpecular = fuzzLight * vec3( 0.016, 0.026, 0.021 ) * graze * graze * graze;
	reflectedLight.indirectSpecular = vec3( 0.0 );`);
};
