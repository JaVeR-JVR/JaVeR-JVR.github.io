import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const $ = (id) => document.getElementById(id);
const viewport = $("viewport");
const toastEl = $("toast");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x15191c);
scene.fog = new THREE.Fog(0x15191c, 35, 90);

const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 240);
camera.position.set(15, 13, 17);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
viewport.prepend(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 4;
controls.maxDistance = 70;

scene.add(new THREE.HemisphereLight(0xbac8d0, 0x34302c, 2.0));
const sun = new THREE.DirectionalLight(0xffdfbd, 2.4);
sun.position.set(-10, 24, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -30;
sun.shadow.camera.right = 30;
sun.shadow.camera.top = 30;
sun.shadow.camera.bottom = -30;
scene.add(sun);

const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x55595b, roughness: 0.92, metalness: 0.05 });
const floor = new THREE.Mesh(new THREE.BoxGeometry(36, 0.35, 36), floorMaterial);
floor.position.y = -0.18;
floor.receiveShadow = true;
floor.userData.isGround = true;
scene.add(floor);

const grid = new THREE.GridHelper(36, 72, 0x887f71, 0x474b4e);
grid.position.y = 0.004;
scene.add(grid);

const roofGroup = new THREE.Group();
scene.add(roofGroup);

const materialColors = {
  concrete: 0x85898a,
  metal: 0x454b50,
  galvanized: 0x9ba0a0,
  brick: 0x754d43,
  glass: 0x222d32
};
const toolDefinitions = {
  wall: { label: "Wall", icon: "▰", size: [4, 2.6, 0.24], color: materialColors.concrete, variants: ["plain", "flush"] },
  block: { label: "Building block", icon: "▦", size: [3, 3.2, 3], color: 0x777b7d, variants: ["solid", "low"] },
  ventshaft: { label: "Vent shaft", icon: "▤", size: [1.4, 1.5, 1.4], color: materialColors.galvanized, variants: ["small", "large"] },
  duct: { label: "Air duct", icon: "▥", size: [3, 0.7, 0.7], color: materialColors.metal, variants: ["square", "round"] },
  ladder: { label: "Ladder", icon: "╫", size: [0.9, 2.7, 0.14], color: materialColors.metal, variants: ["wall", "fire_escape"] },
  sign: { label: "Wall sign", icon: "▣", size: [1.8, 0.9, 0.16], color: 0xa64a43, variants: ["single", "wide"] },
  railing: { label: "Railing", icon: "┋", size: [3.5, 1.1, 0.12], color: materialColors.metal, variants: ["straight", "corner"] },
  tank: { label: "Water tank", icon: "◉", size: [1.8, 1.8, 1.8], color: materialColors.metal, variants: ["single", "pair"] }
};
const materialNames = Object.keys(materialColors);
const project = {
  name: "ROOFTOP_01",
  version: 1,
  spawn: { pos: [0, 0.1, 5], yaw: 0 },
  objects: [],
  createdAt: new Date().toISOString()
};
let nextId = 1;
let activeTool = "select";
let selected = null;
let dirty = false;
let wireframe = false;
const objectGroups = new Map();
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const tempPoint = new THREE.Vector3();
let pointerDown = null;
let toastTimer = null;
let selectionHelper = null;

