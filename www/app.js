const videoElement = document.getElementById("input-video");
const container = document.getElementById("three-container");
const statusEl = document.getElementById("status");
const recBadge = document.getElementById("rec-badge");
const modeBadge = document.getElementById("mode-badge");

const toggleCamBtn = document.getElementById("toggle-cam-btn");
const switchCamBtn = document.getElementById("switch-cam-btn");
const resetCamBtn = document.getElementById("reset-cam-btn");
const videoFileInput = document.getElementById("video-file-input");
const glbFileInput = document.getElementById("glb-file-input");

const recordBtn = document.getElementById("record-btn");
const playAnimBtn = document.getElementById("play-anim-btn");
const exportBtn = document.getElementById("export-btn");

let isRunning = false;
let isVideoFileMode = false;
let facingMode = "user";
let stream = null;

// --- 1. SCENE 3D & ORBIT KONTROL ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07090e);

const camera3D = new THREE.PerspectiveCamera(
  48,
  container.clientWidth / container.clientHeight,
  0.1,
  100
);

let orbitYaw = 0;
let orbitPitch = 0.15;
let orbitDist = 3.2;
const orbitTarget = new THREE.Vector3(0, 0.1, 0);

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

const dirLight = new THREE.DirectionalLight(0xffffff, 1.3);
dirLight.position.set(2, 4, 3);
scene.add(dirLight);
scene.add(new THREE.AmbientLight(0x70788c));

const grid = new THREE.GridHelper(4, 16, 0x2563eb, 0x1b2232);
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
  orbitPitch = Math.max(-1.1, Math.min(1.2, orbitPitch + dy * 0.006));
  updateCameraOrbit();
});

window.addEventListener("pointerup", () => {
  isDragging = false;
});

resetCamBtn.addEventListener("click", () => {
  orbitYaw = 0;
  orbitPitch = 0.15;
  orbitDist = 3.2;
  updateCameraOrbit();
});

// --- 2. KARAKTER RIGGED HUMANOID (ALA MANNEQUIN / MIXAMO) ---
const characterGroup = new THREE.Group();
scene.add(characterGroup);

const boneMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.4, metalness: 0.1 });
const jointMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 });
const headMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 });

const bones = {};

function createLimb(parent, name, length, radius, isHead = false) {
  const pivot = new THREE.Group();
  pivot.name = name;
  parent.add(pivot);

  const jointMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.15, 12, 12), jointMat);
  pivot.add(jointMesh);

  const mesh = new THREE.Mesh(
    isHead
      ? new THREE.SphereGeometry(length * 0.65, 16, 16)
      : new THREE.CapsuleGeometry
      ? new THREE.CapsuleGeometry(radius, Math.max(0.02, length - radius * 2), 6, 12)
      : new THREE.CylinderGeometry(radius, radius * 0.85, length, 12),
    isHead ? headMat : boneMat
  );

  if (!isHead) {
    mesh.position.y = -length / 2;
  } else {
    mesh.position.y = length * 0.55;
  }

  pivot.add(mesh);
  bones[name] = { pivot, length };
  return pivot;
}

// Bangun hierarki rig tubuh
const hips = createLimb(characterGroup, "Hips", 0.14, 0.075);
hips.position.set(0, 0.0, 0);

const spine = createLimb(hips, "Spine", 0.32, 0.065);
spine.position.set(0, 0.08, 0);
spine.rotation.z = Math.PI;

const chest = createLimb(spine, "Chest", 0.24, 0.07);
chest.position.set(0, -0.32, 0);

const neck = createLimb(chest, "Neck", 0.12, 0.04);
neck.position.set(0, -0.24, 0);

const head = createLimb(neck, "Head", 0.22, 0.08, true);
head.position.set(0, -0.12, 0);

// Lengan kiri & kanan
const leftUpperArm = createLimb(chest, "LeftArm", 0.28, 0.045);
leftUpperArm.position.set(0.22, -0.2, 0);

const leftForeArm = createLimb(leftUpperArm, "LeftForeArm", 0.25, 0.038);
leftForeArm.position.set(0, -0.28, 0);

const rightUpperArm = createLimb(chest, "RightArm", 0.28, 0.045);
rightUpperArm.position.set(-0.22, -0.2, 0);

