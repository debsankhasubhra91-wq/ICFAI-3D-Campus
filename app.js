// app.js – ICFAI Campus Map | 3-Floor GLB Building

// ─── GLOBALS ─────────────────────────────────────────────────────────────────
let scene, camera, renderer, controls;
let buildingGroup;
let roomMeshes   = {};
let currentPathMesh  = null;
let startMarkerMesh  = null;
let endMarkerMesh    = null;
let currentFloor = 0;

const FLOOR_SEP    = 16;   // vertical gap between each floor (world units)
const TARGET_SIZE  = 120;  // footprint target width  (scale model to this)
const STAIR_STEPS  = 12;   // steps per staircase flight

// Floor colour palette (slate blue variations)
const FLOOR_COLORS = [0x1e293b, 0x334155, 0x475569];

// ─── INIT ────────────────────────────────────────────────────────────────────
function initThreeJS() {
    const container = document.getElementById('canvas-container');

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);
    scene.fog = new THREE.FogExp2(0x0f172a, 0.003);

    camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 2000);
    camera.position.set(0, 140, 200);

    const isMobile = window.innerWidth <= 768;

    renderer = new THREE.WebGLRenderer({ 
        antialias: !isMobile, // Disable heavy MSAA on mobile devices
        alpha: false,
        powerPreference: "high-performance" // Request dedicated GPU power
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    
    // Hard cap pixel ratio on mobile to drastically improve frame rate
    const pixelRatio = isMobile ? (window.devicePixelRatio > 1 ? 1.5 : 1) : Math.min(window.devicePixelRatio, 2);
    renderer.setPixelRatio(pixelRatio);
    
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; // Faster shadow algorithm on phones
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.outputEncoding = THREE.sRGBEncoding;
    container.appendChild(renderer.domElement);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance   = 5;
    controls.maxDistance   = 600;
    controls.maxPolarAngle = Math.PI / 2 - 0.01;

    // ── Lighting rig ────────────────────────────────────────────────────────
    // Ambient – soft base
    scene.add(new THREE.AmbientLight(0xc8d8f0, 0.5));

    // Hemisphere – sky/ground fill
    const hemi = new THREE.HemisphereLight(0x87ceeb, 0x2a3a5c, 0.35);
    scene.add(hemi);

    // Sun (key light)
    const sun = new THREE.DirectionalLight(0xfff5e6, 1.0);
    sun.position.set(80, 200, 100);
    sun.castShadow = true;
    // Lower shadow map resolution on mobile to save memory and processing
    const shadowRes = isMobile ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowRes, shadowRes);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -200, right: 200, top: 200, bottom: -200, near: 1, far: 600 });
    scene.add(sun);

    // Fill light
    const fill = new THREE.DirectionalLight(0x6eb4d8, 0.4);
    fill.position.set(-60, 80, -80);
    scene.add(fill);

    // Rim light (back edge highlight)
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.3);
    rim.position.set(-100, 50, -120);
    scene.add(rim);

    // Point accent under the building
    const accent = new THREE.PointLight(0x0ea5e9, 0.4, 200, 2);
    accent.position.set(0, -5, 0);
    scene.add(accent);

    // ── Ground ──────────────────────────────────────────────────────────────
    const gnd = new THREE.Mesh(
        new THREE.PlaneGeometry(800, 800),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.95, metalness: 0.05 })
    );
    gnd.rotation.x = -Math.PI / 2;
    gnd.position.y = -1.5;
    gnd.receiveShadow = true;
    scene.add(gnd);

    // Grid overlay on ground
    const grid = new THREE.GridHelper(400, 40, 0x1e293b, 0x1e293b);
    grid.position.y = -1.4;
    grid.material.transparent = true;
    grid.material.opacity = 0.5;
    scene.add(grid);

    // Invisible hitbox group (pathfinding)
    buildingGroup = new THREE.Group();
    scene.add(buildingGroup);
    for (let f = 0; f < NUM_FLOORS; f++) buildFloorHitboxes(f);

    loadGLBModel();

    window.addEventListener('resize', onWindowResize);
    animate();
}

