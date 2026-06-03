/* ═══════════════════════════════════════
   GLOBAL STATE
   ═══════════════════════════════════════ */
var G = null;
var ridersData = [];
var startN = null;
var endN = null;
var speed = 300;
var INF = 999999999;

// NEW: Floyd-Warshall visualization state
var floydWarshallMatrix = null;      // Current matrix state
var floydWarshallVertexMap = null;   // Vertex ID to matrix index mapping

// Playback state
var vizSteps = [];           // Array of visualization steps
var currentStepIndex = -1;   // Current step pointer (-1 = before any step)
var isPlaying = false;       // Auto-play mode
var playTimer = null;        // Timer for auto-play
var currentAlgorithm = null; // 'findRiders', 'shortestPath', 'bfs', 'dfs'
var algorithmData = null;    // Stored algorithm response data
var animationDone = false;   // Whether animation has finished

// Persistent highlights
var foundRiderLocs = [];

// Heap visualization state
var heapHistory = [];        // Array of heap states for each step
var processedNodes = [];     // Nodes that have been extracted/finalized
var vizPanelActive = false;  // Whether visualization panel is focused

// NEW: Algorithm selection
var selectedAlgorithm = 'dijkstra';  // Current selected algorithm

// NEW: Bellman-Ford visualization state
var bellmanFordIterations = [];      // Track iterations for Bellman-Ford

// NEW: Floyd-Warshall visualization state
var floydWarshallMatrix = null;      // Current matrix state
var floydWarshallVertexMap = null;   // Vertex ID to matrix index mapping

/* ═══════════════════════════════════════
   INITIALIZATION
   ═══════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', function () {
    loadGraph();
    loadRiders();
    loadHash();
    document.getElementById('spd').addEventListener('input', function (e) {
        speed = parseInt(e.target.value);
        document.getElementById('spdV').textContent = speed + 'ms';
    });
});

async function loadGraph() {
    try {
        var r = await fetch('/api/graph');
        G = await r.json();
        drawMap();
    } catch (e) {
        console.error('Failed to load graph:', e);
    }
}

async function loadRiders() {
    try {
        var r = await fetch('/api/rides');
        ridersData = await r.json();
        drawMap();
    } catch (e) {
        console.error('Failed to load riders:', e);
        ridersData = [];
    }
}

async function loadHash() {
    try {
        var r = await fetch('/api/hash_table');
        renderHash(await r.json());
    } catch (e) {
        console.error('Failed to load hash table:', e);
    }
}

/* ═══════════════════════════════════════
   ALGORITHM SELECTION
   ═══════════════════════════════════════ */

function onAlgorithmChange() {
    var selector = document.getElementById('algoSelect');
    selectedAlgorithm = selector.value;

    // Update HUD display
    var algoNames = {
        'dijkstra': 'Dijkstra',
        'bellman_ford': 'Bellman-Ford',
        'floyd_warshall': 'Floyd-Warshall',
        'astar': 'A* (A-Star)'
    };
    document.getElementById('hudAlgoVal').textContent = algoNames[selectedAlgorithm] || 'Dijkstra';

    // Clear any running visualization
    if (vizSteps.length > 0 || isPlaying) {
        clearVisualizationState();
    }

    console.log('Algorithm changed to:', selectedAlgorithm);
}

/* ═══════════════════════════════════════
   UI HELPERS
   ═══════════════════════════════════════ */
function openTab(n) {
    document.querySelectorAll('.tab').forEach(function (t) { t.classList.remove('active'); });
    document.querySelectorAll('.tpanel').forEach(function (p) { p.classList.remove('active'); });
    var t = document.querySelector('.tab[data-t="' + n + '"]');
    if (t) t.classList.add('active');
    var p = document.getElementById('tp-' + n);
    if (p) p.classList.add('active');
}

function toggleVisualization() {
    var btn = document.getElementById('btnViz');
    vizPanelActive = !vizPanelActive;

    if (vizPanelActive) {
        btn.classList.add('active');
        openTab('heap');
    } else {
        btn.classList.remove('active');
        openTab('log');
    }
}

function clearLog() {
    document.getElementById('logBox').innerHTML = '';
}

/* Add a header log line (not tied to a step) */
function logHeader(t, c) {
    var d = document.getElementById('logBox');
    var e = document.createElement('div');
    e.className = 'stp ' + (c || '');
    e.setAttribute('data-step', '-1');
    e.innerHTML = t;
    d.appendChild(e);
    d.scrollTop = d.scrollHeight;
}

/* Pre-create all step log entries, initially hidden via the 'future' class */
function preCreateLogEntries() {
    var d = document.getElementById('logBox');
    for (var i = 0; i < vizSteps.length; i++) {
        var e = document.createElement('div');
        // Start with 'future' class so it's invisible
        e.className = 'stp future ' + (vizSteps[i].logType || '');
        e.setAttribute('data-step', i);
        e.innerHTML = vizSteps[i].logMsg;
        d.appendChild(e);
    }
}