const rightForeArm = createLimb(rightUpperArm, "RightForeArm", 0.25, 0.038);
rightForeArm.position.set(0, -0.28, 0);

// Kaki kiri & kanan
const leftThigh = createLimb(hips, "LeftUpLeg", 0.42, 0.055);
leftThigh.position.set(0.11, -0.05, 0);

const leftShin = createLimb(leftThigh, "LeftLeg", 0.4, 0.045);
leftShin.position.set(0, -0.42, 0);

const rightThigh = createLimb(hips, "RightUpLeg", 0.42, 0.055);
rightThigh.position.set(-0.11, -0.05, 0);

const rightShin = createLimb(rightThigh, "RightLeg", 0.4, 0.045);
rightShin.position.set(0, -0.42, 0);

// Dukungan unggah karakter .GLB kustom
const gltfLoader = new THREE.GLTFLoader();
glbFileInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  gltfLoader.load(
    url,
    (gltf) => {
      characterGroup.clear();
      const model = gltf.scene;
      model.scale.setScalar(1.0);
      model.position.set(0, -0.95, 0);
      characterGroup.add(model);
      statusEl.textContent = `Model GLB dimuat: ${file.name}`;
      URL.revokeObjectURL(url);
    },
    undefined,
    () => {
      statusEl.textContent = "Gagal memuat file GLB";
    }
  );
});

// --- 3. RETARGETING POSE 3D KE TULANG ---
const downVec = new THREE.Vector3(0, -1, 0);

function pointBoneBetween(pivot, startPt, endPt) {
  const dir = new THREE.Vector3().subVectors(endPt, startPt);
  if (dir.lengthSq() < 0.00001) return;
  dir.normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(downVec, dir);
  pivot.quaternion.copy(quat);
}

function toVec3(lm) {
  return new THREE.Vector3(-lm.x, -lm.y, -lm.z);
}

let isRecording = false;
let isPlayingAnim = false;
let recordedFrames = [];
let recordStartTime = 0;
let animMixer = null;
let generatedClip = null;
let lastExportData = null;

