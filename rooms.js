// rooms.js - Configuration for all rooms across floors (Aligned with GLB)

const ROOM_DATA = [];
const NUM_FLOORS = 3;
const FLOOR_NAMES = ["Basement", "1st Floor", "2nd Floor"];

const fw = 120;
const fd = 100;

// Approximate GLB bounding footprint dimensions (scaled to TARGET_SIZE 120)
const BLOCKS = [
    // --- LEFT WING (Approximate placements based on screenshot) ---
    // Bottom Horizontal Corridor
    { id: "L_COR_1", name: "Classroom A", type: "Room", ox: -0.40, oz: 0.25, w: 12, d: 10 },
    { id: "L_COR_2", name: "Classroom B", type: "Room", ox: -0.32, oz: 0.20, w: 12, d: 10 },
    { id: "L_COR_3", name: "Classroom C", type: "Room", ox: -0.24, oz: 0.20, w: 12, d: 10 },
    { id: "L_COR_4", name: "Physics Lab", type: "Room", ox: -0.16, oz: 0.20, w: 12, d: 10 },
    { id: "L_COR_5", name: "Chemistry Lab", type: "Room", ox: -0.08, oz: 0.20, w: 12, d: 10 },
    
    // Left Vertical Section
    { id: "L_VERT_1", name: "HOD Cabin", type: "Room", ox: -0.38, oz: 0.05, w: 12, d: 10 },
    { id: "L_VERT_2", name: "Faculty Room", type: "Room", ox: -0.38, oz: -0.05, w: 12, d: 10 },
    { id: "L_VERT_3", name: "Conference Room", type: "Room", ox: -0.38, oz: -0.15, w: 12, d: 10 },
    { id: "L_VERT_4", name: "Seminar Hall", type: "Room", ox: -0.38, oz: -0.25, w: 12, d: 10 },

    // Middle Vertical Section (Left Block)
    { id: "L_MID_1", name: "Computer Lab 1", type: "Room", ox: -0.25, oz: 0.00, w: 12, d: 10 },
    { id: "L_MID_2", name: "Computer Lab 2", type: "Room", ox: -0.25, oz: -0.10, w: 12, d: 10 },
    
    // Right Section (Left Block)
    { id: "L_RIGHT_1", name: "Library", type: "Room", ox: -0.10, oz: 0.05, w: 15, d: 12 },
    { id: "L_RIGHT_2", name: "Reading Room", type: "Room", ox: -0.10, oz: -0.05, w: 15, d: 12 },


    // --- RIGHT WING (Approximate placements based on screenshot) ---
    // Left Vertical Section (Right Block)
    { id: "R_VERT_1", name: "Accounts Office", type: "Room", ox: 0.15, oz: -0.15, w: 12, d: 10 },
    { id: "R_VERT_2", name: "Admissions Office", type: "Room", ox: 0.15, oz: -0.05, w: 12, d: 10 },
    { id: "R_VERT_3", name: "Placement Cell", type: "Room", ox: 0.15, oz: 0.05, w: 12, d: 10 },

    // Top Right Vertical Section
    { id: "R_TOP_1", name: "Girls Common Room", type: "Room", ox: 0.35, oz: -0.30, w: 12, d: 10 },
    { id: "R_TOP_2", name: "Boys Common Room", type: "Room", ox: 0.35, oz: -0.20, w: 12, d: 10 },
    { id: "R_TOP_3", name: "Washrooms", type: "Room", ox: 0.35, oz: -0.10, w: 12, d: 10 },

    // Center Large Room
    { id: "R_CENTER", name: "Canteen", type: "Facility", ox: 0.25, oz: 0.15, w: 20, d: 20 },

    // Far Left Small Room (Right Block)
    { id: "R_FARLEFT", name: "Stores", type: "Room", ox: 0.08, oz: -0.10, w: 10, d: 10 },

    // Bottom Right Horizontal Section
    { id: "R_BOT_1", name: "Examination Cell", type: "Room", ox: 0.35, oz: 0.25, w: 12, d: 10 },
    { id: "R_BOT_2", name: "Scholarship Office", type: "Room", ox: 0.42, oz: 0.25, w: 12, d: 10 },
    { id: "R_BOT_3", name: "Principal's Office", type: "Room", ox: 0.50, oz: 0.25, w: 12, d: 10 }
];

// Generate rooms for all floors
for (let f = 0; f < NUM_FLOORS; f++) {
    BLOCKS.forEach(block => {
        // Only have Main Entrance on the Ground Floor (Basement)
        if (block.id === "ENTRANCE" && f !== 0) return;

        let floorPrefix = f === 0 ? "B" : (f === 1 ? "F1" : "F2");
        ROOM_DATA.push({
            id: `${floorPrefix}_${block.id}`,
            name: `${block.name} (${FLOOR_NAMES[f]})`,
            type: block.type,
            floor: f,
            x: block.ox * fw,
            z: block.oz * fd,
            w: block.w,
            d: block.d
        });
    });
}

// Levenshtein distance for spelling auto-correct
function levenshtein(a, b) {
    const matrix = [];
    for (let i = 0; i <= b.length; i++) matrix[i] = [i];
    for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
    for (let i = 1; i <= b.length; i++) {
        for (let j = 1; j <= a.length; j++) {
            if (b.charAt(i-1) === a.charAt(j-1)) {
                matrix[i][j] = matrix[i-1][j-1];
            } else {
                matrix[i][j] = Math.min(matrix[i-1][j-1] + 1, Math.min(matrix[i][j-1] + 1, matrix[i-1][j] + 1));
            }
        }
    }
    return matrix[b.length][a.length];
}

function searchRooms(query) {
    if (!query) return [];
    query = query.toLowerCase().trim();
    
    let results = ROOM_DATA.filter(room => 
        room.id.toLowerCase().includes(query) || 
        room.name.toLowerCase().includes(query) ||
        room.type.toLowerCase().includes(query)
    );

    // Auto-correct / fuzzy search fallback
    if (results.length === 0 && query.length >= 3) {
        let bestMatch = null;
        let bestScore = Infinity;
        
        ROOM_DATA.forEach(room => {
            const baseName = room.name.split(' (')[0].toLowerCase();
            const words = baseName.split(' ');
            
            // Check full name distance
            let dist = levenshtein(query, baseName);
            
            // Check individual words distance
            words.forEach(word => {
                if (word.length >= 3) {
                    const wDist = levenshtein(query, word);
                    if (wDist < dist) dist = wDist;
                }
            });
            
            // Allow up to 3 typos
            if (dist <= 3 && dist < bestScore) {
                bestScore = dist;
                bestMatch = baseName;
            }
        });
        
        if (bestMatch) {
            results = ROOM_DATA.filter(room => room.name.toLowerCase().includes(bestMatch));
        }
    }
    
    return results;
}