function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("visible"), 2300);
}
function setStatus(message) {
  $("statusMessage").textContent = message;
}
function markDirty() {
  dirty = true;
  $("dirtyState").textContent = "YES";
  $("dirtyState").style.color = "#d5a36f";
}
function getMaterial(name) {
  return new THREE.MeshStandardMaterial({
    color: materialColors[name] ?? materialColors.concrete,
    roughness: name === "metal" || name === "galvanized" ? 0.58 : 0.91,
    metalness: name === "metal" || name === "galvanized" ? 0.55 : 0.05,
    wireframe
  });
}
function makePropMesh(type, variant = "default", finish = "concrete") {
  const def = toolDefinitions[type] ?? toolDefinitions.block;
  const group = new THREE.Group();
  const material = getMaterial(finish);
  const [w, h, d] = def.size;
  const addBox = (width, height, depth, x, y, z, mat = material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat.clone());
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  if (type === "ladder") {
    addBox(0.09, h, 0.09, -w * 0.34, h / 2, 0);
    addBox(0.09, h, 0.09, w * 0.34, h / 2, 0);
    for (let y = 0.2; y < h; y += 0.34) addBox(w * 0.74, 0.055, 0.12, 0, y, 0);
  } else if (type === "railing") {
    addBox(w, 0.08, 0.09, 0, h, 0);
    addBox(w, 0.07, 0.09, 0, 0.08, 0);
    for (let x = -w / 2 + 0.12; x <= w / 2; x += 0.45) addBox(0.06, h, 0.07, x, h / 2, 0);
  } else if (type === "ventshaft") {
    addBox(w, h, d, 0, h / 2, 0);
    for (let y = h * 0.62; y < h; y += 0.15) addBox(w * 0.94, 0.045, d * 1.035, 0, y, 0);
    addBox(w * 1.12, 0.12, d * 1.12, 0, h + 0.06, 0);
  } else if (type === "tank") {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.48, h, 16), material.clone());
    mesh.position.y = h / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    addBox(w * 0.95, 0.12, d * 0.95, 0, 0.08, 0, getMaterial("metal"));
  } else {
    const height = type === "block" && variant === "low" ? h * 0.48 : h;
    addBox(w, height, d, 0, height / 2, 0);
    if (type === "duct") {
      for (let x = -w / 2 + 0.2; x < w / 2; x += 0.35) addBox(0.045, h * 1.08, d * 1.12, x, h / 2, 0, getMaterial("galvanized"));
    }
    if (type === "sign") {
      addBox(0.12, height * 1.1, 0.18, -w * 0.37, height / 2, 0.12, getMaterial("metal"));
      addBox(0.12, height * 1.1, 0.18, w * 0.37, height / 2, 0.12, getMaterial("metal"));
    }
  }
  group.traverse((child) => {
    if (child.isMesh) child.material.wireframe = wireframe;
  });
  return group;
}
function worldPositionFromPointer(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  return raycaster.ray.intersectPlane(groundPlane, tempPoint);
}
function snapValue(value) {
  if (!$("snapToggle").checked) return value;
  const step = Number($("snapSize").value) || 0.5;
  return Math.round(value / step) * step;
}
function addObject(type, position = [0, 0, 0], options = {}) {
  if (type === "spawn") {
    project.spawn.pos = [position[0], 0.1, position[2]];
    updateSpawnMarker();
    markDirty();
    setStatus("PLAYER SPAWN UPDATED");
    toast("PLAYER SPAWN MOVED");
    return null;
  }
  const def = toolDefinitions[type] ?? toolDefinitions.block;
  const data = {
    id: options.id ?? nextId++,
    type,
    pos: [...position],
    rot: options.rot ?? 0,
    variant: options.variant ?? def.variants[0] ?? "default",
    finish: options.finish ?? (type === "ventshaft" ? "galvanized" : type === "sign" ? "metal" : "concrete")
  };
  nextId = Math.max(nextId, data.id + 1);
  project.objects.push(data);
  const group = makePropMesh(data.type, data.variant, data.finish);
  group.position.set(...data.pos);
  group.rotation.y = THREE.MathUtils.degToRad(data.rot);
  group.userData.mapId = data.id;
  group.userData.mapType = data.type;
  roofGroup.add(group);
  objectGroups.set(data.id, group);
  refreshOutline();
  selectObject(data.id);
  markDirty();
  return data;
}
function updateSpawnMarker() {
  const existing = scene.getObjectByName("player-spawn-marker");
  if (existing) scene.remove(existing);
  const marker = new THREE.Group();
  marker.name = "player-spawn-marker";
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 1.7, 8),
    new THREE.MeshBasicMaterial({ color: 0xd5a36f })
  );
  stem.position.y = 0.85;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.5, 0.035, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xd5a36f })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.05;
  marker.add(stem, ring);
  marker.position.set(project.spawn.pos[0], 0, project.spawn.pos[2]);
  scene.add(marker);
}
function selectObject(id) {
  selected = id == null ? null : project.objects.find((item) => item.id === id) ?? null;
  if (selectionHelper) {
    scene.remove(selectionHelper);
    selectionHelper.geometry.dispose();
    selectionHelper = null;
  }
  if (selected) {
    const group = objectGroups.get(selected.id);
    if (group) {
      selectionHelper = new THREE.BoxHelper(group, 0xe2b77f);
      selectionHelper.material.depthTest = false;
      selectionHelper.material.transparent = true;
      selectionHelper.material.opacity = 0.95;
      scene.add(selectionHelper);
    }
  }
  updateInspector();
  refreshOutline();
}
function updateInspector() {
  const empty = $("emptyInspector");
  const panel = $("objectInspector");
  if (!selected) {
    empty.classList.remove("hidden");
    panel.classList.add("hidden");
    $("selectionLabel").textContent = "NO SELECTION";
    return;
  }
  empty.classList.add("hidden");
  panel.classList.remove("hidden");
  const def = toolDefinitions[selected.type] ?? toolDefinitions.block;
  $("selectionLabel").textContent = "ID / " + selected.id;
  $("selectedName").textContent = def.label;
  $("selectedType").textContent = "TYPE / " + selected.type.toUpperCase();
  $("selectedIcon").textContent = def.icon;
  $("posX").value = selected.pos[0].toFixed(2);
  $("posY").value = selected.pos[1].toFixed(2);
  $("posZ").value = selected.pos[2].toFixed(2);
  $("rotationInput").value = selected.rot;
  $("rotationValue").textContent = selected.rot + "°";
  $("finishInput").value = selected.finish;
  $("variantInput").replaceChildren();
  for (const variant of def.variants) {
    const option = document.createElement("option");
    option.value = variant;
    option.textContent = variant.toUpperCase().replaceAll("_", " ");
    option.selected = selected.variant === variant;
    $("variantInput").append(option);
  }
}
function refreshOutline() {
  const root = $("sceneOutline");
  root.replaceChildren();
  $("objectCount").textContent = project.objects.length + " OBJECTS";
  $("outlineCount").textContent = String(project.objects.length).padStart(2, "0");
  if (!project.objects.length) {
    const empty = document.createElement("div");
    empty.className = "outline-empty";
    empty.textContent = "No objects in this scene.";
    root.append(empty);
    return;
  }
  for (const item of project.objects) {
    const def = toolDefinitions[item.type] ?? toolDefinitions.block;
    const button = document.createElement("button");
    button.type = "button";
    button.className = selected?.id === item.id ? "selected" : "";
    const icon = document.createElement("span");
    icon.textContent = def.icon;
    const name = document.createElement("span");
    name.textContent = def.label + " #" + item.id;
    const variant = document.createElement("small");
    variant.textContent = item.variant.toUpperCase();
    button.append(icon, name, variant);
    button.addEventListener("click", () => selectObject(item.id));
    root.append(button);
  }
}
function rebuildObject(item) {
  const old = objectGroups.get(item.id);
  if (old) {
    roofGroup.remove(old);
    old.traverse((child) => {
      if (child.isMesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    });
  }
  const group = makePropMesh(item.type, item.variant, item.finish);
  group.position.set(...item.pos);
  group.rotation.y = THREE.MathUtils.degToRad(item.rot);
  group.userData.mapId = item.id;
  roofGroup.add(group);
  objectGroups.set(item.id, group);
}
function changeSelected(key, value) {
  if (!selected) return;
  if (key === "x") selected.pos[0] = Number(value) || 0;
  if (key === "y") selected.pos[1] = Number(value) || 0;
  if (key === "z") selected.pos[2] = Number(value) || 0;
  if (key === "rot") selected.rot = Number(value) || 0;
  if (key === "variant") selected.variant = value;
  if (key === "finish") selected.finish = value;
  rebuildObject(selected);
  selectObject(selected.id);
  updateInspector();
  refreshOutline();
  markDirty();
}
function deleteSelected() {
  if (!selected) return;
  const id = selected.id;
  const group = objectGroups.get(id);
  if (group) {
    roofGroup.remove(group);
    group.traverse((child) => {
      if (child.isMesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    });
  }
  objectGroups.delete(id);
  project.objects = project.objects.filter((item) => item.id !== id);
  selected = null;
  updateInspector();
  refreshOutline();
  markDirty();
  toast("OBJECT DELETED");
}
function setTool(tool) {
  activeTool = tool;
  document.querySelectorAll(".tool-button").forEach((button) => button.classList.toggle("active", button.dataset.tool === tool));
  $("toolStatus").textContent = "TOOL / " + tool.toUpperCase();
  renderer.domElement.style.cursor = tool === "select" ? "default" : "crosshair";
}
function placeAt(point) {
  const x = snapValue(point.x);
  const z = snapValue(point.z);
  $("coordsStatus").textContent = "X " + x.toFixed(2) + " / Z " + z.toFixed(2);
  if (activeTool === "select") return;
  if (activeTool === "spawn") {
    addObject("spawn", [x, 0, z]);
    return;
  }
  const object = addObject(activeTool, [x, 0, z]);
  if (object) toast(toolDefinitions[activeTool].label.toUpperCase() + " PLACED");
}
function pickObject(event) {
  worldPositionFromPointer(event);
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const intersections = raycaster.intersectObjects(roofGroup.children, true);
  if (!intersections.length) {
    selectObject(null);
    return;
  }
  let current = intersections[0].object;
  while (current && current.parent !== roofGroup) current = current.parent;
  selectObject(current?.userData.mapId ?? null);
}
renderer.domElement.addEventListener("pointerdown", (event) => {
  pointerDown = { x: event.clientX, y: event.clientY, button: event.button };
});
renderer.domElement.addEventListener("pointerup", (event) => {
  if (!pointerDown || event.button !== 0) return;
  const moved = Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y);
  pointerDown = null;
  if (moved > 5) return;
  if (activeTool === "select") {
    pickObject(event);
  } else {
    const point = worldPositionFromPointer(event);
    if (point) placeAt(point);
  }
});
renderer.domElement.addEventListener("pointermove", (event) => {
  const point = worldPositionFromPointer(event);
  if (point) {
    const x = snapValue(point.x);
    const z = snapValue(point.z);
    $("coordsStatus").textContent = "X " + x.toFixed(2) + " / Z " + z.toFixed(2);
  }
});

function projectSnapshot() {
  return {
    format: "hidden-roof-workshop",
    editorVersion: "0.0.1",
    name: project.name,
    createdAt: project.createdAt,
    updatedAt: new Date().toISOString(),
    spawn: structuredClone(project.spawn),
    objects: project.objects.map((item) => ({ ...item, pos: [...item.pos] }))
  };
}
function gameShapeSnapshot() {
  return {
    version: 4,
    spawn: { pos: [...project.spawn.pos], yaw: project.spawn.yaw },
    props: project.objects.map((item) => ({
      type: item.type,
      pos: [...item.pos],
      rot: Math.round(item.rot / 90),
      ...(item.variant ? { variant: item.variant } : {})
    })),
    pickups: [],
    paint: true,
    interiors: []
  };
}
function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
  dirty = false;
  $("dirtyState").textContent = "NO";
  $("dirtyState").style.color = "";
  setStatus("EXPORTED / " + filename);
}
function exportMap() {
  const safeName = (project.name || "ROOFTOP").trim().replace(/[^a-z0-9_-]+/gi, "_").toLowerCase();
  downloadJson(safeName + ".level-data.json", gameShapeSnapshot());
  toast("LEVEL-DATA JSON EXPORTED");
}
function exportProject() {
  const safeName = (project.name || "ROOFTOP").trim().replace(/[^a-z0-9_-]+/gi, "_").toLowerCase();
  downloadJson(safeName + ".hrmap.json", projectSnapshot());
  toast("WORKSHOP PROJECT EXPORTED");
}
function clearMap() {
  for (const group of objectGroups.values()) {
    roofGroup.remove(group);
    group.traverse((child) => {
      if (child.isMesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    });
  }
  objectGroups.clear();
  project.objects = [];
  project.spawn = { pos: [0, 0.1, 5], yaw: 0 };
  updateSpawnMarker();
  selectObject(null);
  refreshOutline();
}
function importMapObject(data) {
  if (!data || typeof data !== "object") throw new Error("JSON ROOT MUST BE AN OBJECT");
  clearMap();
  if (data.format === "hidden-roof-workshop") {
    project.name = String(data.name || "IMPORTED_MAP").slice(0, 48);
    project.spawn = data.spawn ?? project.spawn;
    for (const item of data.objects ?? []) {
      if (!toolDefinitions[item.type]) continue;
      addObject(item.type, item.pos ?? [0, 0, 0], {
        id: item.id,
        rot: item.rot ?? 0,
        variant: toolDefinitions[item.type].variants.includes(item.variant) ? item.variant : toolDefinitions[item.type].variants[0],
        finish: materialNames.includes(item.finish) ? item.finish : "concrete"
      });
    }
  } else if (Array.isArray(data.props) && data.spawn?.pos) {
    project.name = String(data.name || "IMPORTED_LEVEL").slice(0, 48);
    project.spawn = { pos: [...data.spawn.pos], yaw: data.spawn.yaw ?? 0 };
    for (const prop of data.props) {
      if (!toolDefinitions[prop.type]) continue;
      const def = toolDefinitions[prop.type];
      addObject(prop.type, prop.pos ?? [0, 0, 0], {
        id: prop.id,
        rot: Number(prop.rot ?? 0) * 90,
        variant: def.variants.includes(prop.variant) ? prop.variant : def.variants[0]
      });
    }
  } else {
    throw new Error("UNSUPPORTED MAP JSON SHAPE");
  }
  $("mapName").value = project.name;
  $("viewportTitle").textContent = project.name;
  updateSpawnMarker();
  selectObject(null);
  markDirty();
  toast("MAP IMPORTED INTO WORKSHOP");
}
function importFile(file) {
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) {
    toast("FILE TOO LARGE / 20 MB LIMIT");
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    try {
      importMapObject(JSON.parse(String(reader.result)));
    } catch (error) {
      toast("IMPORT FAILED / " + error.message);
    }
  };
  reader.onerror = () => toast("FILE READ FAILED");
  reader.readAsText(file);
}
function persistLocal() {
  try {
    localStorage.setItem("jvr-hidden-roof-workshop-v1", JSON.stringify(projectSnapshot()));
    dirty = false;
    $("dirtyState").textContent = "NO";
    $("dirtyState").style.color = "";
    setStatus("SAVED LOCALLY");
    toast("PROJECT SAVED IN THIS BROWSER");
  } catch {
    toast("LOCAL SAVE FAILED / STORAGE UNAVAILABLE");
  }
}
function restoreLocal() {
  try {
    const raw = localStorage.getItem("jvr-hidden-roof-workshop-v1");
    if (!raw) return false;
    importMapObject(JSON.parse(raw));
    dirty = false;
    $("dirtyState").textContent = "NO";
    return true;
  } catch {
    return false;
  }
}
function focusScene() {
  controls.target.set(0, 0, 0);
  camera.position.set(15, 13, 17);
  controls.update();
}
function resize() {
  const width = Math.max(1, viewport.clientWidth);
  const height = Math.max(1, viewport.clientHeight);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  if (selectionHelper) selectionHelper.update();
  renderer.render(scene, camera);
}
function addStarterScene() {
  addObject("block", [-5, 0, -4], { variant: "solid", finish: "concrete" });
  addObject("wall", [0, 0, -7], { finish: "concrete" });
  addObject("ventshaft", [4.5, 0, -3], { finish: "galvanized" });
  addObject("duct", [3, 0, 1], { finish: "metal" });
  addObject("ladder", [-7, 0, 1], { finish: "metal" });
  addObject("sign", [0, 0, 5], { finish: "metal" });
  selectObject(null);
  markDirty();
}