/* Reveal log entries up to stepIdx; hide those after; highlight current */
function syncLogToStep(stepIdx) {
    var entries = document.querySelectorAll('#logBox .stp[data-step]');
    entries.forEach(function (el) {
        var s = parseInt(el.getAttribute('data-step'));
        if (s < 0) return; // header entries always visible

        if (s <= stepIdx) {
            el.classList.remove('future');
            if (s === stepIdx) {
                el.classList.add('current');
            } else {
                el.classList.remove('current');
            }
        } else {
            // Re-hide entries beyond the current step (needed for prevStep)
            el.classList.add('future');
            el.classList.remove('current');
        }
    });

    // Scroll the current step into view
    var cur = document.querySelector('#logBox .stp.current');
    if (cur) {
        cur.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
}

function updateBtns() {
    var hasStart = startN !== null;
    var hasEnd = endN !== null;
    var idle = !isPlaying;
    var canRun = animationDone || vizSteps.length === 0;

    document.getElementById('btnFindRiders').disabled = !(hasStart && idle && canRun);
    document.getElementById('btnShortest').disabled = !(hasStart && hasEnd && idle && canRun);
    document.getElementById('btnBFS').disabled = !(hasStart && idle && canRun);
    document.getElementById('btnDFS').disabled = !(hasStart && idle && canRun);
}

function updatePlaybackBtns() {
    var hasSteps = vizSteps.length > 0;
    var atStart = currentStepIndex <= -1;
    var atEnd = currentStepIndex >= vizSteps.length - 1;

    document.getElementById('btnPrev').disabled = !hasSteps || atStart || isPlaying;
    document.getElementById('btnPlay').disabled = !hasSteps || atEnd || isPlaying;
    document.getElementById('btnPause').disabled = !isPlaying;
    document.getElementById('btnNext').disabled = !hasSteps || atEnd || isPlaying;

    document.getElementById('stepCurrent').textContent = Math.max(0, currentStepIndex + 1);
    document.getElementById('stepTotal').textContent = vizSteps.length;
}

function disableAlgoBtns(disabled) {
    document.getElementById('btnFindRiders').disabled = disabled;
    document.getElementById('btnShortest').disabled = disabled;
    document.getElementById('btnBFS').disabled = disabled;
    document.getElementById('btnDFS').disabled = disabled;
}

/* Clear visualization state but keep node selections */
function clearVisualizationState() {
    stopPlayback();
    foundRiderLocs = [];
    vizSteps = [];
    currentStepIndex = -1;
    algorithmData = null;
    currentAlgorithm = null;
    animationDone = false;
    heapHistory = [];
    processedNodes = [];


    // NEW: Clear algorithm-specific states
    bellmanFordIterations = [];
    floydWarshallMatrix = null;
    floydWarshallVertexMap = null;

    finalFloydWarshallMatrix = null;      // ✅ ADD THIS
    finalFloydWarshallVertexMap = null;   // ✅ ADD THIS

    // Clear displays but keep node selections
    document.getElementById('hudRiders').style.display = 'none';
    document.getElementById('hudDist').style.display = 'none';
    clearLog();
    document.getElementById('ridesBox').innerHTML = '';
    document.getElementById('distBox').innerHTML = '';
    clearHeapDisplay();

    // Redraw map with current node selections highlighted
    drawMap();
    updatePlaybackBtns();
}

/* ═══════════════════════════════════════
   COORDINATE SYSTEM
   ═══════════════════════════════════════ */
function getScale(W, H) {
    var mnx = 9999, mxx = -9999, mny = 9999, mxy = -9999;
    for (var i = 0; i < G.nodes.length; i++) {
        var n = G.nodes[i];
        if (n.x < mnx) mnx = n.x;
        if (n.x > mxx) mxx = n.x;
        if (n.y < mny) mny = n.y;
        if (n.y > mxy) mxy = n.y;
    }
    var gw = (mxx - mnx) || 1, gh = (mxy - mny) || 1;
    var s = Math.min((W - 140) / gw, (H - 140) / gh);
    return { s: s, ox: (W - gw * s) / 2 - mnx * s, oy: (H - gh * s) / 2 - mny * s };
}

function findClosest(mx, my) {
    if (!G) return null;
    var svg = document.getElementById('mapSvg');
    var rect = svg.getBoundingClientRect();
    var sc = getScale(rect.width, rect.height);
    var best = null, bd = 9999;
    for (var i = 0; i < G.nodes.length; i++) {
        var n = G.nodes[i];
        var nx = n.x * sc.s + sc.ox, ny = n.y * sc.s + sc.oy;
        var d = Math.sqrt((mx - nx) * (mx - nx) + (my - ny) * (my - ny));
        if (d < bd && d < 40) { bd = d; best = n.id; }
    }
    return best;
}

document.getElementById('mapSvg').addEventListener('click', function (e) {
    if (isPlaying || vizSteps.length > 0) return;
    var rect = this.getBoundingClientRect();
    var nid = findClosest(e.clientX - rect.left, e.clientY - rect.top);
    if (nid === null) return;
    if (startN === null) {
        startN = nid;
        var nd = G.nodes.find(function (x) { return x.id === nid; });
        document.getElementById('hudStart').textContent = nid + ': ' + (nd ? nd.label : '');
    } else if (endN === null && nid !== startN) {
        endN = nid;
        var nd = G.nodes.find(function (x) { return x.id === nid; });
        document.getElementById('hudEnd').textContent = nid + ': ' + (nd ? nd.label : '');
    }
    drawMap();
    updateBtns();
});

/* ═══════════════════════════════════════
   DRAW MAP
   ═══════════════════════════════════════ */
function drawMap(hl) {
    if (!G) return;
    if (!hl) hl = {};
    var svg = document.getElementById('mapSvg');
    var rect = svg.getBoundingClientRect();
    var W = rect.width || 800, H = rect.height || 600;
    var sc = getScale(W, H);

    function sx(x) { return x * sc.s + sc.ox; }
    function sy(y) { return y * sc.s + sc.oy; }
    function findN(id) { for (var i = 0; i < G.nodes.length; i++) if (G.nodes[i].id === id) return G.nodes[i]; return null; }
    function inA(arr, a, b) { if (!arr) return false; for (var i = 0; i < arr.length; i++) if (arr[i] === a + '-' + b || arr[i] === b + '-' + a) return true; return false; }
    function idIn(arr, id) { if (!arr) return false; for (var i = 0; i < arr.length; i++) if (arr[i] === id) return true; return false; }

    var h = '';

    h += '<defs>';
    h += '<filter id="pathGlowFilter" x="-50%" y="-50%" width="200%" height="200%">';
    h += '<feGaussianBlur in="SourceGraphic" stdDeviation="1.2" result="blur"/>';
    h += '<feMerge>';
    h += '<feMergeNode in="blur"/>';
    h += '<feMergeNode in="SourceGraphic"/>';
    h += '</feMerge>';
    h += '</filter>';
    h += '</defs>';

    // Base edges
    h += '<g id="layer-base-edges">';
    for (var i = 0; i < G.edges.length; i++) {
        var e = G.edges[i];
        var sn = findN(e.source), dn = findN(e.destination);
        if (!sn || !dn) continue;
        var x1 = sx(sn.x), y1 = sy(sn.y), x2 = sx(dn.x), y2 = sy(dn.y);
        h += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#bdc3c7" stroke-width="5" stroke-linecap="round"/>';
        h += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#95a5a6" stroke-width="2.5" stroke-linecap="round"/>';
    }
    h += '</g>';

    // Animation edges
    h += '<g id="layer-anim-edges">';
    for (var i = 0; i < G.edges.length; i++) {
        var e = G.edges[i];
        var sn = findN(e.source), dn = findN(e.destination);
        if (!sn || !dn) continue;
        var x1 = sx(sn.x), y1 = sy(sn.y), x2 = sx(dn.x), y2 = sy(dn.y);

        if (inA(hl.waveEdges, e.source, e.destination)) {
            h += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#3498db" stroke-width="4" stroke-linecap="round" opacity="0.6"/>';
            h += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#5dade2" stroke-width="2.5" stroke-linecap="round"/>';
        }

        if (inA(hl.rideEdges, e.source, e.destination)) {
            h += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#4caf50" stroke-width="4" stroke-linecap="round" opacity="0.6"/>';
            h += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#81c784" stroke-width="2.5" stroke-linecap="round"/>';
        }

        if (inA(hl.pathEdges, e.source, e.destination)) {
            h += '<line'
                + ' x1="' + x1 + '" y1="' + y1 + '"'
                + ' x2="' + x2 + '" y2="' + y2 + '"'
                + ' class="path-glow-layer"'
                + ' stroke-width="7"'
                + ' filter="url(#pathGlowFilter)"'
                + '/>';

            h += '<line'
                + ' x1="' + x1 + '" y1="' + y1 + '"'
                + ' x2="' + x2 + '" y2="' + y2 + '"'
                + ' class="path-core-layer"'
                + ' stroke-width="3.2"'
                + '/>';
        }

        // Weight labels
        var mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        h += '<rect x="' + (mx - 8) + '" y="' + (my - 8) + '" width="16" height="14" rx="3" fill="#ffffff" stroke="#dcdde1" stroke-width="1"/>';
        h += '<text x="' + mx + '" y="' + (my + 3) + '" text-anchor="middle" fill="#555" font-size="9" font-weight="700">' + e.weight + '</text>';
    }
    h += '</g>';

    // Nodes
    h += '<g id="layer-nodes">';
    for (var i = 0; i < G.nodes.length; i++) {
        var nd = G.nodes[i];
        var cx = sx(nd.x), cy = sy(nd.y);
        var fill = '#ffffff', stroke = '#95a5a6', r = 14, tc = '#555', sw = 2.5;
        var glow = false;

        if (nd.id === startN) {
            fill = '#e8f4fc'; stroke = '#3498db'; r = 17; tc = '#2980b9'; sw = 3; glow = true;
        } else if (nd.id === endN) {
            fill = '#fdf2f2'; stroke = '#e74c3c'; r = 17; tc = '#c0392b'; sw = 3; glow = true;
        } else if (nd.id === hl.current) {
            fill = '#fff3e0'; stroke = '#ff9800'; r = 17; tc = '#e65100'; sw = 3; glow = true;
        } else if (idIn(hl.pathNodes, nd.id)) {
            fill = '#2c3e50'; stroke = '#2c3e50'; r = 16; tc = '#ffffff'; sw = 3; glow = true;
        } else if (idIn(hl.ridePathNodes, nd.id)) {
            fill = '#e8f8e8'; stroke = '#4caf50'; r = 16; tc = '#2e7d32'; sw = 2.5; glow = true;
        } else if (idIn(hl.waveNodes, nd.id)) {
            fill = '#e8f4fc'; stroke = '#3498db'; r = 15; tc = '#2980b9'; sw = 2.5;
        }

        if (idIn(foundRiderLocs, nd.id) && !idIn(hl.pathNodes, nd.id) && nd.id !== startN && nd.id !== endN && nd.id !== hl.current) {
            fill = '#e8f8e8'; stroke = '#4caf50'; r = 16; tc = '#2e7d32'; sw = 2.5; glow = true;
        }

        if (glow) {
            var isPathNode = idIn(hl.pathNodes, nd.id);
            var isRiderNode = idIn(foundRiderLocs, nd.id)
                              && !isPathNode
                              && nd.id !== startN
                              && nd.id !== endN;

            if (isPathNode) {
                // tight red glow hugging the node — on/off blink
                h += '<circle'
                    + ' cx="' + cx + '" cy="' + cy + '"'
                    + ' r="' + (r + 4) + '"'
                    + ' fill="none"'
                    + ' stroke="#ff3b3b"'
                    + ' stroke-width="4"'
                    + ' class="path-node-glow"'
                    + ' filter="url(#pathGlowFilter)"'
                    + '/>';
            } 
            else if (isRiderNode) {
                h += '<circle'
                   + ' cx="' + cx + '" cy="' + cy + '"'
                   + ' r="' + (r + 8) + '"'
                   + ' fill="none"'
                   + ' stroke="#27ae60"'
                   + ' stroke-width="2.5"'
                   + ' class="rider-glow-ring"'
                   + '/>';
                h += '<circle'
                   + ' cx="' + cx + '" cy="' + cy + '"'
                   + ' r="' + (r + 4) + '"'
                   + ' fill="none"'
                   + ' stroke="#2ecc71"'
                   + ' stroke-width="2"'
                   + ' class="rider-glow-ring"'
                   + '/>';
            }
            else {
                h += '<circle'
                    + ' cx="' + cx + '" cy="' + cy + '"'
                    + ' r="' + (r + 6) + '"'
                    + ' fill="' + stroke + '"'
                    + ' opacity="0.15"'
                    + '/>';
            }
        }

        h += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '" style="cursor:pointer;"/>';
        h += '<text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" fill="' + tc + '" font-size="10" font-weight="700" style="pointer-events:none;">' + nd.id + '</text>';
        h += '<text x="' + cx + '" y="' + (cy + r + 12) + '" text-anchor="middle" fill="#7f8c8d" font-size="8" font-weight="500" style="pointer-events:none;">' + nd.label + '</text>';
    }
    h += '</g>';

    // Rider icons
    h += '<g id="layer-riders">';
    if (ridersData && ridersData.length > 0) {
        for (var i = 0; i < ridersData.length; i++) {
            var rd = ridersData[i];
            var rn = findN(rd.loc);
            if (!rn) continue;
            var rx = sx(rn.x) + 16, ry = sy(rn.y) - 16;
            var rfill = '#4caf50';
            var rbg = '#ffffff';
            if (idIn(foundRiderLocs, rd.loc)) { rfill = '#2e7d32'; }
            h += '<circle cx="' + rx + '" cy="' + ry + '" r="11" fill="' + rbg + '" stroke="' + rfill + '" stroke-width="2"/>';
            h += '<text x="' + rx + '" y="' + (ry + 4) + '" text-anchor="middle" fill="' + rfill + '" font-size="11" style="pointer-events:none;">🚗</text>';
        }
    }
    h += '</g>';

    svg.innerHTML = h;
}

/* ═══════════════════════════════════════
   HEAP VISUALIZATION
   ═══════════════════════════════════════ */

function clearHeapDisplay() {
    document.getElementById('heapBox').innerHTML = '<div class="heap-empty"><p>🗂️ Heap visualization will appear here during Dijkstra execution</p></div>';
}

function getNodeLabel(nodeId) {
    if (!G) return String(nodeId);
    var node = G.nodes.find(function (n) { return n.id === nodeId; });
    return node ? node.label : String(nodeId);
}

function renderHeapAtStep(stepIdx) {
    if (stepIdx < 0 || stepIdx >= vizSteps.length) {
        clearHeapDisplay();
        return;
    }

    var step = vizSteps[stepIdx];
    var heapState = step.heapState || [];
    var heapAction = step.heapAction || 'none';
    var heapNode = step.heapNode || null;

    var isAstar = (algorithmData && algorithmData.algorithm === 'astar');

    /* ── processed nodes list (extract steps up to now) ── */
    var processed = [];
    for (var i = 0; i <= stepIdx; i++) {
        var s = vizSteps[i];
        if (s.heapAction === 'extract' && s.heapNode) {
            processed.push(s.heapNode);
        }
    }

    var container = document.getElementById('heapBox');
    var html = '<div class="heap-container">';

    /* ── header ── */
    html += '<div class="heap-header">';
    html += '<span class="heap-title">'
        + (isAstar ? 'A* Min Heap  (f = g + h)' : 'Min Heap (Priority Queue)')
        + '</span>';
    html += '<span class="heap-size">Size: ' + heapState.length + '</span>';
    html += '</div>';

    /* ── legend ── */
    html += '<div class="heap-legend">';
    if (isAstar) {
        html += '<div class="heap-legend-item"><div class="heap-legend-dot" style="background:#7c3aed;"></div>f (priority)</div>';
        html += '<div class="heap-legend-item"><div class="heap-legend-dot" style="background:#3a4abf;"></div>g (actual cost)</div>';
        html += '<div class="heap-legend-item"><div class="heap-legend-dot" style="background:#0891b2;"></div>h (heuristic)</div>';
    } else {
        html += '<div class="heap-legend-item"><div class="heap-legend-dot" style="background:#4caf50;"></div>Inserted</div>';
        html += '<div class="heap-legend-item"><div class="heap-legend-dot" style="background:#ff9800;"></div>Extracting</div>';
        html += '<div class="heap-legend-item"><div class="heap-legend-dot" style="background:#9b59b6;"></div>Min Element</div>';
    }
    html += '<div class="heap-legend-item"><div class="heap-legend-dot" style="background:#bdc3c7;"></div>Processed</div>';
    html += '</div>';

    /* ── heap rows ── */
    html += '<div class="heap-elements">';

    if (heapState.length === 0) {
        html += '<div class="heap-empty" style="padding:20px;"><p>Heap is empty</p></div>';
    } else {
        for (var i = 0; i < heapState.length; i++) {
            var elem = heapState[i];   /* {key, data, f?, g?, h?} */
            var label = getNodeLabel(elem.data);
            var elemClass = 'heap-element';

            if (heapAction === 'insert' && heapNode &&
                elem.data === heapNode.data &&
                elem.key === heapNode.key) {
                elemClass += ' inserted';
            } else if (i === 0) {
                elemClass += ' min';
            }

            html += '<div class="' + elemClass + '">';
            html += '<span class="heap-index">[' + i + ']</span>';
            html += '<span class="heap-content">';

            if (isAstar) {
                var ef = elem.f !== undefined ? elem.f : elem.key;
                var eg = elem.g !== undefined ? elem.g : '?';
                var eh = elem.h !== undefined ? elem.h : '?';
                html += '<span class="heap-dist astar-f">f=' + ef + '</span>';
                html += '<span class="heap-node astar-gh"> g=' + eg + ' h=' + eh + '</span>';
                html += '<span class="heap-node"> n=' + elem.data + '</span>';
            } else {
                html += '<span class="heap-dist">(' + elem.key + '</span>';
                html += '<span class="heap-node">, ' + elem.data + ')</span>';
            }

            html += '<span class="heap-label">— ' + label + '</span>';
            html += '</span>';
            html += '</div>';
        }
    }

    html += '</div>'; /* heap-elements */

    /* ── currently extracting ── */
    if (heapAction === 'extract' && heapNode) {
        html += '<div class="heap-processed-section"><div style="margin-bottom:8px;">';
        html += '<div class="heap-element extracted">';
        html += '<span class="heap-index">⬆</span>';
        html += '<span class="heap-content">';

        if (isAstar) {
            var hn_f = heapNode.f !== undefined ? heapNode.f : heapNode.key;
            var hn_g = heapNode.g !== undefined ? heapNode.g : '?';
            var hn_h = heapNode.h !== undefined ? heapNode.h : '?';
            html += '<span class="heap-dist astar-f">f=' + hn_f + '</span>';
            html += '<span class="heap-node astar-gh"> g=' + hn_g + ' h=' + hn_h + '</span>';
            html += '<span class="heap-node"> n=' + heapNode.data + '</span>';
        } else {
            html += '<span class="heap-dist">(' + heapNode.key + '</span>';
            html += '<span class="heap-node">, ' + heapNode.data + ')</span>';
        }

        html += '<span class="heap-label">— ' + getNodeLabel(heapNode.data) + ' (extracting)</span>';
        html += '</span></div></div></div>';
    }

    /* ── A* g+h=f detail box ── */
    if (isAstar && heapNode && heapAction !== 'none' && heapAction !== 'init') {
        var hn_f = heapNode.f !== undefined ? heapNode.f : heapNode.key;
        var hn_g = heapNode.g !== undefined ? heapNode.g : '?';
        var hn_h = heapNode.h !== undefined ? heapNode.h : '?';
        var label = getNodeLabel(heapNode.data);
        var verb = heapAction === 'extract' ? '⬆ Extracted' : '⬇ Inserted';

        html += '<div class="astar-detail-panel">';
        html += '<div class="astar-detail-title">'
            + verb + ' — Node ' + heapNode.data + ' (' + label + ')</div>';
        html += '<div class="astar-ghf-row">';

        html += '<div class="astar-val-box astar-g-box">'
            + '<div class="astar-val-label">g(n)</div>'
            + '<div class="astar-val-num">' + hn_g + '</div>'
            + '<div class="astar-val-desc">actual cost</div>'
            + '</div>';

        html += '<div class="astar-plus">+</div>';

        html += '<div class="astar-val-box astar-h-box">'
            + '<div class="astar-val-label">h(n)</div>'
            + '<div class="astar-val-num">' + hn_h + '</div>'
            + '<div class="astar-val-desc">heuristic</div>'
            + '</div>';

        html += '<div class="astar-plus">=</div>';

        html += '<div class="astar-val-box astar-f-box">'
            + '<div class="astar-val-label">f(n)</div>'
            + '<div class="astar-val-num">' + hn_f + '</div>'
            + '<div class="astar-val-desc">priority</div>'
            + '</div>';

        html += '</div></div>'; /* astar-ghf-row + astar-detail-panel */
    }

    /* ── processed nodes ── */
    if (processed.length > 0) {
        html += '<div class="heap-processed-section">';
        html += '<div class="heap-processed-title">Processed Nodes ('
            + processed.length + ')</div>';
        html += '<div class="heap-processed-list">';

        for (var j = 0; j < processed.length; j++) {
            var p = processed[j];
            if (isAstar) {
                var pf = p.f !== undefined ? p.f : p.key;
                html += '<div class="heap-processed-item">n='
                    + p.data + ' f=' + pf + '</div>';
            } else {
                html += '<div class="heap-processed-item">('
                    + p.key + ', ' + p.data + ')</div>';
            }
        }

        html += '</div></div>';
    }

    html += '</div>'; /* heap-container */
    container.innerHTML = html;
}
/* ═══════════════════════════════════════
   BELLMAN-FORD VISUALIZATION
   ═══════════════════════════════════════ */

function renderBellmanFordAtStep(stepIdx) {
    if (stepIdx < 0 || stepIdx >= vizSteps.length) {
        clearHeapDisplay();
        return;
    }

    var step = vizSteps[stepIdx];
    var container = document.getElementById('heapBox');

    var html = '<div class="bellman-ford-viz">';

    // Header
    html += '<div class="viz-header bf-header">';
    html += '<span class="viz-title">Bellman-Ford Algorithm</span>';
    html += '<span class="viz-badge">Iteration: ' + (step.iteration || 'Complete') + '</span>';
    html += '</div>';

    // Step visualization
    html += '<div class="viz-step-panel">';

    if (step.action === 'init') {
        html += '<div class="viz-message info">';
        html += '<div class="viz-icon">🚀</div>';
        html += '<div class="viz-text">' + step.logMsg + '</div>';
        html += '</div>';
    }
    else if (step.action === 'iteration_start') {
        html += '<div class="viz-message wave">';
        html += '<div class="viz-icon">📍</div>';
        html += '<div class="viz-text">' + step.logMsg + '</div>';
        html += '</div>';
    }
    else if (step.action === 'compare') {
        html += '<div class="bf-compare-box">';

        html += '<div class="edge-diagram">';
        html += '<div class="edge-node source">' + step.from + '</div>';
        html += '<div class="edge-arrow">→</div>';
        html += '<div class="edge-node target ' + (step.will_update ? 'will-update' : '') + '">' + step.to + '</div>';
        html += '<div class="edge-weight">w = ' + step.weight + '</div>';
        html += '</div>';

        html += '<div class="comparison-calc">';
        html += '<div class="calc-title">Evaluating:</div>';
        html += '<div class="calc-formula">';
        html += 'dist[' + step.from + '] + weight = ';
        html += (step.dist_from === INF ? '∞' : step.dist_from) + ' + ' + step.weight + ' = ';
        html += '<strong>' + (step.potential_dist === INF ? '∞' : step.potential_dist) + '</strong>';
        html += '</div>';
        html += '</div>';

        html += '<div class="comparison-result">';
        html += '<div class="compare-box current">';
        html += '<div class="compare-label">Current</div>';
        html += '<div class="compare-value">' + (step.current_dist === INF ? '∞' : step.current_dist) + '</div>';
        html += '</div>';
        html += '<div class="compare-symbol">' + (step.will_update ? '>' : '≤') + '</div>';
        html += '<div class="compare-box potential ' + (step.will_update ? 'better' : '') + '">';
        html += '<div class="compare-label">Potential</div>';
        html += '<div class="compare-value">' + (step.potential_dist === INF ? '∞' : step.potential_dist) + '</div>';
        html += '</div>';
        html += '</div>';

        if (step.will_update) {
            html += '<div class="viz-status update-pending">⏳ Will Update</div>';
        } else {
            html += '<div class="viz-status no-update">○ No Change</div>';
        }

        html += '</div>';
    }
    else if (step.action === 'relax') {
        html += '<div class="bf-update-box">';

        html += '<div class="edge-diagram">';
        html += '<div class="edge-node source">' + step.from + '</div>';
        html += '<div class="edge-arrow">→</div>';
        html += '<div class="edge-node target updated">' + step.to + '</div>';
        html += '</div>';

        html += '<div class="distance-comparison">';
        html += '<div class="dist-box old">';
        html += '<div class="dist-label">Old</div>';
        html += '<div class="dist-value">' + (step.old_dist === INF ? '∞' : step.old_dist) + '</div>';
        html += '</div>';
        html += '<div class="dist-arrow">→</div>';
        html += '<div class="dist-box new">';
        html += '<div class="dist-label">New</div>';
        html += '<div class="dist-value">' + (step.new_dist === INF ? '∞' : step.new_dist) + '</div>';
        html += '</div>';
        html += '</div>';

        html += '<div class="viz-status success">✓ Distance Updated</div>';
        html += '</div>';
    }
    else if (step.action === 'riderFound') {
        html += '<div class="viz-message success">';
        html += '<div class="viz-icon">🚗</div>';
        html += '<div class="viz-text">' + step.logMsg + '</div>';
        html += '</div>';
    }
    else if (step.action === 'iteration_end' || step.action === 'early_stop') {
        html += '<div class="viz-message ' + (step.updated ? 'success' : 'info') + '">';
        html += '<div class="viz-icon">' + (step.updated ? '✓' : '○') + '</div>';
        html += '<div class="viz-text">' + step.logMsg + '</div>';
        html += '</div>';
    }
    else if (step.action === 'complete') {
        html += '<div class="viz-message success">';
        html += '<div class="viz-icon">✓</div>';
        html += '<div class="viz-text">' + step.logMsg + '</div>';
        html += '</div>';
    }
    else if (step.action === 'pathStart') {
        // ✅ NEW: Handle path building start
        html += '<div class="viz-message info">';
        html += '<div class="viz-icon">🛤️</div>';
        html += '<div class="viz-text">' + step.logMsg + '</div>';
        html += '</div>';
    }
    else if (step.action === 'pathNode' || step.action === 'pathEdge') {
        // ✅ NEW: Handle path visualization steps
        html += '<div class="viz-message path">';
        html += '<div class="viz-icon">📍</div>';
        html += '<div class="viz-text">' + step.logMsg + '</div>';
        html += '</div>';
    }
    else {
        // ✅ FALLBACK: Show any unhandled step
        html += '<div class="viz-message info">';
        html += '<div class="viz-icon">ℹ️</div>';
        html += '<div class="viz-text">' + (step.logMsg || 'Step: ' + step.action) + '</div>';
        html += '</div>';
    }

    html += '</div>'; // Close viz-step-panel

    // ✅ ALWAYS SHOW DISTANCE TABLE (even during path building)
    if (step.distances && step.distances.length > 0) {
        html += '<div class="viz-table-section">';
        html += '<div class="viz-table-title">Final Distances</div>';
        html += '<div class="viz-table-scroll">';
        html += '<table class="viz-table">';
        html += '<tr><th>Node</th><th>Label</th><th>Distance</th><th>Previous</th></tr>';

        for (var i = 0; i < step.distances.length; i++) {
            var d = step.distances[i];
            var isHighlight = false;

            if (step.action === 'compare' && step.to === d.vertex) {
                isHighlight = true;
            } else if (step.action === 'relax' && step.to === d.vertex) {
                isHighlight = true;
            } else if (step.action === 'pathNode' && step.vertex === d.vertex) {
                isHighlight = true;
            }

            html += '<tr class="' + (isHighlight ? 'highlight' : '') + '">';
            html += '<td class="node-id">' + d.vertex + '</td>';
            html += '<td class="node-label">' + d.label + '</td>';
            html += '<td class="node-dist">' + (d.distance === INF ? '∞' : d.distance) + '</td>';
            html += '<td class="node-prev">' + (d.predecessor === -1 ? '—' : d.predecessor) + '</td>';
            html += '</tr>';
        }

        html += '</table>';
        html += '</div>';
        html += '</div>';
    }
    // ✅ FALLBACK: If no distances in current step, try to get from algorithmData
    else if (algorithmData && algorithmData.distances) {
        html += '<div class="viz-table-section">';
        html += '<div class="viz-table-title">Final Distances</div>';
        html += '<div class="viz-table-scroll">';
        html += '<table class="viz-table">';
        html += '<tr><th>Node</th><th>Label</th><th>Distance</th><th>Previous</th></tr>';

        for (var i = 0; i < algorithmData.distances.length; i++) {
            var d = algorithmData.distances[i];
            html += '<tr>';
            html += '<td class="node-id">' + d.vertex + '</td>';
            html += '<td class="node-label">' + d.label + '</td>';
            html += '<td class="node-dist">' + (d.distance === INF ? '∞' : d.distance) + '</td>';
            html += '<td class="node-prev">' + (d.predecessor === -1 ? '—' : d.predecessor) + '</td>';
            html += '</tr>';
        }

        html += '</table>';
        html += '</div>';
        html += '</div>';
    }

    html += '</div>'; // Close bellman-ford-viz
    container.innerHTML = html;
}

/* ═══════════════════════════════════════
   FLOYD-WARSHALL VISUALIZATION
   ═══════════════════════════════════════ */

function renderFloydWarshallAtStep(stepIdx) {
    if (stepIdx < 0 || stepIdx >= vizSteps.length) {
        clearHeapDisplay();
        return;
    }

    var step = vizSteps[stepIdx];
    var container = document.getElementById('heapBox');

    var html = '<div class="floyd-warshall-viz">';

    // Header
    html += '<div class="viz-header fw-header">';
    html += '<span class="viz-title">Floyd-Warshall Algorithm</span>';
    if (step.k !== undefined) {
        html += '<span class="viz-badge">k = ' + step.k_vertex + ' (Phase ' + (step.k + 1) + ')</span>';
    } else {
        html += '<span class="viz-badge">' + (step.action === 'pathStart' ? 'Path Highlighting' : 'Initializing') + '</span>';
    }
    html += '</div>';

    // Step Description Panel
    html += '<div class="viz-step-panel">';

    if (step.action === 'init') {
        html += '<div class="viz-message info"><div class="viz-icon">🚀</div><div class="viz-text">' + step.logMsg + '</div></div>';
    } else if (step.action === 'phase_start') {
        html += '<div class="viz-message wave"><div class="viz-icon">📍</div><div class="viz-text">' + step.logMsg + '</div></div>';
    } else if (step.action === 'update') {
        html += '<div class="fw-update-box"><div class="fw-cell-info"><div class="cell-coords">Updating cell [' + step.i_vertex + '][' + step.j_vertex + ']</div></div>' +
            '<div class="distance-comparison"><div class="dist-box old"><div class="dist-label">Current</div><div class="dist-value">' + (step.old_dist === INF ? '∞' : step.old_dist) + '</div></div>' +
            '<div class="dist-arrow">→</div><div class="dist-box new"><div class="dist-label">Updated</div><div class="dist-value">' + (step.new_dist === INF ? '∞' : step.new_dist) + '</div></div></div>' +
            '<div class="viz-status success">✓ Cell Updated</div></div>';
    } else if (step.action === 'check' || step.action === 'skip') {
        html += '<div class="viz-message info"><div class="viz-icon">○</div><div class="viz-text">' + step.logMsg + '</div></div>';
    } else if (step.action === 'phase_end' || step.action === 'complete') {
        html += '<div class="viz-message success"><div class="viz-icon">✓</div><div class="viz-text">' + step.logMsg + '</div></div>';
    } else if (step.action === 'pathStart' || step.action === 'pathNode' || step.action === 'pathEdge') {
        html += '<div class="viz-message path"><div class="viz-icon">🛤️</div><div class="viz-text">' + step.logMsg + '</div></div>';
    } else {
        html += '<div class="viz-message info"><div class="viz-icon">ℹ️</div><div class="viz-text">Processing...</div></div>';
    }

    html += '</div>'; // Close viz-step-panel

    // ✅ ROBUST MATRIX RENDERING
    // Use current step's matrix if available, otherwise use the globally stored final matrix
    var matrixToShow = step.matrix || finalFloydWarshallMatrix;
    var vertexMapToShow = step.vertex_map || finalFloydWarshallVertexMap;

    if (matrixToShow && vertexMapToShow) {
        html += '<div class="viz-matrix-section">';
        html += '<div class="viz-table-title">Distance Matrix ' + (step.matrix ? '' : '(Final)') + '</div>';
        html += '<div class="viz-matrix-scroll">';
        // During path highlighting, no cells are being updated, so pass undefined
        var isUpdateStep = step.action === 'update';
        html += renderDistanceMatrix(matrixToShow, vertexMapToShow, step.i, step.j, step.k, isUpdateStep);
        html += '</div>';
        html += '</div>';
    } else {
        html += '<div class="viz-message error"><div class="viz-icon">⚠️</div><div class="viz-text">Matrix data not available.</div></div>';
        console.error('No matrix data found for rendering step:', stepIdx, step);
    }

    html += '</div>'; // Close floyd-warshall-viz
    container.innerHTML = html;
}

function renderDistanceMatrix(matrix, vertexMap, highlightI, highlightJ, highlightK, isUpdate) {
    var n = matrix.length;
    var html = '<table class="distance-matrix">';

    // Header row
    html += '<tr>';
    html += '<th class="matrix-corner">i \\ j</th>';
    for (var j = 0; j < n; j++) {
        var colClass = 'col-header';
        if (highlightK !== undefined && j === highlightK) colClass += ' k-header';
        if (highlightJ !== undefined && j === highlightJ) colClass += ' j-header';

        html += '<th class="' + colClass + '">' + vertexMap[j] + '</th>';
    }
    html += '</tr>';

    // Data rows
    for (var i = 0; i < n; i++) {
        html += '<tr>';

        // Row header
        var rowClass = 'row-header';
        if (highlightK !== undefined && i === highlightK) rowClass += ' k-header';
        if (highlightI !== undefined && i === highlightI) rowClass += ' i-header';

        html += '<th class="' + rowClass + '">' + vertexMap[i] + '</th>';

        // Data cells
        for (var j = 0; j < n; j++) {
            var val = matrix[i][j];
            var cellClass = 'matrix-cell';

            // Diagonal cells
            if (i === j) {
                cellClass += ' diagonal-cell';
            }

            // Highlight current cell being updated
            if (highlightI !== undefined && highlightJ !== undefined && i === highlightI && j === highlightJ) {
                if (isUpdate) {
                    cellClass += ' updated';  // Green for updated
                } else {
                    cellClass += ' checking';  // Yellow for checking
                }
            }
            // Highlight cells in k-row or k-column
            else if (highlightK !== undefined && (i === highlightK || j === highlightK)) {
                cellClass += ' k-path-cell';
            }

            html += '<td class="' + cellClass + '">';
            html += (val === INF ? '∞' : val);
            html += '</td>';
        }

        html += '</tr>';
    }

    html += '</table>';

    // Legend
    if (highlightI !== undefined || highlightJ !== undefined || highlightK !== undefined) {
        html += '<div class="matrix-legend">';
        html += '<div class="legend-item"><span class="legend-box k-box"></span> k = ' + (highlightK !== undefined ? vertexMap[highlightK] : '?') + ' (intermediate)</div>';
        html += '<div class="legend-item"><span class="legend-box i-box"></span> i = ' + (highlightI !== undefined ? vertexMap[highlightI] : '?') + ' (row)</div>';
        html += '<div class="legend-item"><span class="legend-box j-box"></span> j = ' + (highlightJ !== undefined ? vertexMap[highlightJ] : '?') + ' (column)</div>';
        html += '<div class="legend-item"><span class="legend-box updated-box"></span> Updated cell</div>';
        html += '</div>';
    }

    return html;
}

/* ═══════════════════════════════════════
   STEP-BASED VISUALIZATION SYSTEM
   ═══════════════════════════════════════ */

// Rebuild the complete visual state at a given step index by replaying all
// steps from 0..stepIdx.  Also rebuilds foundRiderLocs from scratch so that
// going backwards works correctly.
function buildStateAtStep(stepIdx) {
    var state = {
        waveNodes: [],
        waveEdges: [],
        pathNodes: [],
        pathEdges: [],
        rideEdges: [],
        ridePathNodes: [],
        current: null
    };

    // Reset rider locations – they are rebuilt from the steps
    foundRiderLocs = [];

    for (var i = 0; i <= stepIdx && i < vizSteps.length; i++) {
        var step = vizSteps[i];

        switch (step.action) {
            case 'visit':
                state.waveNodes.push(step.vertex);
                state.current = step.vertex;
                break;
            case 'edge':
                state.waveEdges.push(step.from + '-' + step.to);
                break;
            case 'riderFound':
                if (foundRiderLocs.indexOf(step.vertex) === -1) {
                    foundRiderLocs.push(step.vertex);
                }
                break;
            case 'pathNode':
                state.pathNodes.push(step.vertex);
                state.current = step.vertex;
                break;
            case 'pathEdge':
                state.pathEdges.push(step.from + '-' + step.to);
                break;
            // 'pathStart', 'complete' – purely informational, no visual state change
        }
    }

    // Ensure current highlights the very last meaningful node
    if (stepIdx >= 0 && stepIdx < vizSteps.length) {
        var lastStep = vizSteps[stepIdx];
        if (lastStep.action === 'visit' || lastStep.action === 'pathNode') {
            state.current = lastStep.vertex;
        }
    }

    return state;
}

function renderStep(stepIdx) {
    if (stepIdx < 0 || stepIdx >= vizSteps.length) return;

    currentStepIndex = stepIdx;
    var state = buildStateAtStep(stepIdx);
    drawMap(state);
    syncLogToStep(stepIdx);

    // Render appropriate visualization based on algorithm
    var actualAlgo = (algorithmData && algorithmData.algorithm)
        ? algorithmData.algorithm
        : selectedAlgorithm;

    if (actualAlgo === 'dijkstra' || actualAlgo === 'astar') {
        renderHeapAtStep(stepIdx);
    } else if (actualAlgo === 'bellman_ford') {
        renderBellmanFordAtStep(stepIdx);
    } else if (actualAlgo === 'floyd_warshall') {
        renderFloydWarshallAtStep(stepIdx);
    }

    updatePlaybackBtns();
}

/* ═══════════════════════════════════════
   PLAYBACK CONTROLS
   ═══════════════════════════════════════ */

function playAnim() {
    if (vizSteps.length === 0 || currentStepIndex >= vizSteps.length - 1) return;

    isPlaying = true;
    animationDone = false;
    disableAlgoBtns(true);
    updatePlaybackBtns();

    scheduleNextStep();
}

function scheduleNextStep() {
    if (!isPlaying) return;

    if (currentStepIndex >= vizSteps.length - 1) {
        // Reached the end
        stopPlayback();
        animationDone = true;
        finishAlgorithm();
        return;
    }

    // Read speed fresh each tick so slider changes take effect immediately
    playTimer = setTimeout(function () {
        if (!isPlaying) return;
        currentStepIndex++;
        renderStep(currentStepIndex);
        scheduleNextStep();
    }, speed);
}

function pauseAnim() {
    isPlaying = false;
    if (playTimer) {
        clearTimeout(playTimer);
        playTimer = null;
    }
    updatePlaybackBtns();
}

function nextStep() {
    if (currentStepIndex >= vizSteps.length - 1) return;

    currentStepIndex++;
    renderStep(currentStepIndex);

    if (currentStepIndex >= vizSteps.length - 1) {
        animationDone = true;
        finishAlgorithm();
    }
}

function prevStep() {
    if (currentStepIndex <= 0) return;

    currentStepIndex--;
    renderStep(currentStepIndex);
}

function stopPlayback() {
    isPlaying = false;
    if (playTimer) {
        clearTimeout(playTimer);
        playTimer = null;
    }
    updatePlaybackBtns();
}

function finishAlgorithm() {
    stopPlayback();

    // Show final results based on algorithm type
    if (currentAlgorithm === 'findRiders' && algorithmData) {
        showFindRidersResults();
    } else if (currentAlgorithm === 'shortestPath' && algorithmData) {
        showShortestPathResults();
    }

    // Mark animation as done - keep node selections intact
    animationDone = true;

    // Keep vizSteps around so user can still step back/forward
    // Do NOT reset startN or endN here - allow running another algorithm
    updateBtns();
}

/* ═══════════════════════════════════════
   ALGORITHM: FIND RIDERS
   ═══════════════════════════════════════ */

async function startFindRiders() {
    if (isPlaying || startN === null) return;

    // Clear previous visualization but keep node selections
    clearVisualizationState();

    // Set new algorithm state
    currentAlgorithm = 'findRiders';
    openTab('log');
    disableAlgoBtns(true);

    var algoName = selectedAlgorithm === 'dijkstra' ? 'Dijkstra' :
        selectedAlgorithm === 'bellman_ford' ? 'Bellman-Ford' :
            selectedAlgorithm === 'floyd_warshall' ? 'Floyd-Warshall' :
                selectedAlgorithm === 'astar' ? 'A* (A-Star)' :
                    'Dijkstra';

    logHeader('<b>🔍 FIND RIDERS</b> | Algorithm: ' + algoName + ' | Starting from node ' + startN, 'info');

    try {
        var r = await fetch('/api/find_riders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                start: startN,
                algorithm: selectedAlgorithm  // ← NEW: send selected algorithm
            })
        });
        algorithmData = await r.json();

        // Build visualization steps (populates vizSteps[])
        buildFindRidersSteps(algorithmData);

        logHeader('<b>Phase 1:</b> Running ' + algoName + ' algorithm (' + vizSteps.length + ' steps)', 'wave');

        // Pre-create all log DOM entries (hidden)
        preCreateLogEntries();

        // Ready to play
        currentStepIndex = -1;
        updatePlaybackBtns();

        // Auto-play
        playAnim();

    } catch (e) {
        logHeader('❌ Error: ' + e, 'err');
        disableAlgoBtns(false);
        updateBtns();
    }
}

