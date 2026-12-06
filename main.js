import * as THREE from "three";
import PoissonDiskSampling from "poisson-disk-sampling";

import { Hive, Patch } from "./location.js";
import { Bee } from "./bee.js";
import { MAX_NUM_BEES, NUM_PATCHES, MIN_PER_DAY, WORLD_SIZE, MAX_SIZE, MAX_NUM_PATCHES } from "./parameters.js";


/******************************************************************************\
|                            persistent DOM queries                            |
\******************************************************************************/
const container = document.getElementById("canvas-container");
const simulationColumn = document.getElementById("simulation");
const clockTime = document.getElementById("current-time");
const clockDay = document.getElementById("current-day");

const restartButton = document.getElementById("restart-btn");
const patchesRangeInput = document.getElementById("num-patches-range");
const patchesNumberInput = document.getElementById("num-patches-number");
const beesRangeInput = document.getElementById("num-bees-range");
const beesNumberInput = document.getElementById("num-bees-number");
const nectarRangeInput = document.getElementById("max-nectar-range");
const nectarNumberInput = document.getElementById("max-nectar-number");
const activeBeeLabel = document.getElementById("active-bee-selection-label");
const activeBeeSelection = document.getElementById("active-bee-selection");
const activeBeeData = {
    name: document.getElementById("bee-name-span"),
    hobbies: document.getElementById("bee-hobbies-span"),
    target: document.getElementById("bee-target-span"),
    nectar: document.getElementById("bee-nectar-span"),
    nectarProgress: document.getElementById("bee-progress-circle"),
};

/******************************************************************************\
|                             renderer/canvas setup                            |
\******************************************************************************/
/**
 * @param {boolean} isUpdate if the window size fetch is occuring on a screen resize or not
 */
function getWindowSize(isUpdate) {
    let size;
    console.log(simulationColumn.clientWidth, simulationColumn.clientHeight, container.clientWidth, container.clientHeight, window.innerHeight);
    if (isUpdate) {
        size = simulationColumn.clientWidth;
    } else {
        size = Math.min(container.clientWidth, container.clientHeight);
    }
    if (window.innerHeight * 0.96 > 0) {
        size = Math.min(size, window.innerHeight * 0.96);
    }
    return Math.floor(size);
}

const renderer = new THREE.WebGLRenderer();
const windowSize = getWindowSize(false);
container.style.setProperty("style", `width: ${windowSize}px`);
renderer.setSize(windowSize, windowSize);
renderer.setPixelRatio(window.devicePixelRatio);
container.prepend(renderer.domElement);

let scene;
let camera;
let bees = [];
let activeBeeIndex = 0;
let patches = [];
const aspect = 1;
const frustumSize = WORLD_SIZE;

window.addEventListener("resize", () => {
    console.log("updating size");
    const updatedSize = getWindowSize(true);
    camera.left = -frustumSize * aspect / 2;
    camera.right = frustumSize * aspect / 2;
    camera.top = frustumSize / 2;
    camera.bottom = -frustumSize / 2;
    camera.updateProjectionMatrix();
    renderer.setSize(updatedSize, updatedSize);
    console.log(`${container.style.width} => width: ${updatedSize}px`)
    container.style.setProperty("style", `width: ${updatedSize}px`);
});

/******************************************************************************\
|                          event listeners for inputs                          |
\******************************************************************************/
patchesRangeInput.max = MAX_NUM_PATCHES;
patchesRangeInput.addEventListener("input", () => {
    patchesNumberInput.value = patchesRangeInput.value;
});
patchesNumberInput.addEventListener("input", () => {
    let val = patchesNumberInput.value;
    val = Math.min(Math.max(2, val), MAX_NUM_PATCHES);
    patchesRangeInput.value = val;
});
patchesNumberInput.addEventListener("blur", () => {
    if (patchesNumberInput.value === '' || Number(patchesNumberInput.value) < 2) {
        patchesNumberInput.value = 2;
    } else if (Number(patchesNumberInput.value) > MAX_NUM_PATCHES) {
        patchesNumberInput.value = MAX_NUM_PATCHES;
    }
    patchesRangeInput.value = patchesNumberInput.value;
});