document.querySelectorAll(".tool-button").forEach((button) => {
  button.addEventListener("click", () => setTool(button.dataset.tool));
});
document.querySelectorAll(".nav-tab").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".nav-tab").forEach((tab) => tab.classList.toggle("active", tab === button));
    document.querySelectorAll(".panel-section").forEach((section) => section.classList.toggle("hidden", section.dataset.view !== button.dataset.panel));
  });
});
document.querySelectorAll("[data-place]").forEach((button) => {
  button.addEventListener("click", () => {
    setTool(button.dataset.place);
    document.querySelector('[data-panel="scene"]').click();
  });
});
$("mapName").addEventListener("input", () => {
  project.name = $("mapName").value.slice(0, 48);
  $("viewportTitle").textContent = project.name || "UNTITLED";
  markDirty();
});
$("posX").addEventListener("change", (event) => changeSelected("x", event.target.value));
$("posY").addEventListener("change", (event) => changeSelected("y", event.target.value));
$("posZ").addEventListener("change", (event) => changeSelected("z", event.target.value));
$("rotationInput").addEventListener("input", (event) => changeSelected("rot", event.target.value));
$("variantInput").addEventListener("change", (event) => changeSelected("variant", event.target.value));
$("finishInput").addEventListener("change", (event) => changeSelected("finish", event.target.value));
$("deleteObjectBtn").addEventListener("click", deleteSelected);
$("newMapBtn").addEventListener("click", () => {
  if (dirty && !window.confirm("Discard unsaved changes and create a new map?")) return;
  clearMap();
  project.name = "UNTITLED_MAP";
  $("mapName").value = project.name;
  $("viewportTitle").textContent = project.name;
  markDirty();
  setStatus("NEW MAP CREATED");
});
$("importBtn").addEventListener("click", () => $("fileInput").click());
$("fileInput").addEventListener("change", (event) => importFile(event.target.files?.[0]));
$("exportBtn").addEventListener("click", exportMap);
$("downloadProjectBtn").addEventListener("click", exportProject);
$("saveLocalBtn").addEventListener("click", persistLocal);
$("placeAtCenterBtn").addEventListener("click", () => {
  if (activeTool === "select") {
    toast("CHOOSE A BUILD TOOL FIRST");
    return;
  }
  placeAt(controls.target);
});
$("focusSceneBtn").addEventListener("click", focusScene);
$("resetCameraBtn").addEventListener("click", focusScene);
$("gridToggle").addEventListener("change", (event) => { grid.visible = event.target.checked; });
$("gridQuickBtn").addEventListener("click", () => { grid.visible = !grid.visible; $("gridToggle").checked = grid.visible; });
$("wireToggle").addEventListener("change", (event) => {
  wireframe = event.target.checked;
  for (const group of roofGroup.children) group.traverse((child) => {
    if (child.isMesh && child.material) child.material.wireframe = wireframe;
  });
});
$("dropZone").addEventListener("click", () => $("fileInput").click());
$("dropZone").addEventListener("dragover", (event) => { event.preventDefault(); $("dropZone").classList.add("dragging"); });
$("dropZone").addEventListener("dragleave", () => $("dropZone").classList.remove("dragging"));
$("dropZone").addEventListener("drop", (event) => {
  event.preventDefault();
  $("dropZone").classList.remove("dragging");
  importFile(event.dataTransfer.files?.[0]);
});
window.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
    event.preventDefault();
    persistLocal();
  }
  if (event.key.toLowerCase() === "f" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) focusScene();
  const shortcuts = { "v": "select", "1": "wall", "2": "block", "3": "ventshaft", "4": "duct", "5": "ladder", "6": "sign", "7": "spawn" };
  if (shortcuts[event.key.toLowerCase()] && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) setTool(shortcuts[event.key.toLowerCase()]);
  if ((event.key === "Delete" || event.key === "Backspace") && selected && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) deleteSelected();
});
window.addEventListener("resize", resize);
window.addEventListener("beforeunload", (event) => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = "";
  }
});

try {
  resize();
  if (!restoreLocal()) addStarterScene();
  updateSpawnMarker();
  setTool("select");
  $("viewportLoading").classList.add("hidden");
  setStatus("READY / LOCAL EDITOR");
  animate();
} catch (error) {
  $("viewportLoading").innerHTML = "<b>VIEWPORT FAILED</b><small>" + String(error.message || error) + "</small>";
  setStatus("VIEWPORT ERROR");
}