function buildFindRidersSteps(data) {
    vizSteps = [];

    // Build top5 location set
    var top5Locs = {};
    for (var i = 0; i < data.top5.length; i++) {
        top5Locs[data.top5[i].loc] = data.top5[i];
    }

    var ridersFound = 0;
    var foundRiderNodes = {}; // Track which nodes already have riders found

    // Handle steps based on algorithm type
    var algoType = data.algorithm || selectedAlgorithm;

    for (var i = 0; i < data.steps.length; i++) {
        var st = data.steps[i];

        if (algoType === 'dijkstra') {
            // Dijkstra-specific step building (EXISTING LOGIC - NO CHANGES)
            if (st.type === 'visit') {
                vizSteps.push({
                    action: 'visit',
                    vertex: st.vertex,
                    distance: st.distance,
                    logMsg: 'Visiting node <b>' + st.vertex + '</b> (distance: ' + st.distance + ')',
                    logType: 'wave',
                    heapState: st.heap || [],
                    heapAction: st.heap_action || 'extract',
                    heapNode: st.heap_node || null,
                    iteration: st.iteration
                });

                // Check if rider at this node
                if (top5Locs[st.vertex] && !foundRiderNodes[st.vertex]) {
                    ridersFound++;
                    foundRiderNodes[st.vertex] = true;
                    var rider = top5Locs[st.vertex];
                    vizSteps.push({
                        action: 'riderFound',
                        vertex: st.vertex,
                        rider: rider,
                        riderNum: ridersFound,
                        logMsg: '&nbsp;&nbsp;🚗 <b>Rider #' + ridersFound + ' found:</b> ' + rider.id + ' (' + rider.driver + ') at node ' + st.vertex,
                        logType: 'ride',
                        heapState: st.heap || [],
                        heapAction: 'none',
                        heapNode: null
                    });

                    if (ridersFound >= 5) {
                        vizSteps.push({
                            action: 'complete',
                            logMsg: '<b>✓ All 5 nearest riders found!</b>',
                            logType: 'ride',
                            heapState: st.heap || [],
                            heapAction: 'none',
                            heapNode: null
                        });
                        break;
                    }
                }
            } else if (st.type === 'relax') {
                vizSteps.push({
                    action: 'edge',
                    from: st.from,
                    to: st.to,
                    logMsg: 'Relaxing edge ' + st.from + ' → ' + st.to + ' (weight: ' + st.weight + ')',
                    logType: 'wave',
                    heapState: st.heap || [],
                    heapAction: st.heap_action || 'insert',
                    heapNode: st.heap_node || null
                });
            } else if (st.type === 'start') {
                vizSteps.push({
                    action: 'init',
                    logMsg: 'Initializing Dijkstra from source ' + st.source,
                    logType: 'info',
                    heapState: st.heap || [],
                    heapAction: st.heap_action || 'init',
                    heapNode: st.heap_node || null
                });
            }
        }
        else if (algoType === 'bellman_ford') {
            // BELLMAN-FORD STEP BUILDING (UPDATED)
            if (st.type === 'start') {
                vizSteps.push({
                    action: 'init',
                    logMsg: st.message || 'Initializing Bellman-Ford',
                    logType: 'info',
                    iteration: st.iteration,
                    distances: st.distances
                });
            }
            else if (st.type === 'iteration_start') {
                vizSteps.push({
                    action: 'iteration_start',
                    logMsg: st.message || ('Iteration ' + st.iteration + ' start'),
                    logType: 'wave',
                    iteration: st.iteration,
                    distances: st.distances
                });
            }
            // ✅ NEW: Handle comparison step
            else if (st.type === 'compare') {
                vizSteps.push({
                    action: 'compare',
                    from: st.from,
                    to: st.to,
                    weight: st.weight,
                    current_dist: st.current_dist,
                    potential_dist: st.potential_dist,
                    dist_from: st.dist_from,
                    will_update: st.will_update,
                    logMsg: 'Checking edge ' + st.from + ' → ' + st.to + ': ' +
                        (st.current_dist === INF ? '∞' : st.current_dist) + ' vs ' +
                        (st.potential_dist === INF ? '∞' : st.potential_dist) +
                        (st.will_update ? ' <span style="color:#27ae60;">✓ will update</span>' : ' <span style="color:#999;">no change</span>'),
                    logType: st.will_update ? 'wave' : 'info',
                    iteration: st.iteration,
                    distances: st.distances
                });
            }
            else if (st.type === 'relax') {
                vizSteps.push({
                    action: 'relax',
                    from: st.from,
                    to: st.to,
                    logMsg: '&nbsp;&nbsp;✓ Updated: ' + st.from + ' → ' + st.to + ' = ' + st.new_dist,
                    logType: 'ride',
                    iteration: st.iteration,
                    weight: st.weight,
                    old_dist: st.old_dist,
                    new_dist: st.new_dist,
                    updated: st.updated,
                    distances: st.distances
                });

                // Check for riders ONLY after actual update
                if (top5Locs[st.to] && !foundRiderNodes[st.to]) {
                    ridersFound++;
                    foundRiderNodes[st.to] = true;
                    var rider = top5Locs[st.to];

                    vizSteps.push({
                        action: 'riderFound',
                        vertex: st.to,
                        rider: rider,
                        riderNum: ridersFound,
                        logMsg: '&nbsp;&nbsp;&nbsp;&nbsp;🚗 <b>Rider #' + ridersFound + ' found:</b> ' + rider.id + ' (' + rider.driver + ') at node ' + st.to,
                        logType: 'ride',
                        iteration: st.iteration,
                        distances: st.distances
                    });

                    if (ridersFound >= 5) {
                        vizSteps.push({
                            action: 'complete',
                            logMsg: '<b>✓ All 5 nearest riders found!</b>',
                            logType: 'ride',
                            iteration: st.iteration,
                            distances: st.distances
                        });
                        break;
                    }
                }
            }
            else if (st.type === 'iteration_end' || st.type === 'early_stop' || st.type === 'complete') {
                vizSteps.push({
                    action: st.type,
                    logMsg: st.message || (st.type + ' event'),
                    logType: 'info',
                    iteration: st.iteration,
                    updated: st.updated,
                    distances: st.distances
                });
            }
            else if (st.type === 'path') {
                vizSteps.push({
                    action: 'pathStart',
                    logMsg: st.message,
                    logType: 'path',
                    path: st.path,
                    total: st.total,
                    distances: st.distances
                });
            }
        }

        else if (algoType === 'floyd_warshall') {
            // Floyd-Warshall doesn't apply to Find Riders
            // (it's an all-pairs algorithm, not single-source)
            // But we'll handle the steps if they exist

            if (st.type === 'fw_init' || st.type === 'start') {
                vizSteps.push({
                    action: 'init',
                    logMsg: st.message || 'Initializing Floyd-Warshall',
                    logType: 'info',
                    matrix: st.matrix,
                    vertex_map: st.vertex_map
                });
            }
            else if (st.type === 'fw_phase_start' || st.type === 'phase_start') {
                vizSteps.push({
                    action: 'phase_start',
                    logMsg: st.message,
                    logType: 'wave',
                    k: st.k,
                    k_vertex: st.k_vertex,
                    k_label: st.k_label,
                    matrix: st.matrix,
                    vertex_map: st.vertex_map
                });
            }
            else if (st.type === 'fw_update' || st.type === 'update') {
                vizSteps.push({
                    action: 'update',
                    logMsg: st.message,
                    logType: 'wave',
                    i: st.i,
                    j: st.j,
                    k: st.k,
                    i_vertex: st.i_vertex,
                    j_vertex: st.j_vertex,
                    k_vertex: st.k_vertex,
                    old_dist: st.old_dist,
                    new_dist: st.new_dist,
                    matrix: st.matrix,
                    vertex_map: st.vertex_map
                });
            }
            else if (st.type === 'fw_phase_end' || st.type === 'phase_end') {
                vizSteps.push({
                    action: 'phase_end',
                    logMsg: st.message,
                    logType: 'info',
                    k: st.k,
                    matrix: st.matrix,
                    vertex_map: st.vertex_map
                });
            }
            else if (st.type === 'fw_complete' || st.type === 'complete') {
                vizSteps.push({
                    action: 'complete',
                    logMsg: st.message || 'Floyd-Warshall complete',
                    logType: 'info',
                    matrix: st.matrix,
                    vertex_map: st.vertex_map
                });
            }
        }

        else if (algoType === 'astar') {
            if (st.type === 'start') {
                vizSteps.push({
                    action: 'init',
                    logMsg: 'Initializing A* from node ' + st.source,
                    logType: 'info',
                    heapState: st.heap || [],
                    heapAction: st.heap_action || 'init',
                    heapNode: st.heap_node || null
                });
            }
            else if (st.type === 'visit') {
                var ag = st.g !== undefined ? st.g : st.distance;
                var ah = st.h !== undefined ? st.h : 0;
                var af = st.f !== undefined ? st.f : ag;

                vizSteps.push({
                    action: 'visit',
                    vertex: st.vertex,
                    distance: ag,
                    g: ag, h: ah, f: af,
                    logMsg: 'Visiting node <b>' + st.vertex + '</b>'
                        + ' &nbsp;<span class="astar-vals">'
                        + 'g=' + ag + ' h=' + ah + ' f=' + af
                        + '</span>',
                    logType: 'wave',
                    heapState: st.heap || [],
                    heapAction: 'extract',
                    heapNode: st.heap_node || null
                });

                if (top5Locs[st.vertex] && !foundRiderNodes[st.vertex]) {
                    ridersFound++;
                    foundRiderNodes[st.vertex] = true;
                    var rider = top5Locs[st.vertex];
                    vizSteps.push({
                        action: 'riderFound',
                        vertex: st.vertex,
                        rider: rider,
                        riderNum: ridersFound,
                        logMsg: '&nbsp;&nbsp;🚗 <b>Rider #' + ridersFound
                            + ' found:</b> ' + rider.id
                            + ' (' + rider.driver + ') at node ' + st.vertex,
                        logType: 'ride',
                        heapState: st.heap || [],
                        heapAction: 'none',
                        heapNode: null
                    });
                    if (ridersFound >= 5) {
                        vizSteps.push({
                            action: 'complete',
                            logMsg: '<b>✓ All 5 nearest riders found!</b>',
                            logType: 'ride',
                            heapState: [],
                            heapAction: 'none',
                            heapNode: null
                        });
                        break;
                    }
                }
            }
            else if (st.type === 'relax') {
                var ag = st.g !== undefined ? st.g : st.new_dist;
                var ah = st.h !== undefined ? st.h : 0;
                var af = st.f !== undefined ? st.f : ag;

                vizSteps.push({
                    action: 'edge',
                    from: st.from,
                    to: st.to,
                    g: ag, h: ah, f: af,
                    logMsg: 'Relaxing ' + st.from + ' → ' + st.to
                        + ' (w=' + st.weight + ')'
                        + ' &nbsp;<span class="astar-vals">'
                        + 'g=' + ag + ' h=' + ah + ' f=' + af
                        + '</span>',
                    logType: 'wave',
                    heapState: st.heap || [],
                    heapAction: 'insert',
                    heapNode: st.heap_node || null
                });
            }
            else if (st.type === 'found') {
                var ag = st.g !== undefined ? st.g : st.distance;
                var ah = st.h !== undefined ? st.h : 0;
                var af = st.f !== undefined ? st.f : ag;

                vizSteps.push({
                    action: 'visit',
                    vertex: st.vertex,
                    distance: ag,
                    g: ag, h: ah, f: af,
                    logMsg: '🎯 Target <b>' + st.vertex + '</b> reached!'
                        + ' &nbsp;<span class="astar-vals">'
                        + 'g=' + ag + ' h=' + ah + ' f=' + af
                        + '</span>',
                    logType: 'path',
                    heapState: st.heap || [],
                    heapAction: 'none',
                    heapNode: null
                });
            }
        }
    }
}

