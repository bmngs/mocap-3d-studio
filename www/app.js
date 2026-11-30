const videoElement = document.getElementById("input-video");
const container = document.getElementById("three-container");
const statusEl = document.getElementById("status");
const faceMetricEl = document.getElementById("face-metric");
const bodyStateEl = document.getElementById("body-state");
const faceStateEl = document.getElementById("face-state");
const mouthValEl = document.getElementById("mouth-val");
const frameCountEl = document.getElementById("frame-count");

const videoFileInput = document.getElementById("video-file-input");
const glbFileInput = document.getElementById("glb-file-input");
const resetCamBtn = document.getElementById("reset-cam-btn");

const recordBtn = document.getElementById("record-btn");
const playAnimBtn = document.getElementById("play-anim-btn");
const exportBtn = document.getElementById("export-btn");
const timelineFill = document.getElementById("timeline-progress");
const timelineLabel = document.getElementById("timeline-label");

let isVideoActive = false;
let isProcessingFrame = false;

// --- 1. SCENE 3D ALA STUDIO MIXAMO ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x161920);

const camera3D = new THREE.PerspectiveCamera(
  45,
  container.clientWidth / container.clientHeight,
  0.1,
  100
);

let orbitYaw = 0;
let orbitPitch = 0.14;
let orbitDist = 3.1;
const orbitTarget = new THREE.Vector3(0, 0.05, 0);

function updateCameraOrbit() {
  camera3D.position.x = orbitTarget.x + orbitDist * Math.sin(orbitYaw) * Math.cos(orbitPitch);
  camera3D.position.y = orbitTarget.y + orbitDist * Math.sin(orbitPitch);
  camera3D.position.z = orbitTarget.z + orbitDist * Math.cos(orbitYaw) * Math.cos(orbitPitch);
  camera3D.lookAt(orbitTarget);
}
updateCameraOrbit();

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
keyLight.position.set(2.5, 4.5, 3.5);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xff6a2b, 0.55);
rimLight.position.set(-3, 2, -2);
scene.add(rimLight);

scene.add(new THREE.AmbientLight(0x7c8598));

const grid = new THREE.GridHelper(5, 20, 0xff6a2b, 0x2b313e);
grid.position.y = -1.0;
scene.add(grid);

// Kontrol sentuh memutar kamera 3D
let isDragging = false;
let prevX = 0;
let prevY = 0;

container.addEventListener("pointerdown", (e) => {
  isDragging = true;
  prevX = e.clientX;
  prevY = e.clientY;
});

window.addEventListener("pointermove", (e) => {
  if (!isDragging) return;
  const dx = e.clientX - prevX;
  const dy = e.clientY - prevY;
  prevX = e.clientX;
  prevY = e.clientY;
  orbitYaw -= dx * 0.008;
  orbitPitch = Math.max(-1.0, Math.min(1.15, orbitPitch + dy * 0.006));
  updateCameraOrbit();
});

window.addEventListener("pointerup", () => {
  isDragging = false;
});

resetCamBtn.addEventListener("click", () => {
  orbitYaw = 0;
  orbitPitch = 0.14;
  orbitDist = 3.1;
  updateCameraOrbit();
});

// --- 2. KARAKTER RIGGED + FACE EXPRESSION RIG ---
const characterGroup = new THREE.Group();
scene.add(characterGroup);

const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.45, metalness: 0.1 });
const accentMat = new THREE.MeshStandardMaterial({ color: 0xff6a2b, roughness: 0.4, metalness: 0.1 });
const skinMat = new THREE.MeshStandardMaterial({ color: 0xf3c6a5, roughness: 0.5 });
const mouthMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.6 });
const browMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 });

const bones = {};
let customMorphMeshes = [];

// Elemen ekspresi wajah pada rig kepala bawaan
let leftEyeMesh = null;
let rightEyeMesh = null;
let mouthMesh = null;
let leftBrowMesh = null;
let rightBrowMesh = null;

