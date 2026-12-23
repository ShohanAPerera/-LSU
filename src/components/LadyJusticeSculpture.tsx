import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const STATUE_SRC = '/assets/aistudio/themis_statue_transparent.png';

function detectSoftwareWebGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function hasWebGlSupport(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function buildContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 122);
  grad.addColorStop(0, 'rgba(65, 5, 10, 0.4)');
  grad.addColorStop(0.55, 'rgba(95, 10, 15, 0.14)');
  grad.addColorStop(1, 'rgba(95, 10, 15, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a smooth 3D relief PlaneGeometry from the transparent statue image
 * by computing an inward signed-distance silhouette contour combined with
 * subtle sculptural luminance relief, keeping silhouette edges pinned at z = 0.
 */
function buildReliefGeometryFromImage(
  img: HTMLImageElement,
  planeW: number,
  planeH: number,
): THREE.PlaneGeometry {
  const gw = 148;
  const gh = 256;

  const off = document.createElement('canvas');
  off.width = gw;
  off.height = gh;
  const ctx = off.getContext('2d')!;
  ctx.drawImage(img, 0, 0, gw, gh);
  const pixels = ctx.getImageData(0, 0, gw, gh).data;

  const n = gw * gh;
  const dist = new Float32Array(n);
  const lum = new Float32Array(n);
  const INF = 1e6;

  for (let i = 0; i < n; i++) {
    const idx = i * 4;
    const a = pixels[idx + 3];
    dist[i] = a > 28 ? INF : 0;
    lum[i] = (0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2]) / 255;
  }

  // Two-pass Chamfer distance transform
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const i = y * gw + x;
      if (dist[i] === 0) continue;
      let d = dist[i];
      if (x > 0) d = Math.min(d, dist[i - 1] + 1);
      if (y > 0) d = Math.min(d, dist[i - gw] + 1);
      if (x > 0 && y > 0) d = Math.min(d, dist[i - gw - 1] + 1.414);
      if (x < gw - 1 && y > 0) d = Math.min(d, dist[i - gw + 1] + 1.414);
      dist[i] = d;
    }
  }
  for (let y = gh - 1; y >= 0; y--) {
    for (let x = gw - 1; x >= 0; x--) {
      const i = y * gw + x;
      if (dist[i] === 0) continue;
      let d = dist[i];
      if (x < gw - 1) d = Math.min(d, dist[i + 1] + 1);
      if (y < gh - 1) d = Math.min(d, dist[i + gw] + 1);
      if (x < gw - 1 && y < gh - 1) d = Math.min(d, dist[i + gw + 1] + 1.414);
      if (x > 0 && y < gh - 1) d = Math.min(d, dist[i + gw - 1] + 1.414);
      dist[i] = d;
    }
  }

  // Smooth the depth profile twice for organic sculptural curvature
  const depthA = new Float32Array(n);
  const depthB = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const sdf = Math.min(dist[i] / 16, 1);
    // Smooth cylindrical dome falloff + subtle specular highlight ridge
    const dome = Math.sqrt(Math.max(0, 1 - (1 - sdf) * (1 - sdf)));
    const relief = dome * 0.28 + (sdf > 0.08 ? lum[i] * sdf * 0.075 : 0);
    depthA[i] = relief;
  }

  const blurPass = (src: Float32Array, dst: Float32Array) => {
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        if (dist[i] === 0) {
          dst[i] = 0;
          continue;
        }
        let sum = 0;
        let count = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= gh) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= gw) continue;
            sum += src[ny * gw + nx];
            count++;
          }
        }
        dst[i] = sum / count;
      }
    }
  };
  blurPass(depthA, depthB);
  blurPass(depthB, depthA);

  const geo = new THREE.PlaneGeometry(planeW, planeH, gw - 1, gh - 1);
  const pos = geo.attributes.position;
  for (let iy = 0; iy < gh; iy++) {
    for (let ix = 0; ix < gw; ix++) {
      const idx = iy * gw + ix;
      pos.setZ(idx, depthA[idx]);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

export function LadyJusticeSculpture() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const autoShowcaseRef = useRef(true);
  const [fallbackImage, setFallbackImage] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    if (!hasWebGlSupport()) {
      setFallbackImage(true);
      return;
    }

    const isSoftwareGl = detectSoftwareWebGl();
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    autoShowcaseRef.current = !isSoftwareGl && !prefersReducedMotion;

    const scene = new THREE.Scene();
    const width = mount.clientWidth || 480;
    const height = mount.clientHeight || 540;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
    camera.position.set(0.24, 0.25, 6.25);

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'pan-y';
    mount.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackImage(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 3-Point Studio Lighting balanced to accentuate 3D relief while preserving uploaded photo tones
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x450a0a, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.25);
    keyLight.position.set(3.0, 4.8, 4.6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xeef2ff, 0.75);
    fillLight.position.set(-3.8, 2.2, 3.6);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffb4b4, 0.9);
    rimLight.position.set(0.4, 3.6, -3.5);
    scene.add(rimLight);

    const statueGroup = new THREE.Group();
    scene.add(statueGroup);

    const trackedGeometries: THREE.BufferGeometry[] = [];
    const trackedMaterials: THREE.Material[] = [];
    const trackedTextures: THREE.Texture[] = [];

    // 1. Stepped Crimson & Antique Gold Museum Plinth aligned cleanly under her feet & sword
    const plinthX = 0.25;
    const plinthY = -1.78;

    const contactTex = buildContactShadowTexture();
    trackedTextures.push(contactTex);
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
    trackedMaterials.push(contactMat);
    const contactGeo = new THREE.PlaneGeometry(2.4, 2.4);
    trackedGeometries.push(contactGeo);
    const contactMesh = new THREE.Mesh(contactGeo, contactMat);
    contactMesh.rotation.x = -Math.PI / 2;
    contactMesh.position.set(plinthX, plinthY - 0.34, 0);
    statueGroup.add(contactMesh);

    const plinthMat = new THREE.MeshPhysicalMaterial({
      color: 0x4b060a,
      metalness: 0.4,
      roughness: 0.28,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
    });
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: 0xd4af37,
      metalness: 0.9,
      roughness: 0.22,
      anisotropy: 0.7,
      clearcoat: 0.3,
    });
    trackedMaterials.push(plinthMat, goldMat);

    const plinthPoints = [
      new THREE.Vector2(0, 0.0),
      new THREE.Vector2(0.58, 0.0),
      new THREE.Vector2(0.58, 0.05),
      new THREE.Vector2(0.52, 0.08),
      new THREE.Vector2(0.45, 0.11),
      new THREE.Vector2(0.45, 0.24),
      new THREE.Vector2(0.49, 0.28),
      new THREE.Vector2(0.5, 0.32),
      new THREE.Vector2(0.42, 0.345),
      new THREE.Vector2(0, 0.345),
    ];
    const plinthGeo = new THREE.LatheGeometry(plinthPoints, 48);
    trackedGeometries.push(plinthGeo);
    const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
    plinthMesh.position.set(plinthX, plinthY - 0.34, 0);
    plinthMesh.receiveShadow = !isSoftwareGl;
    statueGroup.add(plinthMesh);

    const ringGeo1 = new THREE.TorusGeometry(0.52, 0.014, 10, 48);
    const ringGeo2 = new THREE.TorusGeometry(0.495, 0.013, 10, 48);
    trackedGeometries.push(ringGeo1, ringGeo2);

    const ring1 = new THREE.Mesh(ringGeo1, goldMat);
    ring1.rotation.x = Math.PI / 2;
    ring1.position.set(plinthX, plinthY - 0.26, 0);
    statueGroup.add(ring1);

    const ring2 = new THREE.Mesh(ringGeo2, goldMat);
    ring2.rotation.x = Math.PI / 2;
    ring2.position.set(plinthX, plinthY - 0.04, 0);
    statueGroup.add(ring2);

    // 2. OrbitControls (smooth bounded 3D inspection without trapping page scroll)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0.05, 0.04, 0.1);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minPolarAngle = Math.PI * 0.36;
    controls.maxPolarAngle = Math.PI * 0.58;
    controls.minAzimuthAngle = -0.48;
    controls.maxAzimuthAngle = 0.48;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.update();

    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    const handleControlStart = () => {
      autoShowcaseRef.current = false;
    };
    const handleControlChange = () => {
      if (isSoftwareGl || prefersReducedMotion || !autoShowcaseRef.current) {
        requestRender();
      }
    };
    controls.addEventListener('start', handleControlStart);
    controls.addEventListener('change', handleControlChange);

    // Load exact user-uploaded Themis transparent cutout & sculpt 3D volumetric relief mesh
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (disposed) return;
      const planeH = 3.55;
      const planeW = planeH * (img.naturalWidth / img.naturalHeight);

      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      tex.needsUpdate = true;
      trackedTextures.push(tex);

      const reliefGeo = buildReliefGeometryFromImage(img, planeW, planeH);
      trackedGeometries.push(reliefGeo);

      const reliefMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: 0.42,
        roughness: 0.34,
        metalness: 0.25,
        transparent: true,
        alphaTest: 0.08,
        side: THREE.FrontSide,
      });
      trackedMaterials.push(reliefMat);

      const reliefMesh = new THREE.Mesh(reliefGeo, reliefMat);
      reliefMesh.position.set(0, plinthY + planeH / 2 - 0.01, -0.02);
      reliefMesh.castShadow = !isSoftwareGl;
      statueGroup.add(reliefMesh);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      requestRender();
    };
    img.onerror = () => {
      if (!disposed) setFallbackImage(true);
    };
    img.src = STATUE_SRC;

    const handleResize = () => {
      if (!mount || disposed) return;
      const w = mount.clientWidth || 480;
      const h = mount.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(mount);

    if (isSoftwareGl || prefersReducedMotion) {
      requestRender();
    } else {
      const tick = () => {
        if (disposed) return;
        const t = clock.getElapsedTime();
        if (autoShowcaseRef.current) {
          statueGroup.rotation.y = Math.sin(t * 0.55) * 0.26;
          statueGroup.position.y = Math.sin(t * 1.1) * 0.03;
        } else {
          statueGroup.rotation.y = THREE.MathUtils.damp(statueGroup.rotation.y, 0, 4, 0.016);
          statueGroup.position.y = THREE.MathUtils.damp(statueGroup.position.y, 0, 4, 0.016);
        }
        controls.update();
        renderer.render(scene, camera);
        frameId = requestAnimationFrame(tick);
      };
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('change', handleControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      trackedGeometries.forEach((g) => g.dispose());
      trackedMaterials.forEach((m) => m.dispose());
      trackedTextures.forEach((t) => t.dispose());
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  const emblemBackdrop = (
    <div
      className="pointer-events-none absolute inset-0 flex items-center justify-center z-0 overflow-hidden"
      aria-hidden="true"
    >
      <div className="absolute w-60 h-60 sm:w-80 sm:h-80 lg:w-96 lg:h-96 rounded-full bg-gradient-to-tr from-red-200/20 via-red-100/10 to-amber-100/15 blur-3xl" />
      <img
        src="/assets/aistudio/lsu_logo_87905a4d.jfif"
        alt=""
        referrerPolicy="no-referrer"
        className="w-[240px] h-[240px] sm:w-[340px] sm:h-[340px] lg:w-[410px] lg:h-[410px] object-contain opacity-[0.14] mix-blend-multiply select-none -translate-y-4"
      />
    </div>
  );

  if (fallbackImage) {
    return (
      <div className="relative flex items-center justify-center min-h-[320px] sm:min-h-[450px] lg:min-h-[560px]">
        {emblemBackdrop}
        <img
          src={STATUE_SRC}
          alt="Crimson and gold 3D Lady Justice (Themis) sculpture"
          referrerPolicy="no-referrer"
          className="relative z-10 w-auto max-h-[310px] sm:max-h-[440px] lg:max-h-[560px] object-contain drop-shadow-[0_24px_34px_rgba(110,0,0,0.22)]"
        />
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center justify-center min-h-[320px] sm:min-h-[450px] lg:min-h-[560px]">
      {emblemBackdrop}
      <div
        ref={mountRef}
        className="relative z-10 w-full h-[300px] sm:h-[440px] lg:h-[550px] cursor-grab active:cursor-grabbing"
        role="img"
        aria-label="Interactive 3D crimson and gold Lady Justice (Themis) sculpture"
      />
    </div>
  );
}