// Helper for Bellman-Ford steps
function buildBellmanFordStep(st, top5Locs, ridersFound) {
    if (st.type === 'start') {
        vizSteps.push({
            action: 'init',
            logMsg: st.message || 'Initializing Bellman-Ford',
            logType: 'info',
            iteration: st.iteration
        });
    } else if (st.type === 'iteration_start') {
        vizSteps.push({
            action: 'iteration_start',
            logMsg: st.message || ('Iteration ' + st.iteration + ' start'),
            logType: 'wave',
            iteration: st.iteration
        });
    } else if (st.type === 'relax') {
        vizSteps.push({
            action: 'edge',
            from: st.from,
            to: st.to,
            logMsg: st.message || ('Relaxing ' + st.from + ' → ' + st.to),
            logType: 'wave',
            iteration: st.iteration,
            weight: st.weight,
            old_dist: st.old_dist,
            new_dist: st.new_dist
        });

        // Check for riders at relaxed node
        if (top5Locs[st.to] && ridersFound < 5) {
            ridersFound++;
            var rider = top5Locs[st.to];
            vizSteps.push({
                action: 'riderFound',
                vertex: st.to,
                rider: rider,
                riderNum: ridersFound,
                logMsg: '&nbsp;&nbsp;🚗 <b>Rider #' + ridersFound + ' found:</b> ' + rider.id + ' at node ' + st.to,
                logType: 'ride',
                iteration: st.iteration
            });
        }
    } else if (st.type === 'iteration_end' || st.type === 'early_stop' || st.type === 'complete') {
        vizSteps.push({
            action: st.type,
            logMsg: st.message || (st.type + ' event'),
            logType: 'info',
            iteration: st.iteration,
            updated: st.updated
        });
    }
}