const currentFaceState = {
  mouthOpen: 0,
  eyeBlinkLeft: 0,
  eyeBlinkRight: 0,
  browRaise: 0
};

function createBoneSegment(parent, name, length, radius, material) {
  const pivot = new THREE.Group();
  pivot.name = name;
  parent.add(pivot);

  const joint = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.15, 12, 12), accentMat);
  pivot.add(joint);

  const seg = new THREE.Mesh(
    THREE.CylinderGeometry(radius * 0.9, radius * 0.78, length, 12),
    material
  );
  seg.position.y = -length / 2;
  pivot.add(seg);

  bones[name] = { pivot, length };
  return pivot;
}

function buildDefaultRig() {
  characterGroup.clear();
  customMorphMeshes = [];
  Object.keys(bones).forEach((k) => delete bones[k]);

  const hips = createBoneSegment(characterGroup, "Hips", 0.12, 0.075, accentMat);
  hips.position.set(0, 0, 0);

  const spine = createBoneSegment(hips, "Spine", 0.34, 0.065, bodyMat);
  spine.position.set(0, 0.06, 0);
  spine.rotation.z = Math.PI;

  const chest = createBoneSegment(spine, "Chest", 0.22, 0.072, bodyMat);
  chest.position.set(0, -0.34, 0);

  const neck = createBoneSegment(chest, "Neck", 0.11, 0.04, skinMat);
  neck.position.set(0, -0.22, 0);

  // Kepala + fitur wajah untuk Face Mocap
  const headPivot = new THREE.Group();
  headPivot.name = "Head";
  headPivot.position.set(0, -0.11, 0);
  neck.add(headPivot);
  bones.Head = { pivot: headPivot, length: 0.22 };

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.125, 20, 20), skinMat);
  headMesh.position.set(0, 0.11, 0);
  headPivot.add(headMesh);

  const eyeGeo = new THREE.SphereGeometry(0.018, 10, 10);
  leftEyeMesh = new THREE.Mesh(eyeGeo, browMat);
  leftEyeMesh.position.set(0.045, 0.135, 0.112);
  headPivot.add(leftEyeMesh);

  rightEyeMesh = new THREE.Mesh(eyeGeo, browMat);
  rightEyeMesh.position.set(-0.045, 0.135, 0.112);
  headPivot.add(rightEyeMesh);

  const browGeo = new THREE.BoxGeometry(0.042, 0.01, 0.015);
  leftBrowMesh = new THREE.Mesh(browGeo, browMat);
  leftBrowMesh.position.set(0.045, 0.168, 0.115);
  headPivot.add(leftBrowMesh);

  rightBrowMesh = new THREE.Mesh(browGeo, browMat);
  rightBrowMesh.position.set(-0.045, 0.168, 0.115);
  headPivot.add(rightBrowMesh);

  const mouthGeo = new THREE.SphereGeometry(0.032, 14, 12);
  mouthMesh = new THREE.Mesh(mouthGeo, mouthMat);
  mouthMesh.position.set(0, 0.075, 0.112);
  mouthMesh.scale.set(1.1, 0.15, 0.5);
  headPivot.add(mouthMesh);

  // Lengan kiri & kanan
  const leftArm = createBoneSegment(chest, "LeftArm", 0.27, 0.045, bodyMat);
  leftArm.position.set(0.22, -0.19, 0);
  const leftForeArm = createBoneSegment(leftArm, "LeftForeArm", 0.24, 0.038, skinMat);
  leftForeArm.position.set(0, -0.27, 0);

  const rightArm = createBoneSegment(chest, "RightArm", 0.27, 0.045, bodyMat);
  rightArm.position.set(-0.22, -0.19, 0);
  const rightForeArm = createBoneSegment(rightArm, "RightForeArm", 0.24, 0.038, skinMat);
  rightForeArm.position.set(0, -0.27, 0);

  // Kaki kiri & kanan
  const leftUpLeg = createBoneSegment(hips, "LeftUpLeg", 0.42, 0.055, bodyMat);
  leftUpLeg.position.set(0.11, -0.05, 0);
  const leftLeg = createBoneSegment(leftUpLeg, "LeftLeg", 0.4, 0.045, accentMat);
  leftLeg.position.set(0, -0.42, 0);

  const rightUpLeg = createBoneSegment(hips, "RightUpLeg", 0.42, 0.055, bodyMat);
  rightUpLeg.position.set(-0.11, -0.05, 0);
  const rightLeg = createBoneSegment(rightUpLeg, "RightLeg", 0.4, 0.045, accentMat);
  rightLeg.position.set(0, -0.42, 0);
}

