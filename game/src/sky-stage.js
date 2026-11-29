// The visual stage: one renderer, one scene, one camera. It owns the sky, the
// light rig, the drifting clouds, the Sky Beacon, and the two meshes that show
// the block world (terrain plus glowing crystals). Game logic never touches
// three.js directly; it asks this module to rebuild the world view.
//
// Lighting is deliberately generous from below: the upside-down isle's walking
// surface faces down, so a warm sun alone would leave it in shadow. A cool
// underglow and a bright hemisphere fill pick it out, which keeps the twist
// readable at a glance.

import * as THREE from 'three';
import { buildTerrainGeometry, crystalCentres } from './voxel-mesh.js';
import { paintTile, paintGlow } from './procedural-textures.js';
import { BEACON, GAP_CENTRE_Y } from './settings.js';

function paintSky() {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 256, 0, 0);
  gradient.addColorStop(0, '#cbe8f8');
  gradient.addColorStop(0.28, '#8ecfef');
  gradient.addColorStop(0.6, '#4a9ee4');
  gradient.addColorStop(1, '#2251a6');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 4, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xb7ddf2, 78, 230);

  const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.1, 520);
  camera.rotation.order = 'YXZ';

  // Sky dome, painted as a vertical gradient rather than a texture download.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(260, 24, 16),
    new THREE.MeshBasicMaterial({
      map: paintSky(),
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  scene.add(sky);

  const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({
    map: paintGlow(),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  }));
  sunDisc.position.set(130, 165, -120);
  sunDisc.scale.set(78, 78, 1);
  scene.add(sunDisc);

  // --- Light rig ----------------------------------------------------------
  // Broad fill from the sky, with a plum ground colour so upward-facing rock on
  // the lower isle does not go dead grey.
  scene.add(new THREE.HemisphereLight(0xecf7ff, 0x9fb4cc, 1.0));
  scene.add(new THREE.AmbientLight(0xffffff, 0.22));

  const sun = new THREE.DirectionalLight(0xfff4dc, 2.9);
  sun.position.set(38, 62, 24);
  sun.target.position.set(0, -4, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -34;
  sun.shadow.camera.right = 34;
  sun.shadow.camera.top = 34;
  sun.shadow.camera.bottom = -34;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 180;
  sun.shadow.bias = -0.0007;
  scene.add(sun, sun.target);

  // The underglow: a cool light shining up from below the lower isle, plus a
  // warmer bounce, so both the rock and its grass rim stay readable.
  const underglow = new THREE.DirectionalLight(0xa8f0ff, 1.35);
  underglow.position.set(-16, -52, 12);
  underglow.target.position.set(0, -26, 0);
  scene.add(underglow, underglow.target);

  const bounce = new THREE.DirectionalLight(0xffd9ac, 0.55);
  bounce.position.set(14, -38, -22);
  bounce.target.position.set(0, -22, 0);
  scene.add(bounce, bounce.target);

  const crystalLight = new THREE.PointLight(0xa855f7, 30, 46, 1.7);
  crystalLight.position.set(0, -19, 0);
  scene.add(crystalLight);

  // --- Drifting decorative clouds ----------------------------------------
  const cloudMaterial = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
  });
  const cloudGeometry = new THREE.BoxGeometry(1, 1, 1);
  const CLOUD_COUNT = 20;
  const cloudField = new THREE.InstancedMesh(cloudGeometry, cloudMaterial, CLOUD_COUNT);
  cloudField.frustumCulled = false;
  const clouds = [];
  for (let i = 0; i < CLOUD_COUNT; i++) {
    // Ring them well outside the isles so a cloud never sits in the isles'
    // silhouette; they are scenery, not platforms.
    const angle = (i / CLOUD_COUNT) * Math.PI * 2 + 0.4;
    const radius = 58 + ((i * 7) % 26);
    clouds.push({
      x: Math.cos(angle) * radius,
      y: 22 + ((i * 9) % 22),
      z: Math.sin(angle) * radius,
      width: 2 + ((i * 7) % 4),
      speed: 0.3 + (i % 5) * 0.11,
    });
  }
  scene.add(cloudField);

  const cloudMatrix = new THREE.Matrix4();
  const cloudRotation = new THREE.Quaternion();
  const cloudScale = new THREE.Vector3();
  const cloudPosition = new THREE.Vector3();

  // --- Sky Beacon ---------------------------------------------------------
  const beacon = new THREE.Group();
  const metal = new THREE.MeshLambertMaterial({ color: 0x737884 });
  const beaconLamp = new THREE.MeshStandardMaterial({
    color: 0x36e3f2,
    emissive: 0x14b9d8,
    emissiveIntensity: 1.1,
    roughness: 0.24,
    metalness: 0.15,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 0.5, 12), metal);
  plinth.position.y = 0.25;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  beacon.add(plinth);

  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.5, 2.6, 12), beaconLamp);
  column.position.y = 1.8;
  column.castShadow = true;
  beacon.add(column);

  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.1, 8, 24), beaconLamp);
  haloRing.rotation.x = Math.PI / 2;
  haloRing.position.y = 1.15;
  beacon.add(haloRing);

  const beaconGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.64),
    new THREE.MeshStandardMaterial({
      color: 0xc9f7ff,
      emissive: 0x3cd9ef,
      emissiveIntensity: 1.35,
      roughness: 0.14,
    }),
  );
  beaconGem.position.y = 3.65;
  beaconGem.name = 'beaconGem';
  beacon.add(beaconGem);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.8, 18, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x49dcff,
      transparent: true,
      opacity: 0.035,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  beam.position.y = 10;
  beacon.add(beam);

  const beaconLight = new THREE.PointLight(0x41e9ff, 20, 22, 1.7);
  beaconLight.position.y = 3.4;
  beacon.add(beaconLight);

  beacon.position.set(BEACON.x, BEACON.y, BEACON.z);
  scene.add(beacon);

  // --- World meshes -------------------------------------------------------
  const terrainMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  const shardTexture = paintTile('shard');
  const shardMaterial = new THREE.MeshStandardMaterial({
    map: shardTexture,
    emissive: 0x8a3bf5,
    emissiveMap: shardTexture,
    emissiveIntensity: 1.5,
    roughness: 0.3,
    metalness: 0.1,
  });
  const shardBox = new THREE.BoxGeometry(1.002, 1.002, 1.002);

  // A soft additive bloom at every crystal, offset toward the face that can be
  // seen, so the seam glows from a distance instead of reading as flat tiles.
  const bloomMaterial = new THREE.PointsMaterial({
    map: paintGlow(),
    color: 0xc98bff,
    size: 2.1,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  let terrain = null;
  let shards = null;
  let bloom = null;

  function refreshWorld(world, atlas) {
    if (terrainMaterial.map !== atlas.texture) {
      terrainMaterial.map = atlas.texture;
      terrainMaterial.needsUpdate = true;
    }

    const geometry = buildTerrainGeometry(world, atlas);
    if (terrain) {
      scene.remove(terrain);
      terrain.geometry.dispose();
    }
    terrain = new THREE.Mesh(geometry, terrainMaterial);
    terrain.castShadow = true;
    terrain.receiveShadow = true;
    scene.add(terrain);

    const centres = crystalCentres(world);
    if (shards) {
      scene.remove(shards);
      shards.dispose();
    }
    shards = new THREE.InstancedMesh(shardBox, shardMaterial, Math.max(1, centres.length));
    shards.castShadow = true;
    const placement = new THREE.Matrix4();
    centres.forEach(([x, y, z], i) => {
      placement.makeTranslation(x, y, z);
      shards.setMatrixAt(i, placement);
    });
    shards.count = centres.length;
    shards.instanceMatrix.needsUpdate = true;
    scene.add(shards);

    if (bloom) {
      scene.remove(bloom);
      bloom.geometry.dispose();
    }
    const bloomPoints = [];
    for (const [x, y, z] of centres) {
      // The lower seam is seen from below; the odd placed crystal above the gap
      // is seen from above.
      bloomPoints.push(x, y + (y < GAP_CENTRE_Y ? -0.42 : 0.42), z);
    }
    const bloomGeometry = new THREE.BufferGeometry();
    bloomGeometry.setAttribute('position', new THREE.Float32BufferAttribute(bloomPoints, 3));
    bloom = new THREE.Points(bloomGeometry, bloomMaterial);
    bloom.frustumCulled = false;
    scene.add(bloom);
  }

  // --- Per-frame decoration ----------------------------------------------
  let elapsed = 0;

  function animate(dt) {
    elapsed += dt;

    clouds.forEach((cloud, i) => {
      cloud.x += cloud.speed * dt;
      if (cloud.x > 64) cloud.x = -64;
      cloudPosition.set(cloud.x, cloud.y, cloud.z);
      cloudScale.set(cloud.width, cloud.width * 0.32, cloud.width * 0.7);
      cloudMatrix.compose(cloudPosition, cloudRotation, cloudScale);
      cloudField.setMatrixAt(i, cloudMatrix);
    });
    cloudField.instanceMatrix.needsUpdate = true;

    beaconGem.rotation.y += dt * 1.8;
    beaconGem.position.y = 3.65 + Math.sin(elapsed * 2.1) * 0.16;
    haloRing.rotation.z += dt * 0.9;
    beam.material.opacity = 0.032 + Math.sin(elapsed * 1.5) * 0.012;
    shardMaterial.emissiveIntensity = 1.4 + Math.sin(elapsed * 3.2) * 0.35;
    crystalLight.intensity = 26 + Math.sin(elapsed * 2.4) * 6;
  }

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', resize);

  return {
    renderer,
    scene,
    camera,
    beacon,
    beaconGem,
    refreshWorld,
    animate,
    render: () => renderer.render(scene, camera),
    stats: () => ({
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
    }),
  };
}