// Helper for Floyd-Warshall steps
function buildFloydWarshallStep(st, top5Locs, ridersFound) {
    if (st.type === 'start') {
        vizSteps.push({
            action: 'init',
            logMsg: st.message || 'Initializing Floyd-Warshall',
            logType: 'info',
            matrix_snapshot: st.matrix_snapshot,
            vertex_map: st.vertex_map
        });
    } else if (st.type === 'phase_start') {
        vizSteps.push({
            action: 'phase_start',
            logMsg: st.message || ('Phase ' + (st.k + 1)),
            logType: 'wave',
            k: st.k,
            k_vertex: st.k_vertex,
            k_label: st.k_label,
            matrix_snapshot: st.matrix_snapshot,
            vertex_map: st.vertex_map
        });
    } else if (st.type === 'update') {
        vizSteps.push({
            action: 'update',
            logMsg: st.message || ('Updating [' + st.i_vertex + '][' + st.j_vertex + ']'),
            logType: 'wave',
            i: st.i,
            j: st.j,
            k: st.k,
            i_vertex: st.i_vertex,
            j_vertex: st.j_vertex,
            k_vertex: st.k_vertex,
            old_dist: st.old_dist,
            new_dist: st.new_dist,
            matrix_snapshot: st.matrix_snapshot,
            vertex_map: st.vertex_map
        });
    } else if (st.type === 'phase_end' || st.type === 'complete') {
        vizSteps.push({
            action: st.type,
            logMsg: st.message || (st.type + ' event'),
            logType: 'info',
            k: st.k,
            matrix_snapshot: st.matrix_snapshot,
            vertex_map: st.vertex_map
        });
    }
}

