// The visual stage: one renderer, one scene, one camera.
//
// It owns the sky gradient, the sun, the drifting cloud ring, the Sky Beacon,
// the two world meshes (terrain plus glowing crystals) and the blinking overlay
// that warns a tile is about to fall into the void. Game logic never touches
// three.js: it asks this module to rebuild the world view or to mark a column.
//
// The lighting is deliberately generous from below. The inverted isle's walking
// surface faces the world's floor, where a sun overhead would leave it in
// shadow, so a cool underglow, a violet seam light and a bright hemisphere fill
// pick it out and keep the twist readable at a glance.

import * as THREE from 'three';
import { buildTerrainGeometry, crystalCentres } from './voxel-mesh.js';
import { paintTile, paintGlow } from './procedural-textures.js';
import { BEACON, FLIP_PLANE_Y } from './settings.js';

function paintSkyGradient() {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 256, 0, 0);
  gradient.addColorStop(0, '#d8f0fb');
  gradient.addColorStop(0.26, '#93d1ef');
  gradient.addColorStop(0.58, '#4d9fe4');
  gradient.addColorStop(1, '#2453a8');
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
  renderer.toneMappingExposure = 1.14;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc4e6f7, 115, 300);

  const camera = new THREE.PerspectiveCamera(
    74,
    window.innerWidth / window.innerHeight,
    0.1,
    620,
  );
  camera.rotation.order = 'YXZ';

  // Sky dome, painted as a vertical gradient instead of downloading an image.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(320, 24, 16),
    new THREE.MeshBasicMaterial({
      map: paintSkyGradient(),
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
  sunDisc.position.set(150, 190, -140);
  sunDisc.scale.set(88, 88, 1);
  scene.add(sunDisc);

  // --- Light rig ----------------------------------------------------------
  // Broad sky fill. The ground colour is a bright cool lilac rather than a dark
  // one: a downward-facing normal samples it, and that is exactly the inverted
  // isle's meadow, so a dark ground colour would hide the island we want seen.
  scene.add(new THREE.HemisphereLight(0xf2fbff, 0xc6d8ff, 1.4));
  scene.add(new THREE.AmbientLight(0xffffff, 0.3));

  const sun = new THREE.DirectionalLight(0xfff4dc, 2.7);
  sun.position.set(44, 74, 28);
  sun.target.position.set(0, -4, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -46;
  sun.shadow.camera.right = 46;
  sun.shadow.camera.top = 46;
  sun.shadow.camera.bottom = -46;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 210;
  sun.shadow.bias = -0.0008;
  scene.add(sun, sun.target);

  // The underglow: a cool light shining up from below the inverted isle, plus a
  // warmer bounce, so its meadow and its rock both stay readable.
  const underglow = new THREE.DirectionalLight(0xb8f6ff, 2.05);
  underglow.position.set(-20, -62, 16);
  underglow.target.position.set(0, -24, 0);
  scene.add(underglow, underglow.target);

  const bounce = new THREE.DirectionalLight(0xffddb4, 0.85);
  bounce.position.set(18, -46, -26);
  bounce.target.position.set(0, -20, 0);
  scene.add(bounce, bounce.target);

  // Two coloured lifts in the gap itself, as if the crystal seam glowed upward.
  const crystalLight = new THREE.PointLight(0xb266ff, 52, 64, 1.7);
  crystalLight.position.set(0, -19, 0);
  scene.add(crystalLight);

  const seamLight = new THREE.PointLight(0x6ff3e4, 24, 46, 1.8);
  seamLight.position.set(-9, -17.5, 7);
  scene.add(seamLight);

  // --- Drifting decorative clouds ----------------------------------------
  const cloudMaterial = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.93,
  });
  const cloudGeometry = new THREE.BoxGeometry(1, 1, 1);
  const CLOUD_COUNT = 28;
  const cloudField = new THREE.InstancedMesh(cloudGeometry, cloudMaterial, CLOUD_COUNT);
  cloudField.frustumCulled = false;
  const clouds = [];
  for (let i = 0; i < CLOUD_COUNT; i += 1) {
    // A wide ring well outside the islands: scenery, never a platform in the way.
    const angle = (i / CLOUD_COUNT) * Math.PI * 2 + 0.4;
    const radius = 76 + ((i * 11) % 34);
    clouds.push({
      x: Math.cos(angle) * radius,
      y: 26 + ((i * 13) % 30),
      z: Math.sin(angle) * radius,
      width: 3 + ((i * 7) % 5),
      speed: 0.28 + (i % 5) * 0.1,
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
      opacity: 0.04,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  beam.position.y = 10;
  beacon.add(beam);

  const beaconLight = new THREE.PointLight(0x41e9ff, 22, 26, 1.7);
  beaconLight.position.y = 3.4;
  beacon.add(beaconLight);

  beacon.position.set(BEACON.x, BEACON.y, BEACON.z);
  scene.add(beacon);

  // --- World meshes -------------------------------------------------------
  const terrainMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  const shardTexture = paintTile('shard');
  const shardMaterial = new THREE.MeshStandardMaterial({
    map: shardTexture,
    emissive: 0x9a4bff,
    emissiveMap: shardTexture,
    emissiveIntensity: 1.7,
    roughness: 0.3,
    metalness: 0.1,
  });
  const shardBox = new THREE.BoxGeometry(1.002, 1.002, 1.002);

  // A soft additive bloom at every crystal so the seam glows from a distance
  // instead of reading as flat tiles.
  const bloomMaterial = new THREE.PointsMaterial({
    map: paintGlow(),
    color: 0xd39bff,
    size: 2.5,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  let terrain = null;
  let shards = null;
  let bloom = null;
  let crystalCount = 0;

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
    crystalCount = centres.length;

    if (shards) {
      scene.remove(shards);
      shards.dispose();
    }
    shards = new THREE.InstancedMesh(shardBox, shardMaterial, Math.max(1, centres.length));
    shards.castShadow = true;
    const placement = new THREE.Matrix4();
    centres.forEach(([x, y, z], index) => {
      placement.makeTranslation(x, y, z);
      shards.setMatrixAt(index, placement);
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
      // The lower seam is seen from below; a crystal placed above the gap is
      // seen from above.
      bloomPoints.push(x, y + (y < FLIP_PLANE_Y ? -0.42 : 0.42), z);
    }
    const bloomGeometry = new THREE.BufferGeometry();
    bloomGeometry.setAttribute('position', new THREE.Float32BufferAttribute(bloomPoints, 3));
    bloom = new THREE.Points(bloomGeometry, bloomMaterial);
    bloom.frustumCulled = false;
    scene.add(bloom);
  }

  // --- Decay warning overlay ---------------------------------------------
  // A hot additive shell over the cells that are blinking. It is a warning, not
  // a block: the terrain underneath is unchanged until the column is removed.
  const crackGeometry = new THREE.BoxGeometry(1.06, 1.06, 1.06);
  const crackMaterial = new THREE.MeshBasicMaterial({
    color: 0xff5f7f,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const crackField = new THREE.InstancedMesh(crackGeometry, crackMaterial, 16);
  crackField.count = 0;
  crackField.frustumCulled = false;
  scene.add(crackField);

  const crackLight = new THREE.PointLight(0xff6a5a, 0, 12, 1.6);
  crackLight.visible = false;
  scene.add(crackLight);

  let crackCells = [];
  const crackMatrix = new THREE.Matrix4();

  function setCrackCells(cells) {
    crackCells = cells.slice(0, 16);
    crackCells.forEach((cell, index) => {
      crackMatrix.makeTranslation(cell.x + 0.5, cell.y + 0.5, cell.z + 0.5);
      crackField.setMatrixAt(index, crackMatrix);
    });
    crackField.count = crackCells.length;
    crackField.instanceMatrix.needsUpdate = true;

    if (crackCells.length > 0) {
      const first = crackCells[0];
      crackLight.position.set(first.x + 0.5, first.y + 0.5, first.z + 0.5);
      crackLight.visible = true;
    } else {
      crackLight.visible = false;
      crackLight.intensity = 0;
    }
  }

  // On victory the beacon burns brighter and its beam widens.
  let lit = false;
  function setBeaconLit(value) {
    lit = value;
    beaconLamp.emissive.set(value ? 0x8affd9 : 0x14b9d8);
    beaconLamp.emissiveIntensity = value ? 2.2 : 1.1;
    beaconGem.material.emissive.set(value ? 0xffe28c : 0x3cd9ef);
    beam.material.color.set(value ? 0xffe6a0 : 0x49dcff);
    beaconLight.color.set(value ? 0xffd166 : 0x41e9ff);
  }

  // --- Per-frame decoration ----------------------------------------------
  let elapsed = 0;

  function animate(dt) {
    elapsed += dt;

    clouds.forEach((cloud, index) => {
      cloud.x += cloud.speed * dt;
      if (cloud.x > 110) cloud.x = -110;
      cloudPosition.set(cloud.x, cloud.y, cloud.z);
      cloudScale.set(cloud.width, cloud.width * 0.32, cloud.width * 0.7);
      cloudMatrix.compose(cloudPosition, cloudRotation, cloudScale);
      cloudField.setMatrixAt(index, cloudMatrix);
    });
    cloudField.instanceMatrix.needsUpdate = true;

    beaconGem.rotation.y += dt * 1.8;
    beaconGem.position.y = 3.65 + Math.sin(elapsed * 2.1) * 0.16;
    haloRing.rotation.z += dt * 0.9;
    beam.material.opacity = (lit ? 0.075 : 0.034) + Math.sin(elapsed * 1.5) * 0.012;
    shardMaterial.emissiveIntensity = 1.55 + Math.sin(elapsed * 3.2) * 0.35;
    crystalLight.intensity = 48 + Math.sin(elapsed * 2.4) * 9;
    seamLight.intensity = 22 + Math.sin(elapsed * 3.0 + 1.2) * 5;

    // A hard, fast pulse is what makes a warning tile read as "about to go".
    const beat = 0.5 + 0.5 * Math.sin(elapsed * 11);
    crackMaterial.opacity = 0.2 + beat * 0.5;
    if (crackCells.length > 0) crackLight.intensity = 5 + beat * 13;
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
    setBeaconLit,
    setCrackCells,
    animate,
    render: () => renderer.render(scene, camera),
    stats: () => ({
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      crystals: crystalCount,
      cracks: crackCells.length,
    }),
  };
}