buildDefaultRig();

// Dukungan unggah model .GLB kustom
const gltfLoader = new THREE.GLTFLoader();
glbFileInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  gltfLoader.load(
    url,
    (gltf) => {
      characterGroup.clear();
      Object.keys(bones).forEach((k) => delete bones[k]);
      customMorphMeshes = [];

      const model = gltf.scene;
      model.scale.setScalar(1.0);
      model.position.set(0, -0.95, 0);
      characterGroup.add(model);

      model.traverse((obj) => {
        if (obj.isBone) {
          bones[obj.name] = { pivot: obj, length: 0.2 };
        }
        if (obj.isMesh && obj.morphTargetInfluences && obj.morphTargetDictionary) {
          customMorphMeshes.push(obj);
        }
      });

      statusEl.textContent = `Rig GLB dimuat: ${file.name}`;
      URL.revokeObjectURL(url);
    },
    undefined,
    () => {
      statusEl.textContent = "Gagal memuat file GLB";
    }
  );
});

// --- 3. RETARGETING BODY & FACE MOCAP ---
const downVec = new THREE.Vector3(0, -1, 0);

function pointBoneBetween(pivot, startPt, endPt) {
  const dir = new THREE.Vector3().subVectors(endPt, startPt);
  if (dir.lengthSq() < 0.00001) return;
  dir.normalize();
  pivot.quaternion.setFromUnitVectors(downVec, dir);
}

function toVec3(lm) {
  return new THREE.Vector3(-lm.x, -lm.y, -lm.z);
}

function applyFaceExpression(faceState) {
  const mouth = Math.max(0, Math.min(1, faceState.mouthOpen || 0));
  const blinkL = Math.max(0, Math.min(1, faceState.eyeBlinkLeft || 0));
  const blinkR = Math.max(0, Math.min(1, faceState.eyeBlinkRight || 0));
  const brow = Math.max(-0.5, Math.min(1, faceState.browRaise || 0));

  mouthValEl.textContent = `${Math.round(mouth * 100)}%`;

  if (mouthMesh) {
    mouthMesh.scale.set(1.1 + mouth * 0.25, 0.15 + mouth * 1.15, 0.5 + mouth * 0.4);
  }
  if (leftEyeMesh) {
    leftEyeMesh.scale.y = Math.max(0.08, 1 - blinkL * 0.92);
  }
  if (rightEyeMesh) {
    rightEyeMesh.scale.y = Math.max(0.08, 1 - blinkR * 0.92);
  }
  if (leftBrowMesh && rightBrowMesh) {
    leftBrowMesh.position.y = 0.168 + brow * 0.02;
    rightBrowMesh.position.y = 0.168 + brow * 0.02;
  }

  customMorphMeshes.forEach((mesh) => {
    const dict = mesh.morphTargetDictionary;
    const inf = mesh.morphTargetInfluences;
    if (dict.jawOpen !== undefined) inf[dict.jawOpen] = mouth;
    if (dict.mouthOpen !== undefined) inf[dict.mouthOpen] = mouth;
    if (dict.eyeBlinkLeft !== undefined) inf[dict.eyeBlinkLeft] = blinkL;
    if (dict.eyeBlinkRight !== undefined) inf[dict.eyeBlinkRight] = blinkR;
    if (dict.browInnerUp !== undefined) inf[dict.browInnerUp] = Math.max(0, brow);
  });
}