// ─── GLB LOADER ──────────────────────────────────────────────────────────────
function loadGLBModel() {
    const src = (typeof GLB_DATA_URI !== 'undefined') ? GLB_DATA_URI : 'Scholarship_dprtmnt.glb';

    new THREE.GLTFLoader().load(src,
        function (gltf) {
            // --- 1. Measure the raw GLB (Z-up from CAD) ---------------------
            const rawScene = gltf.scene;
            rawScene.rotation.x = -Math.PI / 2;          // lay flat
            const rawBox  = new THREE.Box3().setFromObject(rawScene);
            const rawSize = new THREE.Vector3();
            rawBox.getSize(rawSize);

            const maxXZ     = Math.max(rawSize.x, rawSize.z);
            const scale     = maxXZ > 0 ? TARGET_SIZE / maxXZ : 1;
            const floorThk  = rawSize.y * scale;          // thin height of one slab

            // --- 2. Build 3 floors -------------------------------------------
            for (let fi = 0; fi < NUM_FLOORS; fi++) {
                buildOneFloor(gltf.scene, fi, scale, floorThk);
            }

            // --- 3. Add stairs on 2 sides ------------------------------------
            // We need the centered XZ footprint bounds first
            // (use first floor group)
            const firstFloor = scene.getObjectByName('GLBFloor_0');
            if (firstFloor) {
                const fb = new THREE.Box3().setFromObject(firstFloor);
                addStairs(fb, floorThk);
            }

            // --- 4. Camera ---------------------------------------------------
            const totalH = (NUM_FLOORS - 1) * FLOOR_SEP + floorThk + 20;
            controls.target.set(0, totalH * 0.4, 0);
            camera.position.set(-TARGET_SIZE * 0.6, totalH * 1.4, TARGET_SIZE * 1.2);
            camera.lookAt(0, totalH * 0.4, 0);
            controls.update();
        },
        undefined,
        function (err) {
            console.error('GLB failed:', err);
            buildProceduralFallback();
        }
    );
}

// ─── PER-MESH MATERIAL PALETTE ──────────────────────────────────────────────
// Assigns distinct architectural materials to individual GLB mesh parts
// based on their index within the model, giving each block a unique look.
const MESH_PALETTE = [
    { color: 0x4a7c9b, roughness: 0.45, metalness: 0.10, name: 'concrete-blue'  },
    { color: 0x5e8e6b, roughness: 0.50, metalness: 0.08, name: 'green-panel'    },
    { color: 0x8b7355, roughness: 0.55, metalness: 0.05, name: 'sandstone'      },
    { color: 0x6b5b7b, roughness: 0.48, metalness: 0.12, name: 'purple-wall'    },
    { color: 0x7a6e5d, roughness: 0.60, metalness: 0.06, name: 'warm-concrete'  },
    { color: 0x4d7a8a, roughness: 0.42, metalness: 0.15, name: 'teal-glass'     },
    { color: 0x8a6b5e, roughness: 0.55, metalness: 0.04, name: 'terracotta'     },
    { color: 0x5c7a6e, roughness: 0.50, metalness: 0.10, name: 'sage'           },
    { color: 0x7b8a9b, roughness: 0.40, metalness: 0.18, name: 'steel-blue'     },
    { color: 0x9b8b6b, roughness: 0.58, metalness: 0.07, name: 'buff'           },
    { color: 0x6a8b7a, roughness: 0.52, metalness: 0.09, name: 'celadon'        },
    { color: 0x8b7b8a, roughness: 0.46, metalness: 0.11, name: 'mauve-wall'     },
];

// Floor tint offsets — each floor shifts the hue slightly
const FLOOR_TINT = [
    { r: 0,    g: 0,    b: 0    },   // Basement: base colours
    { r: 0.06, g: 0.08, b: 0.12 },   // 1F: slightly cooler/lighter
    { r: 0.10, g: 0.14, b: 0.18 },   // 2F: even lighter / sky-like
];

function getMeshMaterial(meshIndex, floorIndex) {
    const base = MESH_PALETTE[meshIndex % MESH_PALETTE.length];
    const tint = FLOOR_TINT[floorIndex] || FLOOR_TINT[0];

    const c = new THREE.Color(base.color);
    c.r = Math.min(1, c.r + tint.r);
    c.g = Math.min(1, c.g + tint.g);
    c.b = Math.min(1, c.b + tint.b);

    return new THREE.MeshStandardMaterial({
        color:     c,
        roughness: base.roughness,
        metalness: base.metalness,
        flatShading: false,
        side: window.innerWidth <= 768 ? THREE.FrontSide : THREE.DoubleSide, // Huge fill-rate saving on mobile
    });
}

