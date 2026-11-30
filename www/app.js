const videoElement = document.getElementById("input-video");
const container = document.getElementById("three-container");
const statusEl = document.getElementById("status");
const toggleBtn = document.getElementById("toggle-btn");
const switchCamBtn = document.getElementById("switch-cam-btn");

let isRunning = false;
let facingMode = "user";
let stream = null;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090a0d);

const camera3D = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.1, 100);
camera3D.position.set(0, 0.2, 2.5);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

const light = new THREE.DirectionalLight(0xffffff, 1.2);
light.position.set(1, 2, 3);
scene.add(light);
scene.add(new THREE.AmbientLight(0x606060));

const gridHelper = new THREE.GridHelper(3, 12, 0x2563eb, 0x1f2937);
gridHelper.position.y = -0.9;
scene.add(gridHelper);

const BONE_CONNECTIONS = [
  [11, 12], [11, 23], [12, 24], [23, 24],
  [11, 13], [13, 15], [12, 14], [14, 16],
  [23, 25], [25, 27], [27, 31],
  [24, 26], [26, 28], [28, 32],
  [0, 11], [0, 12]
];

const jointMeshes = [];
const jointGeo = new THREE.SphereGeometry(0.035, 12, 12);
const jointMat = new THREE.MeshStandardMaterial({ color: 0xef4444 });

for (let i = 0; i < 33; i++) {
  const mesh = new THREE.Mesh(jointGeo, jointMat);
  mesh.visible = false;
  scene.add(mesh);
  jointMeshes.push(mesh);
}

const boneLines = [];
const boneMat = new THREE.LineBasicMaterial({ color: 0x22c55e });

BONE_CONNECTIONS.forEach(() => {
  const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const line = new THREE.Line(geometry, boneMat);
  line.visible = false;
  scene.add(line);
  boneLines.push(line);
});

window.addEventListener("resize", () => {
  camera3D.aspect = container.clientWidth / container.clientHeight;
  camera3D.updateProjectionMatrix();
  renderer.setSize(container.clientWidth, container.clientHeight);
});

function animate() {
  requestAnimationFrame(animate);
  renderer.render(scene, camera3D);
}
animate();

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
  const worldLandmarks = results.poseWorldLandmarks;
  if (!worldLandmarks) {
    statusEl.textContent = "Mencari tubuh...";
    return;
  }
  statusEl.textContent = "3D Tracking Aktif";

  worldLandmarks.forEach((lm, idx) => {
    const mesh = jointMeshes[idx];
    mesh.position.set(-lm.x, -lm.y, -lm.z);
    mesh.visible = lm.visibility > 0.5;
  });

  BONE_CONNECTIONS.forEach(([startIdx, endIdx], idx) => {
    const line = boneLines[idx];
    const startMesh = jointMeshes[startIdx];
    const endMesh = jointMeshes[endIdx];

    if (startMesh.visible && endMesh.visible) {
      const positions = line.geometry.attributes.position.array;
      positions[0] = startMesh.position.x;
      positions[1] = startMesh.position.y;
      positions[2] = startMesh.position.z;
      positions[3] = endMesh.position.x;
      positions[4] = endMesh.position.y;
      positions[5] = endMesh.position.z;
      line.geometry.attributes.position.needsUpdate = true;
      line.visible = true;
    } else {
      line.visible = false;
    }
  });
});

async function processFrame() {
  if (!isRunning) return;
  if (videoElement.readyState >= 2) {
    await pose.send({ image: videoElement });
  }
  requestAnimationFrame(processFrame);
}

async function startCamera() {
  try {
    stopCamera();
    statusEl.textContent = "Membuka kamera...";
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: facingMode, width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false
    });
    videoElement.srcObject = stream;
    await videoElement.play();
    isRunning = true;
    toggleBtn.textContent = "Matikan Kamera";
    processFrame();
  } catch (err) {
    console.error(err);
    statusEl.textContent = "Izin kamera ditolak/gagal";
  }
}

function stopCamera() {
  isRunning = false;
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }
  videoElement.srcObject = null;
  toggleBtn.textContent = "Mulai Kamera";
  statusEl.textContent = "Kamera mati";
}

toggleBtn.addEventListener("click", () => {
  if (!isRunning) startCamera();
  else stopCamera();
});

switchCamBtn.addEventListener("click", () => {
  facingMode = facingMode === "user" ? "environment" : "user";
  videoElement.style.transform = facingMode === "user" ? "scaleX(-1)" : "scaleX(1)";
  if (isRunning) startCamera();
});