let isRecording = false;
let isPlayingAnim = false;
let recordedFrames = [];
let recordStartTime = 0;
let animMixer = null;
let generatedClip = null;
let lastExportData = null;

function applyBodyPose(worldLandmarks) {
  if (!worldLandmarks || worldLandmarks.length < 29) {
    bodyStateEl.textContent = "Searching";
    return;
  }
  bodyStateEl.textContent = "Tracked";

  const p = worldLandmarks.map(toVec3);
  const hipCenter = new THREE.Vector3().addVectors(p[23], p[24]).multiplyScalar(0.5);
  const shoulderCenter = new THREE.Vector3().addVectors(p[11], p[12]).multiplyScalar(0.5);

  if (bones.Hips) {
    bones.Hips.pivot.position.set(hipCenter.x, hipCenter.y, hipCenter.z);
  }
  if (bones.Spine) {
    pointBoneBetween(bones.Spine.pivot, shoulderCenter, hipCenter);
  }
  if (bones.LeftArm && bones.LeftForeArm) {
    pointBoneBetween(bones.LeftArm.pivot, p[11], p[13]);
    pointBoneBetween(bones.LeftForeArm.pivot, p[13], p[15]);
  }
  if (bones.RightArm && bones.RightForeArm) {
    pointBoneBetween(bones.RightArm.pivot, p[12], p[14]);
    pointBoneBetween(bones.RightForeArm.pivot, p[14], p[16]);
  }
  if (bones.LeftUpLeg && bones.LeftLeg) {
    pointBoneBetween(bones.LeftUpLeg.pivot, p[23], p[25]);
    pointBoneBetween(bones.LeftLeg.pivot, p[25], p[27]);
  }
  if (bones.RightUpLeg && bones.RightLeg) {
    pointBoneBetween(bones.RightUpLeg.pivot, p[24], p[26]);
    pointBoneBetween(bones.RightLeg.pivot, p[26], p[28]);
  }
}

function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function extractFaceMetrics(faceLandmarks) {
  if (!faceLandmarks || faceLandmarks.length < 400) {
    faceStateEl.textContent = "No Face";
    faceMetricEl.textContent = "Face: --";
    return { ...currentFaceState };
  }

  faceStateEl.textContent = "Active";
  faceMetricEl.textContent = "Face: OK";

  // Referensi tinggi wajah (dahi ke dagu)
  const faceHeight = Math.max(0.05, dist2D(faceLandmarks[10], faceLandmarks[152]));
  // Bibir atas (13) ke bibir bawah (14)
  const mouthGap = dist2D(faceLandmarks[13], faceLandmarks[14]);
  const mouthOpen = Math.max(0, Math.min(1, ((mouthGap / faceHeight) - 0.02) * 14));

  // Kedipan mata kiri & kanan
  const leftEyeOpen = dist2D(faceLandmarks[159], faceLandmarks[145]) / faceHeight;
  const rightEyeOpen = dist2D(faceLandmarks[386], faceLandmarks[374]) / faceHeight;
  const eyeBlinkLeft = leftEyeOpen < 0.022 ? 1 : Math.max(0, Math.min(1, 1 - (leftEyeOpen - 0.022) / 0.015));
  const eyeBlinkRight = rightEyeOpen < 0.022 ? 1 : Math.max(0, Math.min(1, 1 - (rightEyeOpen - 0.022) / 0.015));

  // Alis (107 ke mata atas 159)
  const browDist = dist2D(faceLandmarks[107], faceLandmarks[159]) / faceHeight;
  const browRaise = Math.max(-0.5, Math.min(1, (browDist - 0.11) * 12));

  return { mouthOpen, eyeBlinkLeft, eyeBlinkRight, browRaise };
}