// Builds one floor by cloning the GLB scene, scaling, centering, and labelling
function buildOneFloor(originalScene, fi, scale, floorThk) {
    const floorGroup = new THREE.Group();
    floorGroup.name  = `GLBFloor_${fi}`;
    floorGroup.position.y = fi * FLOOR_SEP;

    // Deep-clone the scene for this floor
    const clone = originalScene.clone(true);
    clone.rotation.x = -Math.PI / 2;
    clone.scale.setScalar(scale);

    // Apply per-mesh architectural materials + wireframe edge overlay
    let meshIdx = 0;
    clone.traverse(function (child) {
        if (child.isMesh) {
            child.castShadow    = true;
            child.receiveShadow = true;

            // Unique material per mesh part
            child.material = getMeshMaterial(meshIdx, fi);

            // Edge wireframe overlay for architectural line-drawing effect (Skip on mobile, massive GPU saver)
            if (window.innerWidth > 768) {
                const edgeGeo = new THREE.EdgesGeometry(child.geometry, 30);
                const edgeMat = new THREE.LineBasicMaterial({
                    color: 0x1e293b,
                    transparent: true,
                    opacity: 0.25,
                    linewidth: 1,
                });
                const edges = new THREE.LineSegments(edgeGeo, edgeMat);
                edges.userData.isEdgeHelper = true;
                child.add(edges);
            }

            meshIdx++;
        }
    });

    // Center on XZ
    const clBox = new THREE.Box3().setFromObject(clone);
    const clCtr = new THREE.Vector3();
    clBox.getCenter(clCtr);
    clone.position.x = -clCtr.x;
    clone.position.z = -clCtr.z;
    clone.position.y = -clBox.min.y;

    floorGroup.add(clone);
    scene.add(floorGroup);

    // ── Floor slab (solid platform under each floor) ──────────────────────
    const slabGeo = new THREE.BoxGeometry(TARGET_SIZE + 10, 1.2, TARGET_SIZE * 0.85);
    const slabMat = new THREE.MeshStandardMaterial({
        color: fi === 0 ? 0x1e3a5f : fi === 1 ? 0x1e4a6f : 0x1e5a7f,
        roughness: 0.85,
        metalness: 0.08,
    });
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.y = -0.6;
    slab.receiveShadow = true;
    slab.castShadow = true;
    floorGroup.add(slab);

    // ── Floor banner label ────────────────────────────────────────────────────
    // const floorNames = ['Basement / Ground Floor', '1st Floor', '2nd Floor'];
    // const banner = createFloorBanner(floorNames[fi], fi);
    // banner.position.set(0, floorThk + 4, 0);
    // floorGroup.add(banner);

    // ── Room name labels (managed by labels.js) ───────────────────────────
    addLabelsToFloor(floorGroup, fi, floorThk);

    // Hide upper floors initially (floor switcher)
    if (fi > 0) floorGroup.visible = false;
}

