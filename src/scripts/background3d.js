import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

const MODEL_URL = "/models/orbital-core.glb";
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function hasWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

function readPalette() {
  const root = document.documentElement;
  const styles = getComputedStyle(root);
  const read = (name, fallback) =>
    (styles.getPropertyValue(name) || "").trim() || fallback;
  const light = root.getAttribute("data-theme") === "light";
  return {
    light,
    accent: read("--accent-color", "#06b6d4"),
    ring: read(light ? "--text-secondary" : "--text-tertiary", "#94a3b8"),
    core: "#060c16",
  };
}

function makeEnvironmentTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) return null;

  const sky = context.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, "#8fd4ee");
  sky.addColorStop(0.38, "#0d3d52");
  sky.addColorStop(0.6, "#03131d");
  sky.addColorStop(1, "#010409");
  context.fillStyle = sky;
  context.fillRect(0, 0, 512, 256);

  const key = context.createRadialGradient(330, 76, 0, 330, 76, 150);
  key.addColorStop(0, "rgba(214,248,255,0.9)");
  key.addColorStop(0.45, "rgba(38,170,210,0.3)");
  key.addColorStop(1, "rgba(0,0,0,0)");
  context.fillStyle = key;
  context.fillRect(0, 0, 512, 256);

  const fill = context.createRadialGradient(120, 160, 0, 120, 160, 150);
  fill.addColorStop(0, "rgba(24,82,128,0.45)");
  fill.addColorStop(1, "rgba(0,0,0,0)");
  context.fillStyle = fill;
  context.fillRect(0, 0, 512, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeGlowTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const gradient = context.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2
  );
  gradient.addColorStop(0, "rgba(255,255,255,0.85)");
  gradient.addColorStop(0.34, "rgba(255,255,255,0.24)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export async function initBackground3D(canvas) {
  if (!(canvas instanceof HTMLCanvasElement) || !hasWebGL()) return;

  const host = canvas.parentElement;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  let renderer;

  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
  } catch {
    return;
  }

  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(37, 1, 0.1, 80);
  const world = new THREE.Group();
  scene.add(world);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const sourceEnvironment = makeEnvironmentTexture();
  if (sourceEnvironment) {
    scene.environment = pmrem.fromEquirectangular(sourceEnvironment).texture;
    sourceEnvironment.dispose();
  }
  scene.environmentIntensity = 0.55;
  pmrem.dispose();

  const palette = readPalette();
  const materials = {
    wires: [],
    innerWire: null,
    rings: [],
    nodes: [],
    halos: [],
    nodeHalos: [],
    dust: null,
  };
  let coreMaterial = null;
  let monogramMaterial = null;
  let monogramSource = null;
  let brand = null;
  let rootNode = null;
  const brandCenter = new THREE.Vector3();
  const toCamera = new THREE.Vector3();
  const anchorNdc = new THREE.Vector3();
  const anchorDir = new THREE.Vector3();

  const mobile = window.innerWidth < 768;
  const bloomEnabled = !mobile;
  const composer = bloomEnabled ? new EffectComposer(renderer) : null;
  const bloomPass = bloomEnabled
    ? new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.65, 0.68)
    : null;
  if (composer && bloomPass) {
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  }
  let bloomActive = true;

  function draw() {
    if (composer && bloomActive && !composerBroken) {
      try {
        composer.render();
        return;
      } catch {
        composerBroken = true;
        bloomActive = false;
      }
    }
    renderer.render(scene, camera);
  }

  function downgradeQuality() {
    bloomActive = false;
    renderer.setPixelRatio(Math.min(renderer.getPixelRatio(), 1.25));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (composer) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(window.innerWidth, window.innerHeight);
    }
  }

  const glowTexture = makeGlowTexture();
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: palette.accent,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  glow.scale.setScalar(9.5);
  glow.position.set(0, 0, -1.8);
  world.add(glow);

  const dustCount = window.innerWidth < 768 ? 60 : 110;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i += 1) {
    const radius = 4.5 + Math.random() * 7.5;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    dustPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * radius;
    dustPositions[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * radius * 0.62;
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 9 - 1;
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(dustPositions, 3)
  );
  const dustMaterial = new THREE.PointsMaterial({
    color: palette.accent,
    size: 0.075,
    map: glowTexture,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const dust = new THREE.Points(dustGeometry, dustMaterial);
  scene.add(dust);
  materials.dust = dustMaterial;

  const hemisphere = new THREE.HemisphereLight(0xbfe8ff, 0x020617, 0.32);
  scene.add(hemisphere);
  const key = new THREE.DirectionalLight(0xe0f2fe, 3.4);
  key.position.set(5, 7, 8);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x7dd3fc, 0.5);
  fill.position.set(-6, -3, 5);
  scene.add(fill);
  const rim = new THREE.PointLight(0x22d3ee, 38, 30, 2);
  rim.position.set(-3.5, 2.5, 4);
  scene.add(rim);
  const back = new THREE.DirectionalLight(0x38bdf8, 0.9);
  back.position.set(-3, 6, -7);
  scene.add(back);

  let gltf;
  try {
    gltf = await new GLTFLoader().loadAsync(MODEL_URL);
  } catch {
    return;
  }

  const model = gltf.scene;
  const accent = () => new THREE.Color(readPalette().accent);

  let modelSpan = 6.4;
  model.updateMatrixWorld(true);
  modelSpan = new THREE.Box3()
    .setFromObject(model)
    .getBoundingSphere(new THREE.Sphere()).radius * 2;
  if (!Number.isFinite(modelSpan) || modelSpan <= 0) modelSpan = 6.4;

  model.traverse((child) => {
    if (!child.isMesh) return;
    child.frustumCulled = false;
    const name = child.name;

    if (name === "Monogram") {
      monogramSource = child;
      child.visible = false;
      return;
    }

    if (name === "Core") {
      coreMaterial = new THREE.MeshStandardMaterial({
        color: palette.core,
        metalness: palette.light ? 0 : 0.45,
        roughness: palette.light ? 0.85 : 0.42,
        envMapIntensity: palette.light ? 0 : 0.45,
        flatShading: true,
        emissive: accent(),
        emissiveIntensity: 0.03,
      });
      child.material = coreMaterial;
      return;
    }

    if (name === "Cage" || name === "InnerCage") {
      const material = new THREE.MeshBasicMaterial({
        color: accent(),
        transparent: true,
        opacity: name === "Cage" ? 0.62 : 0.22,
        depthWrite: false,
      });
      child.material = material;
      materials.wires.push(material);
      if (name === "InnerCage") materials.innerWire = material;

      const halo = new THREE.Mesh(
        child.geometry,
        new THREE.MeshBasicMaterial({
          color: accent(),
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.setScalar(1.004);
      halo.frustumCulled = false;
      child.add(halo);
      materials.halos.push(halo.material);
      return;
    }

    if (name.startsWith("Ring")) {
      const material = new THREE.MeshStandardMaterial({
        color: palette.ring,
        metalness: 0.15,
        roughness: 0.35,
        emissive: accent(),
        emissiveIntensity: 0.12,
        transparent: true,
        opacity: 0.85,
      });
      child.material = material;
      materials.rings.push(material);
      return;
    }

    if (name.startsWith("Node")) {
      const material = new THREE.MeshBasicMaterial({
        color: accent(),
        transparent: true,
        opacity: 1,
      });
      child.material = material;
      materials.nodes.push(material);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: accent(),
          transparent: true,
          opacity: 0.4,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      halo.scale.setScalar(0.5);
      child.add(halo);
      materials.nodeHalos.push(halo.material);
    }
  });

  world.add(model);
  rootNode = model.getObjectByName("OrbitalSculpture") || model;

  if (monogramSource) {
    monogramMaterial = new THREE.MeshStandardMaterial({
      color: palette.light ? "#f8fafc" : "#0a3945",
      metalness: palette.light ? 0 : 0.2,
      roughness: palette.light ? 0.7 : 0.26,
      envMapIntensity: palette.light ? 0.2 : 0.55,
      emissive: palette.light ? "#e0f2fe" : accent(),
      emissiveIntensity: palette.light ? 0.25 : 1.7,
      side: THREE.DoubleSide,
    });
    const monogramMesh = new THREE.Mesh(
      monogramSource.geometry,
      monogramMaterial
    );
    monogramMesh.frustumCulled = false;
    brand = new THREE.Group();
    brand.add(monogramMesh);

    scene.add(brand);
  }

  const mixer = new THREE.AnimationMixer(model);
  gltf.animations.forEach((clip) => mixer.clipAction(clip).play());

  let frameId = 0;
  let lastTime = 0;
  let running = false;
  let contextLost = false;
  let composerBroken = false;
  let measuredFrames = 0;
  let slowFrames = 0;
  let qualitySettled = false;
  let revealed = false;
  let target = 0;
  let current = 0;
  let spin = 0;
  let spinVelocity = 0;
  let lastTarget = 0;
  let pointerX = 0;
  let pointerY = 0;
  let smoothX = 0;
  let smoothY = 0;
  let energy = 0;
  let glowBase = 0.14;
  let baseZ = 9;
  let baseScale = 0.9;
  let compactViewport = mobile;
  let wideLayout = false;
  let anchorCenterX = 0.84;
  let anchorCenterY = 0.2;

  function readScroll() {
    const max = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    target = clamp(window.scrollY / max, 0, 1);
  }

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const mobile = width < 768;
    compactViewport = mobile;
    wideLayout = width >= 1280;
    const dpr = Math.min(
      window.devicePixelRatio || 1,
      mobile ? 1.5 : bloomEnabled ? 1.6 : 1.8
    );

    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (composer) {
      composer.setPixelRatio(dpr);
      composer.setSize(width, height);
      bloomActive = !readPalette().light && width >= 768;
    }

    baseZ = mobile ? 10.6 : 9;

    let targetPx = mobile
      ? Math.min(width * 0.45, height * 0.22)
      : Math.max(width, height) * 0.25;
    if (wideLayout) {
      const mainContent = document.getElementById("main-content");
      const contentSection = mainContent?.querySelector(":scope > section");
      const contentRight = contentSection
        ? mainContent.getBoundingClientRect().right -
          (Number.parseFloat(getComputedStyle(contentSection).paddingRight) || 0)
        : width * 0.78;
      const rightRail = Math.max(0, width - contentRight);
      const rightInset = clamp(width * 0.025, 32, 48);
      const contentGap = clamp(width * 0.015, 16, 24);

      targetPx = Math.max(
        48,
        Math.min(width * 0.1, height * 0.18, rightRail - rightInset - contentGap)
      );
      anchorCenterX = 1 - (rightInset + targetPx / 2) / width;
      const topInset = clamp(height * 0.1, 84, 112);
      anchorCenterY = (topInset + targetPx / 2) / height;
    } else if (mobile) {
      const topInset = 80;
      anchorCenterX = 0.84;
      anchorCenterY = (topInset + targetPx / 2) / height;
    } else {
      anchorCenterX = 0.84;
      anchorCenterY = 0.2;
    }

    const nearZ = Math.max(4, baseZ - 1.2);
    const visibleWorld =
      2 * nearZ * Math.tan((camera.fov * Math.PI) / 360);
    baseScale = clamp(
      (targetPx * visibleWorld) / (height * modelSpan),
      0.1,
      1.1
    );

    model.scale.setScalar(baseScale);
    glow.scale.setScalar(baseScale * 12);

  }

  function reveal() {
    if (revealed) return;
    revealed = true;
    host?.classList.add("is-ready");
  }

  function render(now) {
    if (!running) return;
    frameId = requestAnimationFrame(render);

    const delta =
      lastTime === 0 ? 0.016 : Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    measuredFrames += 1;
    if (measuredFrames > 45 && measuredFrames <= 165 && delta > 0.042) {
      slowFrames += 1;
    }
    if (!qualitySettled && measuredFrames > 165) {
      qualitySettled = true;
      if (slowFrames > 42) downgradeQuality();
    }

    const calm = reducedMotion.matches;
    const motion = calm ? 0.55 : compactViewport ? 0.85 : 1;
    const influence = calm ? 0.35 : compactViewport ? 0.42 : 1;
    const pointerInfluence = calm || compactViewport ? 0 : 1;
    const damp = 1 - Math.exp(-5.2 * delta);

    current += (target - current) * damp;

    const progressDelta = target - lastTarget;
    lastTarget = target;
    const maxScrollRate = compactViewport ? 0.6 : 1.5;
    const scrollRate = clamp(
      progressDelta / Math.max(delta, 0.016),
      -maxScrollRate,
      maxScrollRate
    );
    const spinTarget = scrollRate * 1.6 * influence;
    spinVelocity +=
      (spinTarget - spinVelocity) * (1 - Math.exp(-8 * delta));
    spin += spinVelocity * delta;
    spin *= Math.exp(-1.6 * delta);
    const maxSpin = compactViewport ? 0.12 : 0.3;
    spin = clamp(spin, -maxSpin, maxSpin);

    smoothX += (pointerX - smoothX) * (1 - Math.exp(-3.2 * delta));
    smoothY += (pointerY - smoothY) * (1 - Math.exp(-3.2 * delta));

    const energyTarget = clamp(
      (Math.abs(spinVelocity) * 9 + Math.abs(target - current) * 2.5) *
        influence,
      0,
      1
    );
    energy += (energyTarget - energy) * (1 - Math.exp(-7 * delta));

    world.rotation.y = current * Math.PI * influence + spin;
    world.rotation.x =
      smoothY * 0.07 * pointerInfluence + current * 0.1 * influence;

    dust.rotation.y = current * 0.35 * influence + spin * 0.18;
    dust.rotation.x = 0.05 + smoothY * 0.03 * pointerInfluence;
    dust.position.y = -current * 0.35 * influence;
    // Keep the mobile camera fixed; only the model orbits as the page scrolls.
    const cameraInfluence = compactViewport ? 0 : influence;
    camera.position.z = baseZ - current * 1.2 * cameraInfluence;
    camera.position.y = 0.15 + current * 0.45 * cameraInfluence;
    camera.position.x = -current * 0.18 * cameraInfluence;
    camera.lookAt(0, 0.05, 0);
    camera.updateMatrixWorld();

    const pointerParallax = wideLayout ? 0.006 : 0.012;
    const anchorX =
      anchorCenterX + smoothX * pointerParallax * pointerInfluence;
    const anchorY =
      anchorCenterY - smoothY * pointerParallax * pointerInfluence;
    anchorNdc.set(anchorX * 2 - 1, 1 - anchorY * 2, 0.5);
    anchorNdc.unproject(camera);
    anchorDir.copy(anchorNdc).sub(camera.position).normalize();
    const anchorDepth = camera.position.z / -anchorDir.z;
    world.position
      .copy(camera.position)
      .addScaledVector(anchorDir, anchorDepth);

    if (coreMaterial) coreMaterial.emissiveIntensity = 0.03 + energy * 0.32;
    glow.material.opacity = glowBase + energy * 0.16;
    model.scale.setScalar(baseScale * (1 + energy * 0.012));

    if (brand) {
      const brandScale = baseScale * (1 + energy * 0.012);
      rootNode.getWorldPosition(brandCenter);
      toCamera.copy(camera.position).sub(brandCenter).normalize();
      brand.position
        .copy(brandCenter)
        .addScaledVector(toCamera, 1.12 * brandScale);
      brand.quaternion.copy(camera.quaternion);
      brand.scale.setScalar(brandScale);
    }

    mixer.update(
      delta * motion * (1 + Math.min(1.2, Math.abs(spinVelocity) * 6))
    );
    draw();
    reveal();
  }

  function updatePointer(event) {
    pointerX = (event.clientX / window.innerWidth) * 2 - 1;
    pointerY = -((event.clientY / window.innerHeight) * 2 - 1);
  }

  function start() {
    if (running || contextLost) return;
    running = true;
    lastTime = 0;
    frameId = requestAnimationFrame(render);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(frameId);
  }

  function applyTheme() {
    const next = readPalette();
    coreMaterial?.color.set(next.core);
    coreMaterial?.emissive.set(next.accent);
    if (coreMaterial) {
      coreMaterial.metalness = next.light ? 0 : 0.45;
      coreMaterial.roughness = next.light ? 0.85 : 0.42;
      coreMaterial.envMapIntensity = next.light ? 0 : 0.45;
    }
    if (monogramMaterial) {
      monogramMaterial.color.set(next.light ? "#f8fafc" : "#0a3945");
      monogramMaterial.emissive.set(next.light ? "#e0f2fe" : next.accent);
      monogramMaterial.emissiveIntensity = next.light ? 0.25 : 1.7;
      monogramMaterial.metalness = next.light ? 0 : 0.2;
      monogramMaterial.roughness = next.light ? 0.7 : 0.26;
      monogramMaterial.envMapIntensity = next.light ? 0.2 : 0.55;
    }
    materials.wires.forEach((material) => material.color.set(next.accent));
    if (materials.innerWire) {
      materials.innerWire.opacity = next.light ? 0.1 : 0.22;
    }
    materials.halos.forEach((material) => material.color.set(next.accent));
    materials.nodes.forEach((material) => material.color.set(next.accent));
    materials.nodeHalos.forEach((material) => {
      material.color.set(next.accent);
      material.opacity = next.light ? 0.12 : 0.4;
    });
    materials.dust?.color.set(next.light ? next.ring : next.accent);
    if (materials.dust) materials.dust.opacity = next.light ? 0.3 : 0.45;
    materials.rings.forEach((material) => {
      material.color.set(next.ring);
      material.emissive.set(next.accent);
    });
    glow.material.color.set(next.accent);
    glowBase = next.light ? 0.08 : 0.14;
    glow.material.opacity = glowBase;
    scene.environmentIntensity = next.light ? 0.28 : 0.55;
    bloomActive = !next.light && window.innerWidth >= 768;
    if (bloomPass) bloomPass.strength = next.light ? 0 : 0.28;
    hemisphere.intensity = next.light ? 0.24 : 0.32;
    key.intensity = next.light ? 1.6 : 3.4;
    fill.intensity = next.light ? 0.3 : 0.5;
    rim.intensity = next.light ? 6 : 38;
    back.intensity = next.light ? 0.4 : 0.9;
  }

  resize();
  readScroll();
  current = 0;
  lastTarget = 0;

  window.addEventListener("resize", resize);
  window.addEventListener("scroll", readScroll, { passive: true });
  if (finePointer.matches) {
    window.addEventListener("pointermove", updatePointer, { passive: true });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else start();
  });
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    contextLost = true;
    stop();
    host?.classList.remove("is-ready");
  });
  new MutationObserver(applyTheme).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  applyTheme();

  start();
}