function captureFrameIfRecording() {
  if (!isRecording) return;
  const t = (performance.now() - recordStartTime) / 1000;
  const frameQuats = {};
  Object.keys(bones).forEach((key) => {
    const q = bones[key].pivot.quaternion;
    frameQuats[key] = [q.x, q.y, q.z, q.w];
  });

  recordedFrames.push({
    time: Number(t.toFixed(3)),
    hipsPos: bones.Hips
      ? [bones.Hips.pivot.position.x, bones.Hips.pivot.position.y, bones.Hips.pivot.position.z]
      : [0, 0, 0],
    bones: frameQuats,
    face: { ...currentFaceState }
  });

  frameCountEl.textContent = String(recordedFrames.length);
  timelineLabel.textContent = `${t.toFixed(1)}s / ${recordedFrames.length} Frames`;
}

// --- 4. REKAM, PUTAR & EKSPOR ANIMASI ---
function buildAnimationClipFromFrames(frames) {
  if (frames.length < 2) return null;
  const times = frames.map((f) => f.time);
  const tracks = [];

  if (bones.Hips) {
    const hipValues = [];
    frames.forEach((f) => hipValues.push(...f.hipsPos));
    tracks.push(new THREE.VectorKeyframeTrack(`${bones.Hips.pivot.name}.position`, times, hipValues));
  }

  Object.keys(bones).forEach((boneName) => {
    const values = [];
    frames.forEach((f) => {
      const q = f.bones[boneName] || [0, 0, 0, 1];
      values.push(...q);
    });
    tracks.push(
      new THREE.QuaternionKeyframeTrack(`${bones[boneName].pivot.name}.quaternion`, times, values)
    );
  });

  return new THREE.AnimationClip("MixamoStyleTake", -1, tracks);
}

recordBtn.addEventListener("click", () => {
  if (!isRecording) {
    isPlayingAnim = false;
    playAnimBtn.textContent = "▶ Putar Hasil";
    recordedFrames = [];
    recordStartTime = performance.now();
    isRecording = true;
    recordBtn.textContent = "■ Stop Rekam";
    recordBtn.classList.add("active");
    statusEl.textContent = "Merekam Body + Face Mocap dari video...";
  } else {
    isRecording = false;
    recordBtn.textContent = "● Rekam Mocap";
    recordBtn.classList.remove("active");

    if (recordedFrames.length >= 2) {
      generatedClip = buildAnimationClipFromFrames(recordedFrames);
      animMixer = new THREE.AnimationMixer(characterGroup);
      const action = animMixer.clipAction(generatedClip);
      action.play();
      animMixer.setTime(0);
      animMixer.update(0);

      lastExportData = {
        format: "mocap-3d-body-face-v1",
        createdAt: new Date().toISOString(),
        frameCount: recordedFrames.length,
        durationSec: recordedFrames[recordedFrames.length - 1].time,
        frames: recordedFrames
      };

      playAnimBtn.disabled = false;
      exportBtn.disabled = false;
      statusEl.textContent = `Selesai merekam ${recordedFrames.length} frame`;
    } else {
      statusEl.textContent = "Rekaman terlalu singkat, coba lagi";
    }
  }
});

playAnimBtn.addEventListener("click", () => {
  if (!generatedClip || !animMixer) return;
  isPlayingAnim = !isPlayingAnim;
  playAnimBtn.textContent = isPlayingAnim ? "❚❚ Jeda Hasil" : "▶ Putar Hasil";
  statusEl.textContent = isPlayingAnim ? "Memutar animasi hasil mocap" : "Animasi dijeda";
});

