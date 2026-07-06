// editor.js - Interactive Layout Editor for aligning hitboxes with the 3D model
// Press Ctrl+E to toggle

let editModeActive = false;
let selectedRoomMesh = null;
let dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let isDragging = false;
let dragOffset = new THREE.Vector3();
let raycaster = new THREE.Raycaster();
let mouse = new THREE.Vector2();

// Create UI Panel
const editorUI = document.createElement('div');
editorUI.id = 'layout-editor-ui';
editorUI.innerHTML = `
    <div style="background: rgba(15,23,42,0.95); border: 1px solid #38bdf8; border-radius: 12px; padding: 20px; width: 300px; color: white; font-family: sans-serif; box-shadow: 0 10px 30px rgba(0,0,0,0.8);">
        <h3 style="margin-top:0; color:#38bdf8;">Layout Editor <span style="font-size:0.7em;color:#94a3b8">(Ctrl+E)</span></h3>
        
        <label style="display:block; margin-top:10px; font-size: 0.9em; color:#94a3b8;">Room ID (Don't change)</label>
        <input type="text" id="editor-id" disabled style="width:100%; padding:8px; margin-top:4px; background:rgba(255,255,255,0.1); border:none; color:white; border-radius:4px;">
        
        <label style="display:block; margin-top:10px; font-size: 0.9em; color:#94a3b8;">Room Name</label>
        <input type="text" id="editor-name" style="width:100%; padding:8px; margin-top:4px; background:rgba(255,255,255,0.1); border:1px solid #475569; color:white; border-radius:4px;">
        
        <label style="display:block; margin-top:10px; font-size: 0.9em; color:#94a3b8;">Width (W)</label>
        <input type="range" id="editor-w" min="5" max="100" step="1" style="width:100%; margin-top:4px;">
        
        <label style="display:block; margin-top:10px; font-size: 0.9em; color:#94a3b8;">Depth (D)</label>
        <input type="range" id="editor-d" min="5" max="100" step="1" style="width:100%; margin-top:4px;">

        <p style="font-size: 0.8em; color: #fb923c; margin-top: 15px; margin-bottom: 5px;">Drag the box in 3D to move it.</p>

        <button id="editor-add" style="width:100%; margin-top:10px; background:#3b82f6; color:white; border:none; padding:10px; border-radius:6px; cursor:pointer; font-weight:bold;">+ Add New Room</button>
        <button id="editor-delete" style="width:100%; margin-top:10px; background:#ef4444; color:white; border:none; padding:8px; border-radius:6px; cursor:pointer; font-weight:bold; display:none;">Trash Room</button>
        
        <button id="editor-export" style="width:100%; margin-top:15px; background:#10b981; color:white; border:none; padding:10px; border-radius:6px; cursor:pointer; font-weight:bold;">Print New Code to Console</button>
    </div>
`;
editorUI.style.position = 'absolute';
editorUI.style.bottom = '20px';
editorUI.style.left = '20px';
editorUI.style.zIndex = '9999';
editorUI.style.display = 'none';
document.body.appendChild(editorUI);

const elName = document.getElementById('editor-name');
const elId = document.getElementById('editor-id');
const elW = document.getElementById('editor-w');
const elD = document.getElementById('editor-d');
const btnExport = document.getElementById('editor-export');
const btnAdd = document.getElementById('editor-add');
const btnDelete = document.getElementById('editor-delete');
let customRoomCounter = 1;

// Listeners for UI
elName.addEventListener('input', (e) => {
    if (selectedRoomMesh) {
        selectedRoomMesh.userData.name = e.target.value;
        // Also update base room name in ROOM_DATA
        const rData = ROOM_DATA.find(r => r.id === selectedRoomMesh.userData.id);
        if (rData) rData.name = e.target.value;
    }
});

elW.addEventListener('input', (e) => {
    if (selectedRoomMesh) {
        const newW = parseFloat(e.target.value);
        selectedRoomMesh.scale.x = newW / selectedRoomMesh.geometry.parameters.width;
        selectedRoomMesh.userData.w = newW;
    }
});

elD.addEventListener('input', (e) => {
    if (selectedRoomMesh) {
        const newD = parseFloat(e.target.value);
        selectedRoomMesh.scale.z = newD / selectedRoomMesh.geometry.parameters.depth;
        selectedRoomMesh.userData.d = newD;
    }
});

btnAdd.addEventListener('click', () => {
    // Generate a new room box in the basement
    const blockId = "NEW_ROOM_" + customRoomCounter++;
    const fullId = "B_" + blockId;
    
    const newRoomData = {
        id: fullId,
        name: "New Room",
        type: "Facility",
        floor: 0,
        x: 0, 
        z: 0, 
        w: 20, 
        d: 20
    };
    
    ROOM_DATA.push(newRoomData);
    
    // Create Mesh
    const geo = new THREE.BoxGeometry(20, 6, 20);
    const mat = new THREE.MeshStandardMaterial({ 
        color: 0xfb923c, 
        transparent: true, 
        opacity: 0.6,
        depthWrite: true
    });
    
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, 3, 0); // drop in center of floor
    mesh.userData = { ...newRoomData };
    
    // Find basement floor group
    const basementFloor = scene.getObjectByName('GLBFloor_0');
    if (basementFloor) {
        basementFloor.add(mesh);
    } else {
        scene.add(mesh);
    }
    
    roomMeshes[fullId] = mesh;
    
    // Select it automatically
    if (selectedRoomMesh) selectedRoomMesh.material.color.setHex(0x3b82f6);
    selectedRoomMesh = mesh;
    
    elId.value = fullId;
    elName.value = "New Room";
    elW.value = 20;
    elD.value = 20;
    btnDelete.style.display = 'block';
});

