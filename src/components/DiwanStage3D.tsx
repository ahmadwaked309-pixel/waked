import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ASSETS } from '../data/assets.ts';
import { buildHajj, buildHajjeh, updateCharacterRig } from '../scene/buildCharacters.ts';
import { buildDiwanRoom } from '../scene/buildRoom.ts';
import { createDiwanTextures } from '../scene/textures.ts';
import type { Emotion, Speaker } from '../types/show.ts';

export type CameraPreset = 'auto' | 'wide' | 'hajj' | 'hajjeh';

export interface DiwanStage3DProps {
  mode: 'title' | 'show' | 'quiz' | 'finale' | 'scandal';
  scandalPhase?: 'slap' | 'praise' | 'roast';
  activeSpeaker: Speaker;
  isSpeaking: boolean;
  emotion: Emotion;
  zoom: boolean;
  proverbNumber?: number;
  isSpilled?: boolean;
  isGolden?: boolean;
  cameraPreset: CameraPreset;
  beatKey: string;
  onPressBuzzer: () => void;
  onUserOrbit?: () => void;
}

// Reusable module-scope vectors (zero GC in render loop)
const _camGoal = new THREE.Vector3();
const _tgtGoal = new THREE.Vector3();
const _pointer = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function DiwanStage3D(props: DiwanStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef<DiwanStage3DProps>(props);
  const [webglFailed, setWebglFailed] = useState(false);

  // Track scripted transitions so manual user orbiting is respected until the next beat/preset
  const manualOrbitRef = useRef(false);
  const lastBeatKeyRef = useRef(props.beatKey);
  const lastPresetRef = useRef(props.cameraPreset);
  const shakeRef = useRef(0);

  useEffect(() => {
    const prev = propsRef.current;
    propsRef.current = props;

    if (props.beatKey !== lastBeatKeyRef.current || props.cameraPreset !== lastPresetRef.current) {
      manualOrbitRef.current = false;
      lastBeatKeyRef.current = props.beatKey;
      lastPresetRef.current = props.cameraPreset;
    }

    // Trigger subtle comedic camera shake on Scandal smash, roast hit, or shock/spill impact
    if (
      (props.mode === 'scandal' && prev.mode !== 'scandal') ||
      (props.mode === 'scandal' && props.scandalPhase === 'roast' && prev.scandalPhase !== 'roast') ||
      (props.isSpilled && !prev.isSpilled) ||
      (props.zoom && !prev.zoom && props.emotion === 'shock')
    ) {
      shakeRef.current = props.mode === 'scandal' ? 0.08 : 0.05;
    }
  }, [props]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'pan-y';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    const onContextRestored = () => {
      setWebglFailed(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x18130e);
    scene.fog = new THREE.FogExp2(0x18130e, 0.048);

    // Mandatory procedural RoomEnvironment IBL for rich brass & glass reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.52;
    pmrem.dispose();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 35);
    camera.position.set(0, 1.88, 3.65);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 1.65;
    controls.maxDistance = 4.9;
    controls.minPolarAngle = 0.65;
    controls.maxPolarAngle = Math.PI * 0.54;
    controls.minAzimuthAngle = -Math.PI * 0.34;
    controls.maxAzimuthAngle = Math.PI * 0.34;
    controls.target.set(0, 1.18, -0.58);
    controls.update();

    const onControlStart = () => {
      manualOrbitRef.current = true;
      propsRef.current.onUserOrbit?.();
    };
    controls.addEventListener('start', onControlStart);

    // Warm/cool 3-point lighting rig (single tight shadow caster)
    const hemi = new THREE.HemisphereLight(0x9ab4d6, 0x5c3c22, 0.78);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffd89e, 2.15);
    keyLight.position.set(3.4, 3.6, 2.4);
    keyLight.target.position.set(0, 0.9, -0.5);
    scene.add(keyLight.target);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 14;
      keyLight.shadow.camera.left = -3.6;
      keyLight.shadow.camera.right = 3.6;
      keyLight.shadow.camera.top = 3.4;
      keyLight.shadow.camera.bottom = -1.8;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffd9b0, 0.72);
    rimLight.position.set(-2.8, 2.9, -2.0);
    scene.add(rimLight);

    const frontFill = new THREE.DirectionalLight(0xffe6c4, 0.45);
    frontFill.position.set(-0.8, 1.8, 4.0);
    scene.add(frontFill);

    // Procedural textures, room, and articulated Hajj & Hajjeh
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createDiwanTextures(maxAniso);
    const room = buildDiwanRoom(textures);
    scene.add(room.group);

    const hajj = buildHajj(textures, isSoftwareGl, room.steamParticles);
    const hajjeh = buildHajjeh(textures, isSoftwareGl, room.steamParticles);
    scene.add(hajj.root);
    scene.add(hajjeh.root);

    renderer.setSize(width, height, false);
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting strictly against the single invisible buzzer proxy
    const raycaster = new THREE.Raycaster();
    let hoveringBuzzer = false;
    let lastMoveTs = 0;
    let pointerDownPos = { x: 0, y: 0 };

    const updatePointer = (ev: PointerEvent): boolean => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return false;
      _pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      return true;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveTs < 50) return;
      lastMoveTs = now;
      if (!updatePointer(ev)) return;
      raycaster.setFromCamera(_pointer, camera);
      const hit = raycaster.intersectObject(room.buzzerHitProxy, false).length > 0;
      if (hit !== hoveringBuzzer) {
        hoveringBuzzer = hit;
        renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      }
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
      if (!hoveringBuzzer) renderer.domElement.style.cursor = 'grabbing';
    };

    const onPointerUp = (ev: PointerEvent) => {
      renderer.domElement.style.cursor = hoveringBuzzer ? 'pointer' : 'grab';
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (dist > 8) return; // Dragged to orbit, not a click
      if (!updatePointer(ev)) return;
      raycaster.setFromCamera(_pointer, camera);
      if (raycaster.intersectObject(room.buzzerHitProxy, false).length > 0) {
        propsRef.current.onPressBuzzer();
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Responsive sizing via ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(Math.floor(entry.contentRect.width), 200);
      const h = Math.max(Math.floor(entry.contentRect.height), 180);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    // Software-WebGL-safe frame pacing using fenceSync
    let disposed = false;
    let frameId = 0;
    let timeoutId = 0;
    const clock = new THREE.Clock();
    let elapsed = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        timeoutId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          timeoutId = window.setTimeout(poll, 6);
        } else {
          gl.deleteSync(sync);
          timeoutId = window.setTimeout(cb, 80);
        }
      };
      timeoutId = window.setTimeout(poll, 6);
    };

    const tick = () => {
      if (disposed) return;
      const rawDt = clock.getDelta();
      const dt = Math.min(rawDt, 0.08);
      if (!reducedMotion) {
        elapsed += dt;
      }
      const p = propsRef.current;
      const isScandal = p.mode === 'scandal';
      const isFinale = p.mode === 'finale';
      const isTitle = p.mode === 'title';

      // 1. Update animated Hajj & Hajjeh rigs
      updateCharacterRig(hajj, elapsed, dt, {
        isActive: p.activeSpeaker === 'hajj' || isTitle || isFinale,
        isSpeaking: p.isSpeaking && p.activeSpeaker === 'hajj',
        emotion: p.activeSpeaker === 'hajj' ? p.emotion : 'warm',
        isScandal,
        scandalPhase: p.scandalPhase,
        isFinale,
        isTitle,
      });
      updateCharacterRig(hajjeh, elapsed, dt, {
        isActive: p.activeSpeaker === 'hajjeh' || isTitle || isFinale,
        isSpeaking: p.isSpeaking && p.activeSpeaker === 'hajjeh',
        emotion: p.activeSpeaker === 'hajjeh' ? p.emotion : 'warm',
        isScandal,
        scandalPhase: p.scandalPhase,
        isFinale,
        isTitle,
      });

      // 2. Lantern gentle flicker + reactive Scandal Buzzer lighting & press spring
      const flicker = 1 + Math.sin(elapsed * 7.2) * 0.05 + Math.sin(elapsed * 13.7) * 0.03;
      const isPraise = isScandal && p.scandalPhase === 'praise';
      room.lanternLight.intensity = (isPraise ? 5.6 : isScandal ? 2.1 : 4.2) * flicker;
      keyLight.intensity = THREE.MathUtils.damp(
        keyLight.intensity,
        isPraise ? 2.45 : isScandal ? 1.15 : 2.15,
        5,
        dt,
      );

      const targetCapY = isScandal ? 0.028 : hoveringBuzzer ? 0.048 : 0.054;
      room.buzzerCap.position.y = THREE.MathUtils.damp(room.buzzerCap.position.y, targetCapY, 16, dt);

      const targetEmissive = isScandal
        ? 1.85 + Math.sin(elapsed * 9) * 0.35
        : hoveringBuzzer
          ? 1.25
          : 0.48;
      room.buzzerCapMat.emissiveIntensity = THREE.MathUtils.damp(
        room.buzzerCapMat.emissiveIntensity,
        targetEmissive,
        10,
        dt,
      );
      const targetBuzzerLight = isScandal ? 6.8 + Math.sin(elapsed * 9) * 1.4 : hoveringBuzzer ? 2.1 : 0.75;
      room.buzzerLight.intensity = THREE.MathUtils.damp(
        room.buzzerLight.intensity,
        targetBuzzerLight,
        10,
        dt,
      );

      // 3. Rising soft steam wisps above tea cups & teapot
      for (const sp of room.steamParticles) {
        const life = (elapsed * sp.speed + sp.phase) % 1;
        sp.sprite.position.set(
          sp.origin.x + Math.sin(life * Math.PI * 2 + sp.phase * 6) * 0.022,
          sp.origin.y + life * 0.24,
          sp.origin.z,
        );
        sp.sprite.scale.setScalar(sp.baseScale * (0.65 + life * 0.95));
        (sp.sprite.material as THREE.SpriteMaterial).opacity =
          Math.sin(life * Math.PI) * 0.34;
      }

      // 4. Proverb-specific animated tabletop props
      room.nescafeProp.group.visible = p.proverbNumber === 1 && p.mode === 'show';
      if (room.nescafeProp.group.visible) {
        const spill = Boolean(p.isSpilled);
        room.nescafeProp.mug.rotation.z = THREE.MathUtils.damp(
          room.nescafeProp.mug.rotation.z,
          spill ? 1.38 : 0,
          10,
          dt,
        );
        room.nescafeProp.mug.position.y = THREE.MathUtils.damp(
          room.nescafeProp.mug.position.y,
          spill ? 0.05 : 0,
          10,
          dt,
        );
        const pScale = THREE.MathUtils.damp(room.nescafeProp.puddle.scale.x, spill ? 1.05 : 0.001, 5, dt);
        room.nescafeProp.puddle.scale.setScalar(pScale);
      }

      room.maqlubaProp.visible = p.proverbNumber === 4 && p.mode === 'show';
      room.drumProp.visible = p.proverbNumber === 5 && p.mode === 'show';
      if (room.drumProp.visible) {
        room.drumProp.rotation.z = Math.sin(elapsed * 8.5) * 0.05;
      }
      room.mirrorNotebookProp.visible = p.proverbNumber === 7 && p.mode === 'show';
      room.goldenStarProp.visible = Boolean(p.isGolden) && p.mode === 'quiz';
      if (room.goldenStarProp.visible) {
        room.goldenStarProp.rotation.y += dt * 1.4;
        room.goldenStarProp.position.y = 0.86 + Math.sin(elapsed * 2.6) * 0.035;
      }

      // 5. Smooth camera choreography (unless user manually dragged OrbitControls)
      if (!manualOrbitRef.current) {
        const swayX = isTitle && !reducedMotion ? Math.sin(elapsed * 0.42) * 0.28 : 0;
        let preset = p.cameraPreset;
        if (isScandal) preset = 'auto';

        if (preset === 'wide' || isTitle || isFinale) {
          _camGoal.set(swayX, isFinale ? 1.78 : 1.9, isFinale ? 3.25 : 3.65);
          _tgtGoal.set(0, 1.24, -0.58);
        } else if (preset === 'hajj') {
          _camGoal.set(0.68, 1.72, 1.95);
          _tgtGoal.set(0.66, 1.48, -0.82);
        } else if (preset === 'hajjeh') {
          _camGoal.set(-0.68, 1.72, 1.95);
          _tgtGoal.set(-0.66, 1.48, -0.82);
        } else if (isScandal) {
          if (p.scandalPhase === 'praise' || p.scandalPhase === 'roast') {
            // Frame Hajjeh prominently in the upper half while keeping Hajj laughing nearby
            _camGoal.set(-0.46, 1.82, 2.28);
            _tgtGoal.set(-0.34, 1.15, -0.68);
          } else {
            // Dramatic shot framing Hajj slamming the red buzzer & Hajjeh gasping above the bottom overlay
            _camGoal.set(0.14, 1.96, 2.68);
            _tgtGoal.set(0, 0.96, -0.42);
          }
        } else if (p.mode === 'quiz') {
          const sx = p.activeSpeaker === 'hajj' ? 0.34 : -0.34;
          _camGoal.set(sx, 1.82, 2.95);
          _tgtGoal.set(sx * 0.45, 1.28, -0.62);
        } else {
          // Show mode auto-director: lean toward speaker, crisp close-up on zoom beats
          const sx = p.activeSpeaker === 'hajj' ? 1 : -1;
          if (p.zoom) {
            _camGoal.set(sx * 0.62, 1.68, 1.75);
            _tgtGoal.set(sx * 0.66, 1.5, -0.82);
          } else {
            _camGoal.set(sx * 0.56, 1.78, 2.75);
            _tgtGoal.set(sx * 0.38, 1.38, -0.74);
          }
        }

        const camLambda = p.zoom || isScandal ? 7.2 : 3.4;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoal.x, camLambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoal.y, camLambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoal.z, camLambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _tgtGoal.x, camLambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _tgtGoal.y, camLambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _tgtGoal.z, camLambda, dt);
      }

      // Apply decaying comedic impact shake
      if (shakeRef.current > 0.001 && !reducedMotion) {
        const s = shakeRef.current;
        camera.position.x += (Math.random() - 0.5) * s;
        camera.position.y += (Math.random() - 0.5) * s * 0.7;
        shakeRef.current = THREE.MathUtils.damp(shakeRef.current, 0, 12, dt);
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else if (mat) {
          mat.dispose();
        }
      });
      textures.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="w-full h-full bg-[#1C1915] relative overflow-hidden">
        <img
          src={props.mode === 'scandal' ? ASSETS.scandalCouple : ASSETS.heroCouple}
          alt="الحج والحجة في الديوان الجليلي مع كبايات الشاي"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
      </div>
    );
  }

  return <div ref={mountRef} className="w-full h-full relative" />;
}