function showFindRidersResults() {
    if (!algorithmData) return;

    var hudText = '';
    for (var i = 0; i < algorithmData.top5.length; i++) {
        var ri = algorithmData.top5[i];
        hudText += (i > 0 ? ', ' : '') + ri.id;
    }

    document.getElementById('hudRiders').style.display = 'block';
    document.getElementById('hudRidersVal').textContent = hudText;

    openTab('rides');
    var rh = '';
    for (var i = 0; i < algorithmData.top5.length; i++) {
        var ri = algorithmData.top5[i];
        var best = (i === 0);
        rh += '<div class="rc ' + (best ? 'best' : 'top5') + '">';
        rh += '<h4><span class="rank">#' + (i + 1) + '</span>' + ri.id + ' — ' + ri.driver + '</h4>';
        rh += '<p>📍 Location: ' + ri.loc_label + ' (node ' + ri.loc + ')</p>';
        rh += '<p>🚙 Vehicle: ' + ri.car + '</p>';
        rh += '<p>⭐ Rating: ' + ri.rating + '</p>';
        rh += '<p class="rd">Distance: ' + (ri.distance === INF ? '∞' : ri.distance) + ' units</p>';
        rh += '</div>';
    }
    document.getElementById('ridesBox').innerHTML = rh;

    showDist(algorithmData.distances);
}

/* ═══════════════════════════════════════
   ALGORITHM: SHORTEST PATH
   ═══════════════════════════════════════ */