// ─── STAIRS (Architectural Open-Riser) ───────────────────────────────────────
// Two staircases: left side (A) and right side (B)
function addStairs(footprintBox, floorThk) {
    const stepH     = FLOOR_SEP / STAIR_STEPS;
    const stepD     = 2.8;
    const stairW    = 6;

    // Use specific X positions to match the nav graph in pathfinding.js
    const sides = [
        { x: -65, label: 'Staircase A' },
        { x: 65, label: 'Staircase B' },
    ];

    const stringerMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    const treadMat    = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5 });
    const railMat     = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.7, roughness: 0.3 });

    sides.forEach(function (side) {
        const stairGroup = new THREE.Group();
        stairGroup.name = side.label;

        // Iterate floors to build flights
        for (let flight = 0; flight < NUM_FLOORS - 1; flight++) {
            const flightGroup = new THREE.Group();
            flightGroup.userData = { isFlight: true, flightIndex: flight };
            const baseY = flight * FLOOR_SEP;

            // Side Stringers (the beams holding the steps)
            const stGeo = new THREE.BoxGeometry(0.4, stepH * STAIR_STEPS, stepD * STAIR_STEPS);
            const stringerL = new THREE.Mesh(stGeo, stringerMat);
            const stringerR = new THREE.Mesh(stGeo, stringerMat);
            
            // Shear rotation so they form a slanted beam
            const angle = Math.atan2(stepH, stepD);
            stringerL.geometry.computeBoundingBox();
            
            // Simpler approach: angled box instead of shear matrix
            const slopeLen = Math.sqrt(Math.pow(stepH * STAIR_STEPS, 2) + Math.pow(stepD * STAIR_STEPS, 2));
            const strBox = new THREE.BoxGeometry(0.4, slopeLen, 1.0);
            const slL = new THREE.Mesh(strBox, stringerMat);
            const slR = new THREE.Mesh(strBox, stringerMat);
            
            slL.rotation.x = -Math.PI/2 + angle;
            slR.rotation.x = -Math.PI/2 + angle;
            
            slL.position.set(side.x - stairW/2 + 0.2, baseY + FLOOR_SEP/2, 0);
            slR.position.set(side.x + stairW/2 - 0.2, baseY + FLOOR_SEP/2, 0);
            
            slL.castShadow = slR.castShadow = true;
            flightGroup.add(slL); flightGroup.add(slR);

            // Treads (Individual open steps)
            for (let s = 0; s < STAIR_STEPS; s++) {
                const geo = new THREE.BoxGeometry(stairW - 0.8, 0.4, stepD - 0.2);
                const step = new THREE.Mesh(geo, treadMat);

                const sy = baseY + s * stepH + stepH; // Tread is at the TOP of the rise
                const sz = (s - STAIR_STEPS / 2) * stepD + stepD / 2;
                step.position.set(side.x, sy, sz);
                step.castShadow = step.receiveShadow = true;
                flightGroup.add(step);
            }

            // Landing slab
            const landGeo = new THREE.BoxGeometry(stairW + 1.0, 0.6, stepD + 2);
            const land    = new THREE.Mesh(landGeo, stringerMat);
            land.position.set(side.x, baseY + FLOOR_SEP + 0.3, (STAIR_STEPS/2) * stepD + 1);
            land.castShadow = land.receiveShadow = true;
            flightGroup.add(land);

            // Continuous Handrails (Left and Right)
            const railGeo = new THREE.CylinderGeometry(0.12, 0.12, slopeLen, 8);
            const railL = new THREE.Mesh(railGeo, railMat);
            const railR = new THREE.Mesh(railGeo, railMat);
            
            railL.rotation.x = -Math.PI/2 + angle;
            railR.rotation.x = -Math.PI/2 + angle;
            
            railL.position.set(side.x - stairW/2 + 0.2, baseY + FLOOR_SEP/2 + 2.5, 0);
            railR.position.set(side.x + stairW/2 - 0.2, baseY + FLOOR_SEP/2 + 2.5, 0);
            flightGroup.add(railL); flightGroup.add(railR);
            
            // Vertical Balusters (Posts)
            for (let s = 0; s < STAIR_STEPS; s += 2) {
                const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6);
                const sy = baseY + s * stepH + stepH + 1.25;
                const sz = (s - STAIR_STEPS / 2) * stepD + stepD / 2;
                
                const postL = new THREE.Mesh(postGeo, railMat);
                postL.position.set(side.x - stairW/2 + 0.2, sy, sz);
                flightGroup.add(postL);
                
                const postR = new THREE.Mesh(postGeo, railMat);
                postR.position.set(side.x + stairW/2 - 0.2, sy, sz);
                flightGroup.add(postR);
            }
            stairGroup.add(flightGroup);
        }

        // Staircase sign
        // const sign = createFloorBanner(side.label, -1);
        // sign.position.set(side.x, (NUM_FLOORS - 1) * FLOOR_SEP + 10, 0);
        // stairGroup.add(sign);

        scene.add(stairGroup);
    });
}