beesRangeInput.max = MAX_NUM_BEES;
beesRangeInput.addEventListener("input", () => {
    beesNumberInput.value = beesRangeInput.value;
});
beesNumberInput.addEventListener("input", () => {
    let val = beesNumberInput.value;
    val = Math.min(Math.max(2, val), MAX_NUM_BEES);
    beesRangeInput.value = val;
});
beesNumberInput.addEventListener("blur", () => {
    if (beesNumberInput.value === '' || Number(beesNumberInput.value) < 2) {
        beesNumberInput.value = 2;
    } else if (Number(beesNumberInput.value) > MAX_NUM_BEES) {
        beesNumberInput.value = MAX_NUM_BEES;
    }
    beesRangeInput.value = beesNumberInput.value;
});

const MAX_NECTAR_AMOUNT = MAX_SIZE * 2;
nectarRangeInput.max = MAX_NECTAR_AMOUNT;
nectarRangeInput.addEventListener("input", () => {
    nectarNumberInput.value = nectarRangeInput.value;
});
nectarNumberInput.addEventListener("input", () => {
    let val = nectarNumberInput.value;
    val = Math.min(Math.max(2, val), MAX_NECTAR_AMOUNT);
    nectarRangeInput.value = val;
});
nectarNumberInput.addEventListener("blur", () => {
    if (nectarNumberInput.value === '' || Number(nectarNumberInput.value) < 2) {
        nectarNumberInput.value = 2;
    } else if (Number(nectarNumberInput.value) > MAX_NECTAR_AMOUNT) {
        nectarNumberInput.value = MAX_NECTAR_AMOUNT;
    }
    nectarRangeInput.value = nectarNumberInput.value;
});

activeBeeSelection.addEventListener("input", () => {
    bees[activeBeeIndex].setInactive();
    if (activeBeeSelection.value === '' || Number(activeBeeSelection.value) < 0) {
        activeBeeSelection.value = 0;
    } else if (Number(activeBeeSelection.value) > Number(beesNumberInput.max)) {
        activeBeeSelection.value = Number(beesNumberInput.max);
    }
    activeBeeIndex = Number(activeBeeSelection.value) - 1;
    bees[activeBeeIndex].setActive(activeBeeData);
});
activeBeeSelection.addEventListener("blur", () => {
    bees[activeBeeIndex].setInactive();
    if (activeBeeSelection.value === '' || Number(activeBeeSelection.value) < 0) {
        activeBeeSelection.value = 0;
    } else if (Number(activeBeeSelection.value) > Number(beesNumberInput.max)) {
        activeBeeSelection.value = Number(beesNumberInput.max);
    }
    activeBeeIndex = Number(activeBeeSelection.value) - 1;
    bees[activeBeeIndex].setActive();
});


function restart() {
    activeBeeSelection.value = 1;
    activeBeeSelection.max = beesNumberInput.value;
    activeBeeLabel.textContent = `Active bee (1-${beesNumberInput.value}):`;

    startSimulation();
}