btnDelete.addEventListener('click', () => {
    if (selectedRoomMesh) {
        const fullId = selectedRoomMesh.userData.id;
        
        // Remove from scene
        selectedRoomMesh.parent.remove(selectedRoomMesh);
        
        // Remove from memory
        delete roomMeshes[fullId];
        const idx = ROOM_DATA.findIndex(r => r.id === fullId);
        if (idx !== -1) ROOM_DATA.splice(idx, 1);
        
        selectedRoomMesh = null;
        
        // Reset UI
        elId.value = "";
        elName.value = "";
        btnDelete.style.display = 'none';
    }
});

btnExport.addEventListener('click', () => {
    exportRoomsCode();
});

// Toggle Edit Mode
window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        toggleEditMode();
    }
});

function toggleEditMode() {
    editModeActive = !editModeActive;
    editorUI.style.display = editModeActive ? 'block' : 'none';
    
    // Toggle visibility of all hitboxes
    Object.values(roomMeshes).forEach(mesh => {
        mesh.material.opacity = editModeActive ? 0.6 : 0.0;
        mesh.material.color.setHex(editModeActive ? 0x3b82f6 : 0x475569);
        mesh.material.depthWrite = editModeActive;
    });

    if (!editModeActive && selectedRoomMesh) {
        selectedRoomMesh.material.color.setHex(0x475569);
        selectedRoomMesh = null;
    }
    
    // Disable orbit controls if in edit mode and hovering over something, but generally we handle this in mousedown
}

// Raycasting for Selection and Dragging
window.addEventListener('pointerdown', (e) => {
    if (!editModeActive || e.target.closest('#layout-editor-ui') || e.target.closest('.ui-layer')) return;

    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(Object.values(roomMeshes));

    if (intersects.length > 0) {
        // Deselect old
        if (selectedRoomMesh) selectedRoomMesh.material.color.setHex(0x3b82f6);

        // Select new
        selectedRoomMesh = intersects[0].object;
        selectedRoomMesh.material.color.setHex(0xfb923c); // Highlight Orange

        // Update UI
        elId.value = selectedRoomMesh.userData.id;
        elName.value = selectedRoomMesh.userData.name.split(' (')[0];
        
        const currentW = selectedRoomMesh.geometry.parameters.width * selectedRoomMesh.scale.x;
        const currentD = selectedRoomMesh.geometry.parameters.depth * selectedRoomMesh.scale.z;
        elW.value = currentW;
        elD.value = currentD;

        // Setup dragging
        controls.enabled = false;
        isDragging = true;
        
        // Calculate intersection point on drag plane
        raycaster.ray.intersectPlane(dragPlane, dragOffset);
        // dragOffset is now the point on the ground. We need the offset from mesh center
        // But mesh is in floorGroup local space. We'll just do world space dragging for simplicity
        const worldPos = new THREE.Vector3();
        selectedRoomMesh.getWorldPosition(worldPos);
        dragPlane.constant = -worldPos.y; // Align plane to the mesh's Y level
        
        raycaster.ray.intersectPlane(dragPlane, dragOffset);
        dragOffset.sub(worldPos);
    } else {
        if (selectedRoomMesh) selectedRoomMesh.material.color.setHex(0x3b82f6);
        selectedRoomMesh = null;
    }
});

window.addEventListener('pointermove', (e) => {
    if (!editModeActive || !isDragging || !selectedRoomMesh) return;

    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);

    const point = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(dragPlane, point)) {
        point.sub(dragOffset);
        
        // Convert world point to local point in floorGroup
        const localPos = selectedRoomMesh.parent.worldToLocal(point.clone());
        selectedRoomMesh.position.x = localPos.x;
        selectedRoomMesh.position.z = localPos.z;
        selectedRoomMesh.userData.x = localPos.x;
        selectedRoomMesh.userData.z = localPos.z;
    }
});

window.addEventListener('pointerup', () => {
    isDragging = false;
    controls.enabled = true;
});

// Export Logic
function exportRoomsCode() {
    // Generate the BLOCKS array based on GROUND FLOOR (Basement) meshes only, 
    // since the original code clones these up to other floors.
    
    console.log("================ NEW ROOMS.JS BLOCKS ================");
    console.log("Copy this array and replace the BLOCKS array in rooms.js");
    
    let blocksOutput = "const BLOCKS = [\n";
    
    Object.values(roomMeshes).forEach(mesh => {
        // Only export the basement meshes to build the base BLOCKS list
        if (mesh.userData.floor === 0) {
            // Strip the "B_" prefix
            const blockId = mesh.userData.id.replace("B_", "");
            const name = mesh.userData.name.split(' (')[0];
            const type = mesh.userData.type;
            
            // Re-calculate ox and oz based on fw (120) and fd (100)
            const w = mesh.geometry.parameters.width * mesh.scale.x;
            const d = mesh.geometry.parameters.depth * mesh.scale.z;
            const ox = (mesh.position.x / 120).toFixed(2);
            const oz = (mesh.position.z / 100).toFixed(2);
            
            blocksOutput += `    { id: "${blockId}", name: "${name}", type: "${type}", ox: ${ox}, oz: ${oz}, w: ${Math.round(w)}, d: ${Math.round(d)} },\n`;
        }
    });
    
    blocksOutput += "];";
    console.log(blocksOutput);
    alert("New layout code printed to the Browser Console! Press F12 to open the console and copy it.");
}