// ─── LABELS ──────────────────────────────────────────────────────────────────
function createFloorBanner(text, floorIndex) {
    const canvas = document.createElement('canvas');
    canvas.width  = 420;
    canvas.height = 60;
    const ctx = canvas.getContext('2d');

    // Background
    const bgColor = floorIndex === -1 ? 'rgba(100,116,139,0.9)'
                  : floorIndex === 0   ? 'rgba(30,64,100,0.92)'
                  : floorIndex === 1   ? 'rgba(30,80,110,0.92)'
                  : 'rgba(30,95,120,0.92)';
    ctx.fillStyle = bgColor;
    ctx.roundRect(0, 0, canvas.width, canvas.height, 12);
    ctx.fill();

    // Accent line
    const accent = floorIndex === -1 ? '#94a3b8' : '#38bdf8';
    ctx.strokeStyle = accent;
    ctx.lineWidth   = 2.5;
    ctx.roundRect(1, 1, canvas.width - 2, canvas.height - 2, 12);
    ctx.stroke();

    ctx.font = 'bold 28px Verdana, Arial, sans-serif';
    ctx.fillStyle   = '#ffffff';
    ctx.textAlign   = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp  = new THREE.Sprite(mat);
    sp.scale.set(22, 5, 1);
    return sp;
}

function createBlockLabel(text) {
    const canvas = document.createElement('canvas');
    canvas.width  = 300;
    canvas.height = 60;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(15,23,42,0.80)';
    ctx.roundRect(0, 0, canvas.width, canvas.height, 10);
    ctx.fill();

    ctx.strokeStyle = 'rgba(56,189,248,0.6)';
    ctx.lineWidth   = 1.5;
    ctx.roundRect(1, 1, canvas.width - 2, canvas.height - 2, 10);
    ctx.stroke();

    ctx.font = 'bold 22px Verdana, Arial, sans-serif';
    ctx.fillStyle   = '#ffffff';
    ctx.textAlign   = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp  = new THREE.Sprite(mat);
    sp.scale.set(13, 4, 1);
    return sp;
}

function createTextSprite(message) {
    const canvas = document.createElement('canvas');
    const ctx    = canvas.getContext('2d');
    canvas.width = 256; canvas.height = 64;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.roundRect(0, 0, 256, 64, 10); ctx.fill();
    ctx.font = 'bold 26px Verdana, Arial, sans-serif';
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(message, 128, 32);
    const tex = new THREE.CanvasTexture(canvas);
    const sp  = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sp.scale.set(8, 2, 1);
    return sp;
}