async function startShortestPath() {
    console.log('🔥 startShortestPath() called'); // ✅ ADD THIS
    console.log('🔥 startN:', startN, 'endN:', endN); // ✅ ADD THIS
    console.log('🔥 selectedAlgorithm:', selectedAlgorithm); // ✅ ADD THIS

    if (isPlaying || startN === null || endN === null) {
        console.log('❌ Blocked: isPlaying:', isPlaying, 'startN:', startN, 'endN:', endN); // ✅ ADD THIS
        return;
    }

    clearVisualizationState();
    currentAlgorithm = 'shortestPath';
    openTab('log');
    disableAlgoBtns(true);

    var algoName = selectedAlgorithm === 'dijkstra' ? 'Dijkstra' :
        selectedAlgorithm === 'bellman_ford' ? 'Bellman-Ford' :
            selectedAlgorithm === 'floyd_warshall' ? 'Floyd-Warshall' :
                selectedAlgorithm === 'astar' ? 'A* (A-Star)' :
                    'Dijkstra';

    console.log('🔥 Running algorithm:', algoName); // ✅ ADD THIS

    logHeader('<b>🛤️ SHORTEST PATH</b> | Algorithm: ' + algoName + ' | From ' + startN + ' to ' + endN, 'info');

    try {
        console.log('🔥 Fetching /api/shortest_path...'); // ✅ ADD THIS

        var r = await fetch('/api/shortest_path', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                start: startN,
                end: endN,
                algorithm: selectedAlgorithm
            })
        });

        console.log('🔥 Response received'); // ✅ ADD THIS

        algorithmData = await r.json();

        console.log('🔥 Algorithm data:', algorithmData); // ✅ ADD THIS
        console.log('🔥 Steps count:', algorithmData.steps?.length); // ✅ ADD THIS

        buildShortestPathSteps(algorithmData);

        logHeader('<b>Phase 1:</b> Running ' + algoName + ' algorithm (' + vizSteps.length + ' steps)', 'wave');

        preCreateLogEntries();

        currentStepIndex = -1;
        updatePlaybackBtns();
        playAnim();

    } catch (e) {
        logHeader('❌ Error: ' + e, 'err');
        disableAlgoBtns(false);
        updateBtns();
    }
}

function buildShortestPathSteps(data) {
    console.log('🔥🔥🔥 buildShortestPathSteps() CALLED'); // ✅ ADD THIS
    console.log('🔥 data.algorithm:', data.algorithm); // ✅ ADD THIS
    console.log('🔥 selectedAlgorithm:', selectedAlgorithm); // ✅ ADD THIS

    vizSteps = [];

    var algoType = data.algorithm || selectedAlgorithm;

    console.log('🔥 algoType determined as:', algoType); // ✅ ADD THIS
    console.log('🔥 data.steps.length:', data.steps.length); // ✅ ADD THIS

    // Phase 1: Algorithm execution
    for (var i = 0; i < data.steps.length; i++) {
        var st = data.steps[i];

        // ✅ ADD THIS DEBUG (ONLY LOG FIRST FEW)
        if (i < 3) {
            console.log('🔥 Step', i, 'type:', st.type);
        }



        if (algoType === 'dijkstra') {
            // EXISTING DIJKSTRA LOGIC (NO CHANGES)
            if (st.type === 'start') {
                vizSteps.push({
                    action: 'init',
                    logMsg: 'Initializing Dijkstra from source ' + st.source + ' to target ' + st.target,
                    logType: 'info',
                    heapState: st.heap || [],
                    heapAction: st.heap_action || 'init',
                    heapNode: st.heap_node || null
                });
            } else if (st.type === 'visit') {
                vizSteps.push({
                    action: 'visit',
                    vertex: st.vertex,
                    distance: st.distance,
                    logMsg: 'Visiting node <b>' + st.vertex + '</b> (distance: ' + st.distance + ')',
                    logType: 'wave',
                    heapState: st.heap || [],
                    heapAction: st.heap_action || 'extract',
                    heapNode: st.heap_node || null
                });
            } else if (st.type === 'relax') {
                vizSteps.push({
                    action: 'edge',
                    from: st.from,
                    to: st.to,
                    logMsg: 'Relaxing edge ' + st.from + ' → ' + st.to,
                    logType: 'wave',
                    heapState: st.heap || [],
                    heapAction: st.heap_action || 'insert',
                    heapNode: st.heap_node || null
                });
            } else if (st.type === 'found') {
                vizSteps.push({
                    action: 'visit',
                    vertex: st.vertex,
                    distance: st.distance,
                    logMsg: '🎯 Target node <b>' + st.vertex + '</b> reached! (distance: ' + st.distance + ')',
                    logType: 'path',
                    heapState: st.heap || [],
                    heapAction: st.heap_action || 'none',
                    heapNode: st.heap_node || null
                });
            }
        }
        else if (algoType === 'astar') {
            if (st.type === 'start') {
                vizSteps.push({
                    action: 'init',
                    logMsg: 'Initializing A* from node ' + st.source
                        + ' → node ' + st.target,
                    logType: 'info',
                    heapState: st.heap || [],
                    heapAction: st.heap_action || 'init',
                    heapNode: st.heap_node || null
                });
            }
            else if (st.type === 'visit') {
                var ag = st.g !== undefined ? st.g : st.distance;
                var ah = st.h !== undefined ? st.h : 0;
                var af = st.f !== undefined ? st.f : ag;

                vizSteps.push({
                    action: 'visit',
                    vertex: st.vertex,
                    distance: ag,
                    g: ag, h: ah, f: af,
                    logMsg: 'Visiting node <b>' + st.vertex + '</b>'
                        + ' &nbsp;<span class="astar-vals">'
                        + 'g=' + ag + ' h=' + ah + ' f=' + af
                        + '</span>',
                    logType: 'wave',
                    heapState: st.heap || [],
                    heapAction: 'extract',
                    heapNode: st.heap_node || null
                });
            }
            else if (st.type === 'relax') {
                var ag = st.g !== undefined ? st.g : st.new_dist;
                var ah = st.h !== undefined ? st.h : 0;
                var af = st.f !== undefined ? st.f : ag;

                vizSteps.push({
                    action: 'edge',
                    from: st.from,
                    to: st.to,
                    g: ag, h: ah, f: af,
                    logMsg: 'Relaxing ' + st.from + ' → ' + st.to
                        + ' (w=' + st.weight + ')'
                        + ' &nbsp;<span class="astar-vals">'
                        + 'g=' + ag + ' h=' + ah + ' f=' + af
                        + '</span>',
                    logType: 'wave',
                    heapState: st.heap || [],
                    heapAction: 'insert',
                    heapNode: st.heap_node || null
                });
            }
            else if (st.type === 'found') {
                var ag = st.g !== undefined ? st.g : st.distance;
                var ah = st.h !== undefined ? st.h : 0;
                var af = st.f !== undefined ? st.f : ag;

                vizSteps.push({
                    action: 'visit',
                    vertex: st.vertex,
                    distance: ag,
                    g: ag, h: ah, f: af,
                    logMsg: '🎯 Target <b>' + st.vertex + '</b> reached!'
                        + ' &nbsp;<span class="astar-vals">'
                        + 'g=' + ag + ' h=' + ah + ' f=' + af
                        + '</span>',
                    logType: 'path',
                    heapState: st.heap || [],
                    heapAction: 'none',
                    heapNode: null
                });
            }
            // 'path' type handled by Phase 2 block below
        }
        else if (algoType === 'bellman_ford') {
            // ✅ BELLMAN-FORD LOGIC (SAME AS FIND RIDERS)
            if (st.type === 'start') {
                vizSteps.push({
                    action: 'init',
                    logMsg: st.message || 'Initializing Bellman-Ford',
                    logType: 'info',
                    iteration: st.iteration,
                    distances: st.distances
                });
            }
            else if (st.type === 'iteration_start') {
                vizSteps.push({
                    action: 'iteration_start',
                    logMsg: st.message || ('Iteration ' + st.iteration + ' start'),
                    logType: 'wave',
                    iteration: st.iteration,
                    distances: st.distances
                });
            }
            // ✅ COMPARISON STEP
            else if (st.type === 'compare') {
                vizSteps.push({
                    action: 'compare',
                    from: st.from,
                    to: st.to,
                    weight: st.weight,
                    current_dist: st.current_dist,
                    potential_dist: st.potential_dist,
                    dist_from: st.dist_from,
                    will_update: st.will_update,
                    logMsg: 'Checking edge ' + st.from + ' → ' + st.to + ': ' +
                        (st.current_dist === INF ? '∞' : st.current_dist) + ' vs ' +
                        (st.potential_dist === INF ? '∞' : st.potential_dist) +
                        (st.will_update ? ' <span style="color:#27ae60;">✓ will update</span>' : ' <span style="color:#999;">no change</span>'),
                    logType: st.will_update ? 'wave' : 'info',
                    iteration: st.iteration,
                    distances: st.distances
                });
            }
            // ✅ RELAXATION STEP
            else if (st.type === 'relax') {
                vizSteps.push({
                    action: 'relax',
                    from: st.from,
                    to: st.to,
                    logMsg: '&nbsp;&nbsp;✓ Updated: ' + st.from + ' → ' + st.to + ' = ' + st.new_dist,
                    logType: 'ride',
                    iteration: st.iteration,
                    weight: st.weight,
                    old_dist: st.old_dist,
                    new_dist: st.new_dist,
                    updated: st.updated,
                    distances: st.distances
                });
            }
            else if (st.type === 'iteration_end' || st.type === 'early_stop') {
                vizSteps.push({
                    action: st.type,
                    logMsg: st.message || (st.type + ' event'),
                    logType: 'info',
                    iteration: st.iteration,
                    updated: st.updated,
                    distances: st.distances
                });
            }
            else if (st.type === 'negative_cycle') {
                vizSteps.push({
                    action: 'negative_cycle',
                    logMsg: st.message,
                    logType: 'err',
                    iteration: st.iteration,
                    distances: st.distances
                });
            }
            else if (st.type === 'path') {
                vizSteps.push({
                    action: 'pathStart',
                    logMsg: st.message,
                    logType: 'path',
                    path: st.path,
                    total: st.total,
                    distances: st.distances
                });
            }
            else if (st.type === 'complete') {
                vizSteps.push({
                    action: 'complete',
                    logMsg: st.message || 'Bellman-Ford complete',
                    logType: 'info',
                    iteration: st.iteration,
                    distances: st.distances
                });
            }
        }

        else if (algoType === 'floyd_warshall') {
            // Floyd-Warshall steps processed directly from outer loop variable st
            if (st.type === 'fw_init' || st.type === 'start') {
                vizSteps.push({
                    action: 'init',
                    logMsg: st.message || 'Initializing Floyd-Warshall distance matrix',
                    logType: 'info',
                    matrix: st.matrix,
                    vertex_map: st.vertex_map
                });
            }
            else if (st.type === 'fw_phase_start' || st.type === 'phase_start') {
                vizSteps.push({
                    action: 'phase_start',
                    logMsg: st.message,
                    logType: 'wave',
                    k: st.k,
                    k_vertex: st.k_vertex,
                    k_label: st.k_label,
                    matrix: st.matrix,
                    vertex_map: st.vertex_map
                });
            }
            else if (st.type === 'fw_update' || st.type === 'update') {
                vizSteps.push({
                    action: 'update',
                    logMsg: st.message,
                    logType: 'wave',
                    i: st.i,
                    j: st.j,
                    k: st.k,
                    i_vertex: st.i_vertex,
                    j_vertex: st.j_vertex,
                    k_vertex: st.k_vertex,
                    i_label: st.i_label,
                    j_label: st.j_label,
                    k_label: st.k_label,
                    old_dist: st.old_dist,
                    new_dist: st.new_dist,
                    matrix: st.matrix,
                    vertex_map: st.vertex_map
                });
            }
            else if (st.type === 'fw_phase_end' || st.type === 'phase_end') {
                vizSteps.push({
                    action: 'phase_end',
                    logMsg: st.message,
                    logType: 'info',
                    k: st.k,
                    k_vertex: st.k_vertex,
                    matrix: st.matrix,
                    vertex_map: st.vertex_map
                });
            }
            else if (st.type === 'fw_path' || st.type === 'path') {
                vizSteps.push({
                    action: 'pathStart',
                    logMsg: st.message,
                    logType: 'path',
                    path: st.path,
                    total: st.total,
                    matrix: st.matrix,
                    vertex_map: st.vertex_map
                });
            }
            else if (st.type === 'fw_complete' || st.type === 'complete') {
                vizSteps.push({
                    action: 'complete',
                    logMsg: st.message || 'Floyd-Warshall complete',
                    logType: 'info',
                    matrix: st.matrix,
                    vertex_map: st.vertex_map
                });
            }
        }

    }

    if (algoType === 'floyd_warshall' && data.matrix && data.vertex_map) {
        finalFloydWarshallMatrix = data.matrix;
        finalFloydWarshallVertexMap = data.vertex_map;
    }

    // Phase 2: Path highlighting
    // Phase 2: Path highlighting
    if (algoType === 'dijkstra' || algoType === 'bellman_ford' || algoType === 'floyd_warshall' || algoType === 'astar') {
        var pp = data.path || [];
        if (pp.length > 1) {
            vizSteps.push({
                action: 'pathStart',
                logMsg: '<b>Phase 2:</b> Highlighting shortest path',
                logType: 'path'
            });

            for (var j = 0; j < pp.length - 1; j++) {
                vizSteps.push({
                    action: 'pathNode',
                    vertex: pp[j],
                    logMsg: 'Path node: ' + pp[j],
                    logType: 'path'
                });
                vizSteps.push({
                    action: 'pathEdge',
                    from: pp[j],
                    to: pp[j + 1],
                    logMsg: 'Path segment: ' + pp[j] + ' → ' + pp[j + 1],
                    logType: 'path'
                });
            }

            vizSteps.push({
                action: 'pathNode',
                vertex: pp[pp.length - 1],
                logMsg: 'Path node: ' + pp[pp.length - 1],
                logType: 'path'
            });
        }
    }
}