function applyPoseToRig(worldLandmarks) {
  if (!worldLandmarks || worldLandmarks.length < 29) return;

  const p = worldLandmarks.map(toVec3);
  const hipCenter = new THREE.Vector3().addVectors(p[23], p[24]).multiplyScalar(0.5);
  const shoulderCenter = new THREE.Vector3().addVectors(p[11], p[12]).multiplyScalar(0.5);

  if (bones.Hips) {
    bones.Hips.pivot.position.set(hipCenter.x, hipCenter.y, hipCenter.z);
  }

  if (bones.Spine && bones.Spine.pivot) {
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

  if (isRecording) {
    const t = (performance.now() - recordStartTime) / 1000;
    const frameQuats = {};
    Object.keys(bones).forEach((key) => {
      const q = bones[key].pivot.quaternion;
      frameQuats[key] = [q.x, q.y, q.z, q.w];
    });
    recordedFrames.push({
      time: Number(t.toFixed(3)),
      hipsPos: [hips.position.x, hips.position.y, hips.position.z],
      bones: frameQuats
    });
  }
}

// --- 4. REKAM & PUTAR ULANG ANIMATION CLIP ---
function buildAnimationClipFromFrames(frames) {
  if (frames.length < 2) return null;
  const times = frames.map((f) => f.time);
  const tracks = [];

  const hipValues = [];
  frames.forEach((f) => hipValues.push(...f.hipsPos));
  tracks.push(new THREE.VectorKeyframeTrack(".position", times, hipValues));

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

  return new THREE.AnimationClip("MocapTake", -1, tracks);
}

recordBtn.addEventListener("click", () => {
  if (!isRecording) {
    isPlayingAnim = false;
    playAnimBtn.textContent = "Putar Anim";
    recordedFrames = [];
    recordStartTime = performance.now();
    isRecording = true;
    recBadge.classList.remove("hidden");
    recordBtn.textContent = "Stop Rekam";
    recordBtn.classList.add("active");
    statusEl.textContent = "Merekam gerakan 3D...";
  } else {
    isRecording = false;
    recBadge.classList.add("hidden");
    recordBtn.textContent = "Rekam";
    recordBtn.classList.remove("active");

    if (recordedFrames.length >= 2) {
      generatedClip = buildAnimationClipFromFrames(recordedFrames);
      animMixer = new THREE.AnimationMixer(characterGroup);
      const action = animMixer.clipAction(generatedClip);
      action.play();
      animMixer.setTime(0);
      animMixer.update(0);
      isPlayingAnim = false;

      lastExportData = {
        createdAt: new Date().toISOString(),
        fpsApprox: Math.round(recordedFrames.length / Math.max(0.1, recordedFrames[recordedFrames.length - 1].time)),
        frameCount: recordedFrames.length,
        frames: recordedFrames
      };

      playAnimBtn.disabled = false;
      exportBtn.disabled = false;
      statusEl.textContent = `Terekam ${recordedFrames.length} frame`;
    } else {
      statusEl.textContent = "Gerakan terlalu singkat untuk direkam";
    }
  }
});

playAnimBtn.addEventListener("click", () => {
  if (!generatedClip || !animMixer) return;
  isPlayingAnim = !isPlayingAnim;
  playAnimBtn.textContent = isPlayingAnim ? "Jeda Anim" : "Putar Anim";
  statusEl.textContent = isPlayingAnim ? "Memutar animasi rekaman" : "Animasi dijeda";
});

exportBtn.addEventListener("click", () => {
  if (!lastExportData) return;
  const blob = new Blob([JSON.stringify(lastExportData, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `mocap-anim-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  statusEl.textContent = "File animasi JSON diunduh";
});

// --- 5. MEDIAPIPE POSE & LOOP RENDER ---
const pose = new Pose({
  locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`
});

pose.setOptions({
  modelComplexity: 1,
  smoothLandmarks: true,
  minDetectionConfidence: 0.5,
  minTrackingConfidence: 0.5
});

pose.onResults((results) => {
  if (isPlayingAnim) return;
  if (!results.poseWorldLandmarks) {
    statusEl.textContent = "Mencari pose tubuh...";
    return;
  }
  statusEl.textContent = isRecording ? "Merekam Rig 3D..." : "Rig 3D Aktif";
  applyPoseToRig(results.poseWorldLandmarks);
});

async function processFrame() {
  if (!isRunning) return;
  if (!videoElement.paused && !videoElement.ended && videoElement.readyState >= 2) {
    await pose.send({ image: videoElement });
  }
  requestAnimationFrame(processFrame);
}

// --- 6. KONTROL KAMERA & UNGGAH VIDEO ---
async function startCamera() {
  try {
    stopMedia();
    isVideoFileMode = false;
    modeBadge.textContent = "LIVE";
    videoElement.removeAttribute("controls");
    videoElement.classList.toggle("mirrored", facingMode === "user");

    statusEl.textContent = "Membuka kamera...";
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode, width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false
    });
    videoElement.srcObject = stream;
    await videoElement.play();
    isRunning = true;
    toggleCamBtn.textContent = "Matikan Kamera";
    processFrame();
  } catch (err) {
    console.error(err);
    statusEl.textContent = "Gagal akses kamera";
  }
}

videoFileInput.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  stopMedia();
  isVideoFileMode = true;
  modeBadge.textContent = "VIDEO";
  videoElement.classList.remove("mirrored");
  videoElement.setAttribute("controls", "true");

  const url = URL.createObjectURL(file);
  videoElement.src = url;
  isRunning = true;
  toggleCamBtn.textContent = "Hentikan Video";
  statusEl.textContent = `Video siap: ${file.name}`;

  videoElement.onplay = () => {
    processFrame();
  };
  await videoElement.play().catch(() => {});
});

function stopMedia() {
  isRunning = false;
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }
  videoElement.pause();
  videoElement.removeAttribute("src");
  videoElement.srcObject = null;
  videoElement.load();
  toggleCamBtn.textContent = "Mulai Kamera";
  statusEl.textContent = "Media dihentikan";
}

toggleCamBtn.addEventListener("click", () => {
  if (!isRunning) startCamera();
  else stopMedia();
});

switchCamBtn.addEventListener("click", () => {
  if (isVideoFileMode) {
    statusEl.textContent = "Mode file video aktif";
    return;
  }
  facingMode = facingMode === "user" ? "environment" : "user";
  if (isRunning) startCamera();
});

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

  if (isPlayingAnim && animMixer) {
    animMixer.update(dt);
  }

  renderer.render(scene, camera3D);
}
renderLoop();
