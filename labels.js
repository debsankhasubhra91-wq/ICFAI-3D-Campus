// labels.js — Manages all floating room-name labels on the 3D campus model.
// ─────────────────────────────────────────────────────────────────────────────
// Provides three public functions used by app.js:
//   addLabelsToFloor(floorGroup, floorIndex, floorThickness)
//   hideLabelsExcept(startRoomId, endRoomId)
//   restoreAllLabels()
// ─────────────────────────────────────────────────────────────────────────────

// Registry of every label sprite created, keyed by room id.
const _labelRegistry = {};

// ── LABEL SPRITE FACTORY ─────────────────────────────────────────────────────
function _createLabel(text) {
    const canvas = document.createElement('canvas');
    canvas.width  = 512;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    // Background pill
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.roundRect(0, 0, canvas.width, canvas.height, 12);
    ctx.fill();

    // Border glow
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth   = 1.8;
    ctx.roundRect(1, 1, canvas.width - 2, canvas.height - 2, 12);
    ctx.stroke();

    // Text
    ctx.font         = 'bold 22px Verdana, Arial, sans-serif';
    ctx.fillStyle    = '#ffffff';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);

    const texture  = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        opacity: 1.0,
    });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(18, 3.5, 1);
    return sprite;
}

// ── PUBLIC: Add labels for one floor ─────────────────────────────────────────
// Called once per floor from buildOneFloor() in app.js.
function addLabelsToFloor(floorGroup, floorIndex, floorThickness) {
    ROOM_DATA
        .filter(room => room.floor === floorIndex)
        .forEach(room => {
            const displayName = room.name; // full name matches search dropdown
            const sprite = _createLabel(displayName);
            sprite.position.set(room.x, floorThickness + 2.8, room.z);

            // Tag so we can find it later
            sprite.userData = {
                isRoomLabel:   true,
                roomId:        room.id,
                originalScale: sprite.scale.clone(),
            };

            floorGroup.add(sprite);
            _labelRegistry[room.id] = sprite;
        });
}

// ── PUBLIC: Post-search — hide every label except start & end ────────────────
// Called IMMEDIATELY when "Find" is tapped. No fade animation — instant hide.
function hideLabelsExcept(startRoomId, endRoomId) {
    Object.keys(_labelRegistry).forEach(roomId => {
        const sprite = _labelRegistry[roomId];
        if (!sprite) return;

        if (roomId === startRoomId || roomId === endRoomId) {
            // Keep visible and enlarge to draw attention
            sprite.visible = true;
            sprite.material.opacity = 1.0;
            sprite.scale.set(
                sprite.userData.originalScale.x * 1.5,
                sprite.userData.originalScale.y * 1.5,
                sprite.userData.originalScale.z * 1.5
            );
        } else {
            // Immediately and procedurally remove from view
            sprite.visible = false;
            sprite.material.opacity = 0;
            sprite.scale.set(0, 0, 0);
        }
    });
}

// ── PUBLIC: Reset — restore every label to its default state ─────────────────
// Called when the user taps "Reset View".
function restoreAllLabels() {
    Object.keys(_labelRegistry).forEach(roomId => {
        const sprite = _labelRegistry[roomId];
        if (!sprite) return;

        sprite.visible = true;
        sprite.material.opacity = 1.0;
        sprite.scale.set(
            sprite.userData.originalScale.x,
            sprite.userData.originalScale.y,
            sprite.userData.originalScale.z
        );
    });
}