function showShortestPathResults() {
    if (!algorithmData) return;

    var pp = algorithmData.path || [];
    if (pp.length > 1) {
        var td = algorithmData.path_distance !== null ? algorithmData.path_distance : 'N/A';
        document.getElementById('hudDist').style.display = 'block';
        document.getElementById('hudDistVal').textContent = td + ' units';
        logHeader('<b>✓ Complete!</b> Route: ' + pp.join(' → ') + ' | Total distance: ' + td, 'path');
    }

    showDist(algorithmData.distances);
}

/* ═══════════════════════════════════════
   ALGORITHM: BFS
   ═══════════════════════════════════════ */

async function startBFS() {
    if (isPlaying || startN === null) return;

    // Clear previous visualization but keep node selections
    clearVisualizationState();

    // Set new algorithm state
    currentAlgorithm = 'bfs';
    openTab('log');
    disableAlgoBtns(true);

    logHeader('<b>📊 BFS Traversal</b> starting from node ' + startN, 'info');

    try {
        var r = await fetch('/api/bfs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ start: startN })
        });
        algorithmData = await r.json();

        buildBFSSteps(algorithmData);

        preCreateLogEntries();

        currentStepIndex = -1;
        updatePlaybackBtns();
        playAnim();

    } catch (e) {
        logHeader('❌ Error: ' + e, 'err');
        disableAlgoBtns(false);
        updateBtns();
    }
}

function buildBFSSteps(data) {
    vizSteps = [];

    for (var i = 0; i < data.steps.length; i++) {
        var s = data.steps[i];

        if (s.type === 'bfs_visit') {
            vizSteps.push({
                action: 'visit',
                vertex: s.vertex,
                logMsg: 'Visit: <b>' + s.label + '</b> (level ' + s.level + ')',
                logType: 'wave',
                heapState: [],
                heapAction: 'none',
                heapNode: null
            });
        } else if (s.type === 'bfs_enqueue') {
            vizSteps.push({
                action: 'edge',
                from: s.from,
                to: s.to,
                logMsg: 'Enqueue: ' + s.from + ' → ' + s.to,
                logType: 'wave',
                heapState: [],
                heapAction: 'none',
                heapNode: null
            });
        } else if (s.type === 'bfs_done') {
            vizSteps.push({
                action: 'complete',
                order: s.order,
                logMsg: '<b>✓ BFS Complete:</b> ' + s.order.join(' → '),
                logType: 'path',
                heapState: [],
                heapAction: 'none',
                heapNode: null
            });
        }
    }
}

/* ═══════════════════════════════════════
   ALGORITHM: DFS
   ═══════════════════════════════════════ */

async function startDFS() {
    if (isPlaying || startN === null) return;

    // Clear previous visualization but keep node selections
    clearVisualizationState();

    // Set new algorithm state
    currentAlgorithm = 'dfs';
    openTab('log');
    disableAlgoBtns(true);

    logHeader('<b>📊 DFS Traversal</b> starting from node ' + startN, 'info');

    try {
        var r = await fetch('/api/dfs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ start: startN })
        });
        algorithmData = await r.json();

        buildDFSSteps(algorithmData);

        preCreateLogEntries();

        currentStepIndex = -1;
        updatePlaybackBtns();
        playAnim();

    } catch (e) {
        logHeader('❌ Error: ' + e, 'err');
        disableAlgoBtns(false);
        updateBtns();
    }
}

function buildDFSSteps(data) {
    vizSteps = [];

    for (var i = 0; i < data.steps.length; i++) {
        var s = data.steps[i];

        if (s.type === 'dfs_visit') {
            vizSteps.push({
                action: 'visit',
                vertex: s.vertex,
                logMsg: 'Visit: <b>' + s.label + '</b>',
                logType: 'wave',
                heapState: [],
                heapAction: 'none',
                heapNode: null
            });
        } else if (s.type === 'dfs_push') {
            vizSteps.push({
                action: 'edge',
                from: s.from,
                to: s.to,
                logMsg: 'Push: ' + s.from + ' → ' + s.to,
                logType: 'wave',
                heapState: [],
                heapAction: 'none',
                heapNode: null
            });
        } else if (s.type === 'dfs_done') {
            vizSteps.push({
                action: 'complete',
                order: s.order,
                logMsg: '<b>✓ DFS Complete:</b> ' + s.order.join(' → '),
                logType: 'path',
                heapState: [],
                heapAction: 'none',
                heapNode: null
            });
        }
    }
}

/* ═══════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════ */

function showDist(dists) {
    if (!dists) return;
    var h = '<table class="dt"><tr><th>Node</th><th>Label</th><th>Distance</th><th>Previous</th></tr>';
    for (var i = 0; i < dists.length; i++) {
        var d = dists[i];
        h += '<tr class="' + (d.visited ? 'dn' : '') + '"><td><b>' + d.vertex + '</b></td><td>' + d.label + '</td><td><b>' + (d.distance === INF ? '∞' : d.distance) + '</b></td><td>' + (d.predecessor === -1 ? '—' : d.predecessor) + '</td></tr>';
    }
    h += '</table>';
    document.getElementById('distBox').innerHTML = h;
}

function renderHash(d) {
    if (!d || !d.entries) return;
    var h = '<div class="hash-title">Hash Table — Size: ' + d.stats.size + ' | Count: ' + d.stats.count + ' | Load: ' + d.stats.load + '</div>';
    for (var i = 0; i < d.entries.length; i++) {
        var b = d.entries[i];
        h += '<div class="hrow"><span class="hi">' + b.bucket + '</span><div class="hs">';
        if (b.chain.length === 0) {
            h += '<span style="color:#bdc3c7;">empty</span>';
        } else {
            for (var j = 0; j < b.chain.length; j++) {
                if (j > 0) h += '<span class="ha">→</span>';
                h += '<span class="hc">' + b.chain[j].key + '</span>';
            }
        }
        h += '</div></div>';
    }
    document.getElementById('hashBox').innerHTML = h;
}

async function resetAll() {
    stopPlayback();
    startN = null;
    endN = null;
    foundRiderLocs = [];
    vizSteps = [];
    currentStepIndex = -1;
    algorithmData = null;
    currentAlgorithm = null;
    animationDone = false;
    heapHistory = [];
    processedNodes = [];
    bellmanFordIterations = [];  // NEW
    floydWarshallMatrix = null;   // NEW
    floydWarshallVertexMap = null; // NEW
    finalFloydWarshallMatrix = null;      // ✅ ADD THIS
    finalFloydWarshallVertexMap = null;

    // NEW: Reset algorithm selector to default
    selectedAlgorithm = 'dijkstra';
    document.getElementById('algoSelect').value = 'dijkstra';
    document.getElementById('hudAlgoVal').textContent = 'Dijkstra';

    document.getElementById('hudStart').innerHTML = '<span class="empty">Click a node</span>';
    document.getElementById('hudEnd').innerHTML = '<span class="empty">Click a node</span>';
    document.getElementById('hudRiders').style.display = 'none';
    document.getElementById('hudDist').style.display = 'none';
    clearLog();
    document.getElementById('ridesBox').innerHTML = '';
    document.getElementById('distBox').innerHTML = '';
    clearHeapDisplay();

    // Reset visualization button state
    vizPanelActive = false;
    document.getElementById('btnViz').classList.remove('active');

    try {
        await fetch('/api/reset');
        await loadGraph();
        await loadRiders();
        await loadHash();
    } catch (e) { }

    updateBtns();
    updatePlaybackBtns();
}               