exportBtn.addEventListener("click", () => {
  if (!lastExportData) return;
  const blob = new Blob([JSON.stringify(lastExportData, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `mixamo-mocap-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  statusEl.textContent = "File JSON animasi berhasil diunduh";
});

// --- 5. MEDIAPIPE POSE + FACEMESH (KHUSUS VIDEO UPLOAD) ---
const pose = new Pose({
  locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`
});

pose.setOptions({
  modelComplexity: 1,
  smoothLandmarks: true,
  minDetectionConfidence: 0.5,
  minTrackingConfidence: 0.5
});

const faceMesh = new FaceMesh({
  locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
});

faceMesh.setOptions({
  maxNumFaces: 1,
  refineLandmarks: false,
  minDetectionConfidence: 0.5,
  minTrackingConfidence: 0.5
});

pose.onResults((results) => {
  if (isPlayingAnim) return;
  applyBodyPose(results.poseWorldLandmarks);
});

faceMesh.onResults((results) => {
  if (isPlayingAnim) return;
  const multiFace = results.multiFaceLandmarks;
  const metrics = extractFaceMetrics(multiFace && multiFace[0]);
  currentFaceState.mouthOpen = metrics.mouthOpen;
  currentFaceState.eyeBlinkLeft = metrics.eyeBlinkLeft;
  currentFaceState.eyeBlinkRight = metrics.eyeBlinkRight;
  currentFaceState.browRaise = metrics.browRaise;
  applyFaceExpression(currentFaceState);
  captureFrameIfRecording();
});

async function analyzeVideoLoop() {
  if (!isVideoActive) return;
  if (!videoElement.paused && !videoElement.ended && videoElement.readyState >= 2 && !isProcessingFrame) {
    isProcessingFrame = true;
    try {
      await pose.send({ image: videoElement });
      await faceMesh.send({ image: videoElement });
    } catch (err) {
      console.error(err);
    } finally {
      isProcessingFrame = false;
    }
  }
  requestAnimationFrame(analyzeVideoLoop);
}

videoFileInput.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  isPlayingAnim = false;
  playAnimBtn.textContent = "▶ Putar Hasil";
  isVideoActive = true;

  const url = URL.createObjectURL(file);
  videoElement.src = url;
  statusEl.textContent = `Video siap: ${file.name} (tekan Play)`;
  faceStateEl.textContent = "Ready";

  videoElement.onplay = () => {
    statusEl.textContent = "Menganalisis Body & Face Mocap...";
    analyzeVideoLoop();
  };

  videoElement.ontimeupdate = () => {
    if (videoElement.duration > 0) {
      const pct = Math.min(100, (videoElement.currentTime / videoElement.duration) * 100);
      timelineFill.style.width = `${pct}%`;
    }
  };

  await videoElement.play().catch(() => {});
});

// --- 6. RENDER LOOP ---
window.addEventListener("resize", () => {
  camera3D.aspect = container.clientWidth / container.clientHeight;
  camera3D.updateProjectionMatrix();
  renderer.setSize(container.clientWidth, container.clientHeight);
});

let prevClock = performance.now();
function renderLoop() {
  requestAnimationFrame(renderLoop);
  const now = performance.now();
  const dt = (now - prevClock) / 1000;
  prevClock = now;

  if (isPlayingAnim && animMixer && lastExportData && lastExportData.frames.length > 0) {
    animMixer.update(dt);
    const dur = Math.max(0.1, lastExportData.durationSec || 1);
    const loopTime = ((now / 1000) % dur);
    const idx = Math.min(
      lastExportData.frames.length - 1,
      Math.floor((loopTime / dur) * lastExportData.frames.length)
    );
    const f = lastExportData.frames[idx];
    if (f && f.face) {
      applyFaceExpression(f.face);
    }
    timelineFill.style.width = `${(loopTime / dur) * 100}%`;
    timelineLabel.textContent = `Playback ${loopTime.toFixed(1)}s / ${dur.toFixed(1)}s`;
  }

  renderer.render(scene, camera3D);
}
renderLoop();
