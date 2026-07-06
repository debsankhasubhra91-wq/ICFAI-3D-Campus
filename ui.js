// ui.js - Handles DOM interactions, search, and UI panels

let startRoom = null;
let endRoom = null;
let activeInput = null;

document.addEventListener("DOMContentLoaded", () => {
    const inputFrom = document.getElementById("route-from");
    const inputTo = document.getElementById("route-to");
    const swapBtn = document.getElementById("swap-route-btn");
    const clearBtn = document.getElementById("clear-search-btn");
    const searchBtn = document.getElementById("search-route-btn");
    const suggestionsBox = document.getElementById("search-suggestions");
    
    const navPanel = document.getElementById("nav-panel");
    const closeNavBtn = document.getElementById("close-nav");
    const resetCamBtn = document.getElementById("reset-cam-btn");
    const startNavBtn = document.getElementById("start-nav-btn");
    const floorBtns = document.querySelectorAll(".floor-btn");
    
    // UI Elements for routing
    const destRoomName = document.getElementById("dest-room-name");
    const destFloor = document.getElementById("dest-floor");
    const destDistance = document.getElementById("dest-distance");

    // Search Input Logic (Generic for both From and To)
    function handleInput(e) {
        activeInput = e.target;
        const query = e.target.value.trim();
        suggestionsBox.innerHTML = '';
        
        if (query.length > 0) {
            let results = searchRooms(query);
            // Also allow "Campus Entrance" / "Main Entrance" as a valid start
            if ("campus entrance".includes(query.toLowerCase()) || "main entrance".includes(query.toLowerCase())) {
                // Avoid duplicates: only add if not already in results
                if (!results.find(r => r.id === "B_ENTRANCE")) {
                    results.unshift(ROOM_DATA.find(r => r.id === "B_ENTRANCE") || { id: "B_ENTRANCE", name: "Main Entrance (Basement)", type: "Facility", floor: 0, x: -36, z: 38, w: 20, d: 20 });
                }
            }
            
            // Sort: current floor first, then ascending floor order
            const cf = typeof currentFloor !== 'undefined' ? currentFloor : 0;
            results.sort((a, b) => {
                if (a.floor === cf && b.floor !== cf) return -1;
                if (b.floor === cf && a.floor !== cf) return 1;
                return a.floor - b.floor;
            });

            if (results.length > 0) {
                suggestionsBox.classList.remove("hidden");
                
                // Position dropdown under active input
                suggestionsBox.style.top = activeInput === inputFrom ? "45px" : "85px";

                const floorLabels = ["GF", "F1", "F2"];
                const floorColors = ["#38bdf8", "#a78bfa", "#fb923c"]; // blue, purple, orange

                results.forEach(room => {
                    const li = document.createElement("li");
                    const roomName = room.name.split(' (')[0]; // clean name without floor
                    const floorBadge = floorLabels[room.floor] || "GF";
                    const badgeColor = floorColors[room.floor] || "#38bdf8";
                    
                    li.innerHTML = `
                        <span class="suggestion-name">${roomName}</span>
                        <span class="suggestion-meta">
                            <span class="floor-badge" style="background:${badgeColor}">${floorBadge}</span>
                            <span class="room-type">${room.type}</span>
                        </span>`;
                    
                    li.addEventListener("click", () => {
                        if (activeInput === inputFrom) {
                            startRoom = room;
                            inputFrom.value = roomName;
                        } else {
                            endRoom = room;
                            inputTo.value = roomName;
                        }
                        suggestionsBox.classList.add("hidden");
                    });
                    
                    suggestionsBox.appendChild(li);
                });
            } else {
                suggestionsBox.classList.add("hidden");
            }
        } else {
            suggestionsBox.classList.add("hidden");
        }
    }

    inputFrom.addEventListener("input", handleInput);
    inputTo.addEventListener("input", handleInput);

    // Swap button
    swapBtn.addEventListener("click", () => {
        let tempRoom = startRoom;
        startRoom = endRoom;
        endRoom = tempRoom;
        
        let tempVal = inputFrom.value;
        inputFrom.value = inputTo.value;
        inputTo.value = tempVal;
    });

    // Search/Route trigger
    searchBtn.addEventListener("click", () => {
        const fromText = inputFrom.value.trim();
        const toText = inputTo.value.trim();

        // If they typed something but didn't explicitly click a dropdown suggestion, try to auto-select the best match
        if (!startRoom && fromText) {
            const matches = searchRooms(fromText);
            if (matches.length > 0) startRoom = matches[0];
        }
        if (!endRoom && toText) {
            const matches = searchRooms(toText);
            if (matches.length > 0) endRoom = matches[0];
        }

        // Validation: If no valid room found for either input
        if ((fromText && !startRoom) || (toText && !endRoom) || !toText) {
            showPopup("Search not found. Please enter a valid location.");
            return;
        }

        if (!startRoom) {
            // Default to entrance if empty
            startRoom = ROOM_DATA.find(r => r.id === "B_ENTRANCE") || { id: "B_ENTRANCE", name: "Main Entrance (Basement)", type: "Facility", floor: 0, x: -36, z: 38, w: 20, d: 20 };
            inputFrom.value = startRoom.name;
        }
        if (endRoom) {
            selectRoute(startRoom, endRoom);
            clearBtn.classList.remove("hidden"); // Show X button
        }
    });

    // Clear Search button logic
    clearBtn.addEventListener("click", () => {
        // Reset variables
        startRoom = null;
        endRoom = null;
        inputFrom.value = "";
        inputTo.value = "";
        
        // Hide UI elements
        clearBtn.classList.add("hidden");
        navPanel.classList.add("hidden");
        suggestionsBox.classList.add("hidden");
        
        // Call global reset function from app.js to clear 3D route/markers and restore labels
        if (typeof resetCamera === "function") {
            resetCamera();
        }
    });

    // Custom Glassmorphic Popup for Validation
    function showPopup(message) {
        let popup = document.getElementById('search-error-popup');
        if (!popup) {
            popup = document.createElement('div');
            popup.id = 'search-error-popup';
            popup.style.position = 'fixed';
            popup.style.top = '80px'; // Below the header
            popup.style.left = '50%';
            popup.style.transform = 'translateX(-50%) translateY(-20px)';
            popup.style.background = 'rgba(220, 38, 38, 0.9)'; // Crimson red glass
            popup.style.backdropFilter = 'blur(15px)';
            popup.style.color = '#fff';
            popup.style.padding = '14px 28px';
            popup.style.borderRadius = '12px';
            popup.style.fontWeight = '600';
            popup.style.fontSize = '0.95rem';
            popup.style.boxShadow = '0 10px 30px rgba(220,38,38,0.4)';
            popup.style.zIndex = '9999';
            popup.style.opacity = '0';
            popup.style.transition = 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
            popup.style.pointerEvents = 'none';
            popup.style.textAlign = 'center';
            popup.style.width = 'max-content';
            popup.style.maxWidth = '90vw';
            document.body.appendChild(popup);
        }
        
        popup.textContent = message;
        
        // Show animation
        requestAnimationFrame(() => {
            popup.style.opacity = '1';
            popup.style.transform = 'translateX(-50%) translateY(0)';
        });
        
        // Hide after 3 seconds
        setTimeout(() => {
            if (popup) {
                popup.style.opacity = '0';
                popup.style.transform = 'translateX(-50%) translateY(-20px)';
            }
        }, 3000);
    }

    // Hide suggestions on outside click
    document.addEventListener("click", (e) => {
        if (!e.target.closest(".search-container")) {
            suggestionsBox.classList.add("hidden");
        }
    });

    // Floor Switching Logic
    floorBtns.forEach(btn => {
        btn.addEventListener("click", (e) => {
            const floorIndex = parseInt(e.target.dataset.floor);
            if(typeof setFloor === "function") {
                setFloor(floorIndex);
            }
            floorBtns.forEach(b => b.classList.remove("active"));
            e.target.classList.add("active");
        });
    });

    function selectRoute(startR, endR) {
        navPanel.classList.remove("hidden");
        
        destRoomName.textContent = `${endR.name} (${endR.id})`;
        const floorNames = ["Ground Floor", "First Floor", "Second Floor"];
        destFloor.textContent = floorNames[endR.floor];
        
        // Rough Manhattan distance
        const dist = Math.abs(startR.x - endR.x) + Math.abs(startR.z - endR.z) + Math.abs((startR.floor - endR.floor) * 10);
        destDistance.textContent = `~${Math.floor(dist)}m`;

        if(typeof highlightRoomAndDrawPath === "function") {
            highlightRoomAndDrawPath(startR, endR);
        }
    }

    closeNavBtn.addEventListener("click", () => {
        navPanel.classList.add("hidden");
    });

    resetCamBtn.addEventListener("click", () => {
        navPanel.classList.add("hidden");
        if(typeof resetCamera === "function") {
            resetCamera();
        }
    });
    
    startNavBtn.addEventListener("click", () => {
        // Future: trigger camera walking animation
        if(typeof animateCameraAlongPath === "function") {
            animateCameraAlongPath();
        }
    });

    // ── Mobile UI Logic ─────────────────────────────────────────
    const toggleSearchBtn = document.getElementById("toggle-search-btn");
    const topHeader = document.querySelector(".top-header");
    
    if (toggleSearchBtn) {
        toggleSearchBtn.addEventListener("click", () => {
            topHeader.classList.toggle("collapsed");
        });
    }

    // Swipe logic for Navigation Drawer
    let startY = 0;
    let currentY = 0;
    
    navPanel.addEventListener("touchstart", (e) => {
        startY = e.touches[0].clientY;
    });
    
    navPanel.addEventListener("touchmove", (e) => {
        currentY = e.touches[0].clientY;
        const deltaY = currentY - startY;
        
        // Prevent default scrolling if we are swiping the panel itself (except if scrolling internal content)
        if (navPanel.classList.contains("peek") || deltaY > 0) {
            // Optional: visual drag logic could go here
        }
    });
    
    navPanel.addEventListener("touchend", (e) => {
        const deltaY = currentY - startY;
        
        if (deltaY < -50) {
            // Swiped up -> Expand fully
            navPanel.classList.remove("peek");
            navPanel.classList.remove("hidden");
            topHeader.classList.add("collapsed"); // Auto-collapse search when expanding nav
        } else if (deltaY > 50) {
            // Swiped down -> Collapse to peek or hide
            if (!navPanel.classList.contains("peek")) {
                navPanel.classList.add("peek");
            } else {
                navPanel.classList.add("hidden");
                navPanel.classList.remove("peek");
            }
        }
    });
    
    // Auto-peek when selecting route on mobile
    const originalSelectRoute = selectRoute;
    selectRoute = function(startR, endR) {
        originalSelectRoute(startR, endR);
        if (window.innerWidth <= 768) {
            navPanel.classList.add("peek");
            navPanel.classList.remove("hidden");
            topHeader.classList.add("collapsed");
        }
    };

});
