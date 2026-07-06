// pathfinding.js - Dijkstra's Shortest Path Navigation Graph

const FLOOR_HEIGHT_PATH = 16; // Must match FLOOR_SEP in app.js
const CORRIDOR_Z = 0;

// Staircase X positions (based on fw=120 from app.js / rooms.js)
const STAIR_A_X = -65;
const STAIR_B_X = 65;

class Graph {
    constructor() {
        this.nodes = new Map();
    }
    
    addNode(id, x, y, z) {
        this.nodes.set(id, { id, x, y, z, edges: [] });
    }
    
    addEdge(id1, id2) {
        const n1 = this.nodes.get(id1);
        const n2 = this.nodes.get(id2);
        if (!n1 || !n2) return;
        
        // Calculate 3D euclidean distance
        const dx = n1.x - n2.x;
        const dy = n1.y - n2.y;
        const dz = n1.z - n2.z;
        const weight = Math.sqrt(dx*dx + dy*dy + dz*dz);
        
        n1.edges.push({ node: id2, weight });
        n2.edges.push({ node: id1, weight });
    }

    // Dijkstra's Algorithm
    shortestPath(startId, endId) {
        const distances = new Map();
        const previous = new Map();
        const unvisited = new Set();
        
        for (let id of this.nodes.keys()) {
            distances.set(id, Infinity);
            unvisited.add(id);
        }
        distances.set(startId, 0);
        
        while (unvisited.size > 0) {
            let current = null;
            let minDistance = Infinity;
            
            for (let id of unvisited) {
                if (distances.get(id) < minDistance) {
                    minDistance = distances.get(id);
                    current = id;
                }
            }
            
            if (current === null || current === endId) break;
            
            unvisited.delete(current);
            const currentNode = this.nodes.get(current);
            
            for (let edge of currentNode.edges) {
                if (!unvisited.has(edge.node)) continue;
                
                const alt = distances.get(current) + edge.weight;
                if (alt < distances.get(edge.node)) {
                    distances.set(edge.node, alt);
                    previous.set(edge.node, current);
                }
            }
        }
        
        const path = [];
        let curr = endId;
        while (curr) {
            path.unshift(this.nodes.get(curr));
            curr = previous.get(curr);
        }
        return path;
    }
}

let navGraph = new Graph();
let graphInitialized = false;

function initNavGraph() {
    navGraph = new Graph();
    
    // Create corridor waypoints and stair nodes for each floor
    const waypointsX = [STAIR_A_X, -30, 0, 30, STAIR_B_X];
    
    for (let f = 0; f < 3; f++) {
        const y = f * FLOOR_HEIGHT_PATH + 2; // +2 to hover slightly over floor
        
        // Add corridor nodes
        for (let i = 0; i < waypointsX.length; i++) {
            let x = waypointsX[i];
            let id = `C_${f}_${x}`;
            navGraph.addNode(id, x, y, CORRIDOR_Z);
            
            // Connect to previous corridor node on same floor
            if (i > 0) {
                navGraph.addEdge(id, `C_${f}_${waypointsX[i-1]}`);
            }
        }
        
        // Add stair connection between floors
        if (f > 0) {
            // Connect Stair A (Floor f to Floor f-1)
            let prevY = (f-1) * FLOOR_HEIGHT_PATH + 2;
            navGraph.addNode(`S_A_${f}_mid`, STAIR_A_X, (y+prevY)/2, -15);
            navGraph.addEdge(`C_${f}_${STAIR_A_X}`, `S_A_${f}_mid`);
            navGraph.addEdge(`S_A_${f}_mid`, `C_${f-1}_${STAIR_A_X}`);
            
            // Connect Stair B (Floor f to Floor f-1)
            navGraph.addNode(`S_B_${f}_mid`, STAIR_B_X, (y+prevY)/2, 15);
            navGraph.addEdge(`C_${f}_${STAIR_B_X}`, `S_B_${f}_mid`);
            navGraph.addEdge(`S_B_${f}_mid`, `C_${f-1}_${STAIR_B_X}`);
        }
    }
    
    // Add Room nodes
    ROOM_DATA.forEach(room => {
        const y = room.floor * FLOOR_HEIGHT_PATH + 2;
        const doorZ = room.z < 0 ? room.z + (room.d / 2) + 1 : room.z - (room.d / 2) - 1;
        
        navGraph.addNode(room.id, room.x, y, doorZ);
        
        // Find nearest corridor waypoint on the same floor
        let nearestC = null;
        let minDx = Infinity;
        for (let x of waypointsX) {
            let dx = Math.abs(room.x - x);
            if (dx < minDx) {
                minDx = dx;
                nearestC = `C_${room.floor}_${x}`;
            }
        }
        
        // Connect room door to nearest corridor waypoint
        navGraph.addNode(`DOOR_${room.id}`, room.x, y, CORRIDOR_Z);
        navGraph.addEdge(room.id, `DOOR_${room.id}`);
        navGraph.addEdge(`DOOR_${room.id}`, nearestC);
    });
    
    graphInitialized = true;
}