// ─── FLOOR HITBOXES (invisible, for pathfinding) ─────────────────────────────
function buildFloorHitboxes(floorIndex) {
    const floorGroup = new THREE.Group();
    floorGroup.position.y = floorIndex * FLOOR_SEP;
    floorGroup.name = `Floor_${floorIndex}`;

    ROOM_DATA.filter(r => r.floor === floorIndex).forEach(function (room) {
        const geo = new THREE.BoxGeometry(room.w, 6, room.d);
        const mat = new THREE.MeshStandardMaterial({
            color: 0x475569, transparent: true, opacity: 0.0,
            roughness: 0.4, depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(room.x, 3, room.z);
        mesh.userData = room;
        roomMeshes[room.id] = mesh;
        floorGroup.add(mesh);

        // Door marker
        const doorZ = room.z < 0 ? room.z + room.d / 2 + 0.1 : room.z - room.d / 2 - 0.1;
        const door  = new THREE.Mesh(
            new THREE.PlaneGeometry(3, 5),
            new THREE.MeshBasicMaterial({ color: 0xfbc531 })
        );
        door.position.set(room.x, 2.5, doorZ);
        if (room.z > 0) door.rotation.y = Math.PI;
        floorGroup.add(door);

        // const lbl = createTextSprite(room.name);
        // lbl.position.set(room.x, 6, room.z < 0 ? doorZ + 1 : doorZ - 1);
        // floorGroup.add(lbl);
    });

    if (floorIndex > 0) floorGroup.visible = false;
    buildingGroup.add(floorGroup);
}

// ─── PROCEDURAL FALLBACK ─────────────────────────────────────────────────────
function buildProceduralFallback() {
    for (let f = 0; f < NUM_FLOORS; f++) {
        const fg = buildingGroup.children.find(c => c.name === `Floor_${f}`);
        if (!fg) continue;

        const slab = new THREE.Mesh(
            new THREE.BoxGeometry(100, 1, 60),
            new THREE.MeshStandardMaterial({ color: FLOOR_COLORS[f] })
        );
        slab.position.y = -0.5;
        slab.receiveShadow = true;
        fg.add(slab);

        fg.children.forEach(c => {
            if (c.isMesh && c.userData && c.userData.id) {
                c.material.opacity = 0.85;
                c.material.depthWrite = true;
                c.castShadow = c.receiveShadow = true;
            }
        });

        if (f < NUM_FLOORS - 1) {
            const steps = 12;
            const sh = FLOOR_SEP / steps, sd = 20 / steps;
            for (let i = 0; i < steps; i++) {
                const step = new THREE.Mesh(
                    new THREE.BoxGeometry(7, sh, sd),
                    new THREE.MeshStandardMaterial({ color: 0x64748b })
                );
                step.position.set(55, f * FLOOR_SEP + i * sh + sh / 2, -10 + i * sd);
                step.castShadow = step.receiveShadow = true;
                scene.add(step);
            }
        }
    }
}

// ─── FLOOR SWITCHER ──────────────────────────────────────────────────────────
function setFloor(floorIndex) {
    currentFloor = floorIndex;
    // Show GLB floor groups
    for (let f = 0; f < NUM_FLOORS; f++) {
        const g = scene.getObjectByName(`GLBFloor_${f}`);
        if (g) g.visible = f <= floorIndex;
    }
    // Show hitbox groups
    buildingGroup.children.forEach(function (child) {
        if (child.name.startsWith('Floor_')) {
            const idx = parseInt(child.name.split('_')[1]);
            child.visible = idx <= floorIndex;
        }
    });

    // Show stair flights up to current floor
    ['Staircase A', 'Staircase B'].forEach(name => {
        const stairGroup = scene.getObjectByName(name);
        if (stairGroup) {
            stairGroup.children.forEach(child => {
                if (child.userData && child.userData.isFlight) {
                    // Show flight if it starts on or below the current floor
                    child.visible = child.userData.flightIndex <= floorIndex;
                }
            });
        }
    });

    gsap.to(camera.position, {
        y: 80 + floorIndex * FLOOR_SEP,
        duration: 1,
        ease: 'power2.out',
    });
}

// ─── MARKERS ─────────────────────────────────────────────────────────────────
function createMarker(colorHex, type) {
    const group = new THREE.Group();

    // Large glowing material
    const mat = new THREE.MeshStandardMaterial({ 
        color: colorHex, 
        emissive: colorHex,
        emissiveIntensity: 1.5,
        roughness: 0.2,
        metalness: 0.8
    });

    const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(2.5, 32, 32),
        mat
    );
    sphere.position.y = 3; group.add(sphere);

    const cone = new THREE.Mesh(
        new THREE.ConeGeometry(2.5, 5, 32),
        mat
    );
    cone.rotation.x = Math.PI; group.add(cone);

    if (type === 'end') {
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(3.5, 4.2, 32),
            new THREE.MeshStandardMaterial({ 
                color: colorHex,
                emissive: colorHex,
                emissiveIntensity: 2.0,
                side: THREE.DoubleSide, 
                transparent: true, 
                opacity: 0.9,
                roughness: 0.1
            })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.name = 'halo';
        group.add(ring);
    }
    return group;
}

// ─── HIGHLIGHT & PATH ────────────────────────────────────────────────────────
function highlightRoomAndDrawPath(startRoom, endRoom) {
    Object.values(roomMeshes).forEach(m => {
        m.material.color.setHex(0x475569);
        m.material.emissive.setHex(0x000000);
        m.material.opacity    = 0.0;
        m.material.depthWrite = false;
    });
    if (currentPathMesh)  scene.remove(currentPathMesh);
    if (startMarkerMesh)  scene.remove(startMarkerMesh);
    if (endMarkerMesh)    scene.remove(endMarkerMesh);

    const maxFloor = Math.max(startRoom.floor || 0, endRoom.floor || 0);
    setFloor(maxFloor);
    document.querySelectorAll('.floor-btn').forEach(btn =>
        btn.classList.toggle('active', parseInt(btn.dataset.floor) === maxFloor)
    );

    const targetMesh = roomMeshes[endRoom.id];
    if (targetMesh) {
        targetMesh.material.color.setHex(0xfbc531);
        targetMesh.material.emissive.setHex(0x8a6d1c);
        targetMesh.material.opacity    = 0.5;
        targetMesh.material.depthWrite = true;
    }

    // Immediately hide all labels except start & end (managed by labels.js)
    hideLabelsExcept(startRoom.id, endRoom.id);

    currentPathMesh = createPathMesh(calculatePath(startRoom, endRoom));
    scene.add(currentPathMesh);

    const startPos = getDoorPoint(startRoom);
    startMarkerMesh = createMarker(0x0047AB, 'start');
    startMarkerMesh.position.set(startPos.x, startPos.y + 4, startPos.z);
    scene.add(startMarkerMesh);

    const endPos = getDoorPoint(endRoom);
    endMarkerMesh = createMarker(0xDC143C, 'end');
    endMarkerMesh.position.set(endPos.x, endPos.y + 8, endPos.z);
    scene.add(endMarkerMesh);

    const midX = (startPos.x + endPos.x) / 2;
    const midZ = (startPos.z + endPos.z) / 2;
    const floorY = maxFloor * FLOOR_SEP;
    gsap.to(controls.target,  { x: midX, y: floorY, z: midZ, duration: 1.5, ease: 'power2.out' });
    gsap.to(camera.position,  { x: midX + 40, y: floorY + 60, z: midZ + 60, duration: 1.5, ease: 'power2.out' });
}

// ─── RESET ───────────────────────────────────────────────────────────────────
function resetCamera() {
    gsap.to(controls.target, { x: 0, y: 0, z: 0, duration: 1 });
    gsap.to(camera.position, { x: 0, y: 140, z: 200, duration: 1 });
    setFloor(0);
    document.querySelectorAll('.floor-btn').forEach(btn =>
        btn.classList.toggle('active', parseInt(btn.dataset.floor) === 0)
    );

    if (currentPathMesh)  scene.remove(currentPathMesh);
    if (startMarkerMesh)  scene.remove(startMarkerMesh);
    if (endMarkerMesh)    scene.remove(endMarkerMesh);
    currentPathMesh = startMarkerMesh = endMarkerMesh = null;

    Object.values(roomMeshes).forEach(m => {
        m.material.color.setHex(0x475569);
        m.material.emissive.setHex(0x000000);
        m.material.opacity    = 0.0;
        m.material.depthWrite = false;
    });

    // Restore all room name labels (managed by labels.js)
    restoreAllLabels();
}

// ─── RESIZE ──────────────────────────────────────────────────────────────────
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// ─── ANIMATE ─────────────────────────────────────────────────────────────────
const clock = new THREE.Clock();
function animate() {
    requestAnimationFrame(animate);
    controls.update();
    const t = clock.getElapsedTime();

    if (startMarkerMesh) {
        startMarkerMesh.position.y += Math.sin(t * 4) * 0.05;
        startMarkerMesh.children.forEach(c => {
            if (c.material.emissive) c.material.emissiveIntensity = 1.0 + Math.sin(t * 8) * 0.8;
        });
    }
    
    if (endMarkerMesh) {
        endMarkerMesh.position.y += Math.sin(t * 4) * 0.05;
        endMarkerMesh.children.forEach(c => {
            if (c.name === 'halo') {
                c.scale.setScalar(1 + Math.sin(t * 6) * 0.2);
                c.material.opacity = 0.8 - Math.sin(t * 6) * 0.2;
            } else if (c.material.emissive) {
                c.material.emissiveIntensity = 1.5 + Math.sin(t * 8) * 1.0;
            }
        });
    }
    
    // Animate path: intense neon pulse
    if (currentPathMesh) {
        const tube = currentPathMesh.userData && currentPathMesh.userData.tubeMesh;
        if (tube && tube.material) {
            tube.material.emissiveIntensity = 1.5 + Math.sin(t * 10) * 1.0;
        }
    }
    
    renderer.render(scene, camera);
}

// ─── BOOT ────────────────────────────────────────────────────────────────────
window.onload = initThreeJS;