/******************************************************************************\
|                                animation loop                                |
\******************************************************************************/
function startSimulation() {

    // reset animation
    renderer.setAnimationLoop(null);

    // reset bees and patches
    bees.forEach((bee) => {
        bee.destroy();
    });
    bees = [];
    Patch.reset();
    patches = [];

    // clean up old stuff
    if (scene) {
        scene.traverse((object) => {
            if (object.isMesh && object.geometry) {
                object.geometry.dispose();
            }
            if (object.isMesh && object.material & !object.material.map) {
                if (Array.isArray(object.material)) {
                    object.material.forEach((material) => {
                        material.dispose();
                    });
                } else {
                    object.material.dispose();
                }
            }
        });
    }

    const numPatches = parseInt(patchesRangeInput.value, 10) || NUM_PATCHES;
    const numBees = parseInt(beesRangeInput.value, 10) || MAX_NUM_BEES;

    scene = new THREE.Scene();

    // orthographic camera setup
    const left = -frustumSize * aspect / 2;
    const right = frustumSize * aspect / 2;
    const top = frustumSize / 2;
    const bottom = -frustumSize / 2;
    const near = 0.1;
    const far = 1000;
    camera = new THREE.OrthographicCamera(left, right, top, bottom, near, far);
    camera.position.set(0, 50, 0);
    camera.lookAt(0, 0, 0);
    camera.up.set(0, 0, -1);

    // light setup
    const light = new THREE.AmbientLight(0x5060a0, 3); // dark bluish ambient light
    light.position.set(0, 30, 0);
    scene.add(light);

    const sunIntensity = 5;
    const directionalLight = new THREE.DirectionalLight(0xffffff, sunIntensity); // bright white sunlight
    directionalLight.position.set(0, 30, 0);
    scene.add(directionalLight);

    // ground
    const geometry = new THREE.PlaneGeometry(frustumSize, frustumSize);
    const material = new THREE.MeshPhongMaterial({ color: 0x20ab46, side: THREE.DoubleSide });
    const ground = new THREE.Mesh(geometry, material);
    ground.receiveShadow = true;
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    // time
    let lastTime = 0;
    let currTime = 0.5;
    let currDay = 0;
    let frame = 0;

    // hive
    const hive = new Hive(scene, renderer, frustumSize);

    // Poisson disk sampling for more evenly spaced flower patches
    const totalArea = (frustumSize - 20) ** 2;
    // density is point/area
    const patchDensity = numPatches / totalArea;
    // minimum distance of a randomly distributed uniform sample of patches is expected to be 1 / (2 * sqrt(density))
    // https://doc.esri.com/en/arcgis-pro/latest/tool-reference/spatial-statistics/h-how-average-nearest-neighbor-distance-spatial-st.html
    // I tweaked it O_o
    const minDistance = 0.75 / Math.sqrt(patchDensity);
    var p = new PoissonDiskSampling({
        shape: [frustumSize - 20, frustumSize - 20],
        minDistance: minDistance,
        maxDistance: 4 * minDistance,
        tries: 30
    });
    p.addPoint([frustumSize / 2, frustumSize / 2])

    // insert patches using PDS
    var point;
    while ((point = p.next()) && patches.length < numPatches) {
        let [x, z] = point;
        const patch = new Patch(frustumSize, x - frustumSize / 2 + 10, z - frustumSize / 2 + 10, Number(nectarNumberInput.value));
        scene.add(patch.object);
        patches.push(patch);
    }
    Patch.updateMinMaxDistances(patches);

    // make bees
    for (let i = 0; i < numBees; i++) {
        const bee = new Bee(scene, renderer, frustumSize, hive, patches, currTime);
        bees.push(bee);
    }

    // set the bee specified by the active bee document input as active
    bees[Number(activeBeeSelection.value) - 1].setActive(activeBeeData);

    // actual animation loop
    function animate(time) {
        // if the first frame, skip logic (nothing has happened yet)
        if (lastTime === 0) {
            lastTime = time;
            renderer.render(scene, camera);
            return;
        }

        // get millisecond Δ(time)
        const delta = time - lastTime;
        lastTime = time;

        // if no time has passed or something has gone wrong, skip logic
        if (!delta || isNaN(delta)) {
            renderer.render(scene, camera);
            return;
        }

        // convert real ms unit to simulation day unit
        const deltaDay = delta / 1000 * 1 / (MIN_PER_DAY * 60);
        currTime += deltaDay;
        if (currTime >= 1) {
            currTime = 0;
            currDay += 1;
        }

        // update bee and patch data 
        bees.forEach((bee) => { bee.update(deltaDay, currTime, activeBeeData) });
        patches.forEach((patch) => { patch.update(deltaDay) });

        // calculate the exact hour and minute based on the time of day
        const hour = Math.floor(currTime * 24);
        const minute = Math.floor(60 * (24 * currTime - hour));
        // determine the amount of light hitting the area at that time of day
        const d = 23.5 * Math.PI / 180; // 23.5°
        const lightLevel = Math.max(0, Math.min(1, Math.cos(d) * Math.cos((currTime - 0.5) * Math.PI * 1.3)))

        directionalLight.intensity = lightLevel * sunIntensity;

        // set clock text
        clockTime.textContent = `${String(hour).padStart(2, 0)}:${String(minute).padStart(2, 0)}`;
        clockDay.textContent = currDay;

        renderer.render(scene, camera);
    }

    renderer.setAnimationLoop(animate);
}

// restart when button clicked
restartButton.addEventListener("click", restart);
// start animation by restarting
restart();