function getDoorPoint(room) {
    const doorZ = room.z < 0 ? room.z + (room.d / 2) + 1 : room.z - (room.d / 2) - 1;
    return { x: room.x, y: room.floor * FLOOR_HEIGHT_PATH + 2.0, z: doorZ };
}

function calculatePath(startRoom, endRoom) {
    if (!graphInitialized) initNavGraph();
    
    const pathNodes = navGraph.shortestPath(startRoom.id, endRoom.id);
    
    const points = [];
    pathNodes.forEach(n => {
        points.push(new THREE.Vector3(n.x, n.y, n.z));
    });
    
    return points;
}

function createPathMesh(points) {
    const group = new THREE.Group();
    group.name = 'pathGroup';

    // Total distance
    let dist = 0;
    for(let i=0; i<points.length-1; i++) dist += points[i].distanceTo(points[i+1]);
    
    const segments = Math.max(64, Math.floor(dist * 2));
    
    // CatmullRomCurve3 with chordal type makes nice architectural straight-ish paths
    const curve = new THREE.CatmullRomCurve3(points, false, 'chordal', 0.2);
    // Thicker tube for visibility
    const geometry = new THREE.TubeGeometry(curve, segments, 0.6, 8, false);
    
    const material = new THREE.MeshStandardMaterial({ 
        color: 0x00ffff, 
        emissive: 0x00ffff,
        emissiveIntensity: 1.5,
        transparent: true,
        opacity: 0.9,
        roughness: 0.2,
        metalness: 0.8
    });
    
    const tubeMesh = new THREE.Mesh(geometry, material);
    tubeMesh.castShadow = true;
    tubeMesh.receiveShadow = true;
    group.add(tubeMesh);

    // ── Direction arrows along the path ──────────────────────────────────────
    const arrowMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 1.0,
        transparent: true,
        opacity: 0.9,
        roughness: 0.1,
        metalness: 0.5,
    });

    // Place an arrow every ~8 world units along the path
    const arrowSpacing = 8;
    const numArrows = Math.max(1, Math.floor(dist / arrowSpacing));

    for (let i = 1; i <= numArrows; i++) {
        const t = i / (numArrows + 1);  // evenly spaced parameter (0..1)

        const pos = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t).normalize();

        // Cone arrow: height 2, radius 0.7
        const arrowGeo = new THREE.ConeGeometry(0.7, 2, 8);
        const arrow = new THREE.Mesh(arrowGeo, arrowMat);

        arrow.position.copy(pos);
        arrow.position.y += 0.5; // lift slightly above the tube

        // Point the cone along the tangent direction
        const up = new THREE.Vector3(0, 1, 0);
        const quat = new THREE.Quaternion();
        quat.setFromUnitVectors(up, tangent);
        arrow.quaternion.copy(quat);

        arrow.userData.isArrow = true;
        group.add(arrow);
    }

    group.userData.curve = curve;
    group.userData.tubeMesh = tubeMesh;
    return group;
}
