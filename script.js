/**
 * Jet Flow Simulator Logic
 * Physics: Quasi-1D Isentropic Flow
 * Visualization: HTML5 Canvas (No External Libs)
 */

// --- Global State ---
let globalData = {
    xArr: [], rArr: [], VArr: [], MArr: [], pArr: [], TArr: [],
    L: 0, vMin: 0, vMax: 0,
    isChoked: false
};
let animationId = null;
let particles = [];
const NUM_PARTICLES = 1500; 

// --- Initialization ---
window.onload = function() {
    // Setup Modal
    const modal = document.getElementById("theoryModal");
    document.getElementById("theoryBtn").onclick = () => modal.style.display = "block";
    document.querySelector(".close-btn").onclick = () => modal.style.display = "none";
    window.onclick = (e) => { if(e.target == modal) modal.style.display = "none"; };

    // Setup UI Logic
    document.getElementById('nozzleType').addEventListener('change', function() {
        const isCD = this.value === 'CD';
        document.getElementById('exit_grp').style.display = isCD ? 'block' : 'none';
        document.getElementById('th_pos_grp').style.display = isCD ? 'block' : 'none';
    });

    document.getElementById('runBtn').addEventListener('click', calculateFlow);

    // Initial Run
    calculateFlow();
};

// --- Physics Engine ---
function calculateFlow() {
    // 1. Retrieve & Parse Inputs
    const gamma = parseFloat(document.getElementById('gamma').value) || 1.4;
    const R = parseFloat(document.getElementById('R').value) || 287;
    const T0 = parseFloat(document.getElementById('T0').value) || 300;
    const p0_kPa = parseFloat(document.getElementById('p0').value) || 500;
    const p0 = p0_kPa * 1000; // Pa

    const type = document.getElementById('nozzleType').value;
    const dIn = parseFloat(document.getElementById('d_inlet').value) / 1000;
    const dTh = parseFloat(document.getElementById('d_throat').value) / 1000;
    const L = parseFloat(document.getElementById('length').value) / 1000;
    
    // For C-D only
    const dEx = (type === 'CD') ? parseFloat(document.getElementById('d_exit').value) / 1000 : dTh;
    const thPerc = (type === 'CD') ? parseFloat(document.getElementById('throat_pos').value) / 100 : 1.0;
    
    // Back Pressure Logic
    const pbInput = document.getElementById('pb').value;
    const pb = pbInput ? parseFloat(pbInput) * 1000 : null; // Pa or null
    
    const userRegime = document.getElementById('regime').value; // supersonic or subsonic choice

    // 2. Critical Pressure (for Choking Check)
    // p* / p0 = (2 / (g+1))^(g/(g-1))
    const critRatio = Math.pow(2 / (gamma + 1), gamma / (gamma - 1));
    const pStar = p0 * critRatio;

    // Determine Choking Status
    let isChoked = false;
    let statusText = "";
    
    if (pb === null) {
        // Assume ideal operation (Choked) if pb not specified
        isChoked = true;
        statusText = "Assumed Choked (pb not set)";
    } else {
        if (pb <= pStar) {
            isChoked = true;
            statusText = "Choked (p_b ≤ p*)";
        } else {
            isChoked = false;
            statusText = "Unchoked (p_b > p*)";
        }
    }

    // 3. Determine Effective A* (A_star_flow)
    // If choked, A* = A_throat (geometric). 
    // If unchoked, A* is virtual (smaller than geometric throat).
    // We calculate M_exit based on pressure ratio for unchoked, then back-calculate A*.
    
    let A_geom_throat = Math.PI * (dTh/2)**2;
    let A_flow_star = A_geom_throat; // Default for choked

    if (!isChoked) {
        // Calculate M_exit from isentropic relation: p_b / p0 = (1 + ...)^...
        // T0/T = (p0/p)^((g-1)/g)
        // M^2 = 2/(g-1) * [ (p0/p)^((g-1)/g) - 1 ]
        // Safety: if pb > p0, flow is reversed or static. Clamp M=0.
        let pr = p0 / pb;
        if (pr > 1.0) {
            let term = Math.pow(pr, (gamma - 1) / gamma) - 1;
            let M_exit_calc = Math.sqrt((2 / (gamma - 1)) * term);
            
            // Now find Area ratio for this Mach
            let AR_exit = getAreaRatio(M_exit_calc, gamma);
            // Since A_exit / A*_flow = AR_exit
            // A*_flow = A_exit / AR_exit
            // We need A_exit geometry
            let A_exit_geom = Math.PI * (dEx/2)**2;
            if(type === 'C') A_exit_geom = A_geom_throat; // For converging, exit is throat
            
            A_flow_star = A_exit_geom / AR_exit;
        } else {
            A_flow_star = Infinity; // No flow
        }
    }

    // 4. Discretize and Solve along x
    const N = 100;
    let xArr = [], rArr = [], VArr = [], MArr = [], pArr = [], TArr = [];
    
    // Define Geometric Throat X location
    let xThGeom = (type === 'CD') ? thPerc * L : L;

    let minA_Found = Infinity;
    let xTh_Found = 0;

    for (let i = 0; i <= N; i++) {
        let x = (i / N) * L;
        xArr.push(x);

        // --- Geometry Generation ---
        let r;
        if (x <= xThGeom) {
            // Converging part (or whole nozzle)
            // Cosine transition from dIn to dTh
            let rIn = dIn / 2;
            let rTh = dTh / 2;
            let ratio = x / xThGeom; // 0 to 1
            r = rIn + (rTh - rIn) * ((1 - Math.cos(ratio * Math.PI)) / 2);
        } else {
            // Diverging part (CD only)
            let rTh = dTh / 2;
            let rEx = dEx / 2;
            let ratio = (x - xThGeom) / (L - xThGeom); // 0 to 1
            r = rTh + (rEx - rTh) * ((1 - Math.cos(ratio * Math.PI)) / 2);
        }
        rArr.push(r);

        let A = Math.PI * r * r;
        
        // Track Minimum Area location dynamically
        if(A < minA_Found) {
            minA_Found = A;
            xTh_Found = x;
        }

        // --- Physics Solver ---
        let M = 0;
        let V = 0, P = p0, T = T0; // Default static

        if (A_flow_star !== Infinity) {
            let AR = A / A_flow_star;
            if (AR < 1.0) AR = 1.00001; // Clamp

            // Regime Logic
            // If Unchoked: Always Subsonic.
            // If Choked:
            //    Upstream of geometric throat: Subsonic
            //    Downstream: Supersonic IF type is CD AND user selected supersonic.
            
            let mode = 'sub';
            if (isChoked) {
                if (x > xThGeom && type === 'CD' && userRegime === 'supersonic') {
                    mode = 'sup';
                }
            }
            
            M = solveMachIso(AR, gamma, mode);
            
            // Isentropic Relations
            let tempRatio = 1 / (1 + 0.5 * (gamma - 1) * M * M);
            T = T0 * tempRatio;
            P = p0 * Math.pow(tempRatio, gamma / (gamma - 1));
            let a = Math.sqrt(gamma * R * T);
            V = M * a;
        }

        MArr.push(M);
        VArr.push(V);
        pArr.push(P);
        TArr.push(T);
    }

    // 5. Post-Calculation Updates
    globalData = { 
        xArr, rArr, VArr, L, 
        vMin: Math.min(...VArr), 
        vMax: Math.max(...VArr),
        isChoked 
    };

    // UI Updates
    document.getElementById('status-choke').innerText = statusText;
    document.getElementById('status-choke').style.color = isChoked ? "#c0392b" : "#27ae60";
    document.getElementById('status-throat').innerText = `Throat @ ${(xTh_Found*1000).toFixed(1)} mm`;
    document.getElementById('status-mach').innerText = `Exit M: ${MArr[N].toFixed(2)}`;

    updateTable(xArr, pArr, TArr, MArr, VArr);
    
    // Draw Custom Plots
    drawPlot('plotMach', xArr, MArr, 'Mach Number', '#e74c3c');
    drawPlot('plotVel', xArr, VArr, 'Velocity (m/s)', '#3498db');
    drawPlot('plotPress', xArr, pArr.map(p=>p/1000), 'Pressure (kPa)', '#27ae60');
    drawPlot('plotTemp', xArr, TArr, 'Temperature (K)', '#f1c40f');

    // Restart Animation
    if (animationId) cancelAnimationFrame(animationId);
    initParticles();
    animate();
}

// --- Helper: Area Ratio Equation ---
function getAreaRatio(M, gamma) {
    if (M <= 0) return Infinity;
    let p1 = 1/M;
    let p2 = (2 + (gamma-1)*M*M) / (gamma+1);
    let p3 = (gamma+1) / (2*(gamma-1));
    return p1 * Math.pow(p2, p3);
}

// --- Helper: Bisection Solver ---
function solveMachIso(areaRatio, gamma, mode) {
    let low = (mode === 'sub') ? 1e-5 : 1.0001;
    let high = (mode === 'sub') ? 1.0 : 20.0;
    
    // Optimization: Pre-check boundaries to avoid infinite loops
    if (mode === 'sub' && areaRatio < 1.0001) return 1.0;
    if (mode === 'sup' && areaRatio < 1.0001) return 1.0;

    for (let i = 0; i < 40; i++) {
        let mid = (low + high) / 2;
        let val = getAreaRatio(mid, gamma);
        let diff = val - areaRatio;
        
        if (Math.abs(diff) < 1e-4) return mid;
        
        if (mode === 'sub') {
            // Subsonic: AR decreases as M increases (0 -> 1)
            if (val > areaRatio) low = mid; else high = mid;
        } else {
            // Supersonic: AR increases as M increases (1 -> inf)
            if (val > areaRatio) high = mid; else low = mid;
        }
    }
    return (low + high) / 2;
}

// --- Visualization: Particle System ---
function initParticles() {
    particles = [];
    for(let i=0; i<NUM_PARTICLES; i++) {
        particles.push({
            x: Math.random() * globalData.L,
            yRel: (Math.random() - 0.5) * 1.8,
            speedFactor: Math.random() * 0.4 + 0.8
        });
    }
}

function animate() {
    const c = document.getElementById('nozzleCanvas');
    const ctx = c.getContext('2d');
    
    // Auto-resize
    if(c.width !== c.parentElement.clientWidth || c.height !== c.parentElement.clientHeight){
        c.width = c.parentElement.clientWidth;
        c.height = c.parentElement.clientHeight;
    }

    // Fade effect for trails
    ctx.fillStyle = 'rgba(0, 0, 0, 0.15)'; 
    ctx.fillRect(0, 0, c.width, c.height);

    const { xArr, rArr, VArr, L, vMax } = globalData;
    const maxR = Math.max(...rArr);
    
    const scaleX = c.width / L;
    const scaleY = (c.height * 0.8) / (2 * maxR);
    const centerY = c.height / 2;

    // Draw Walls
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for(let i=0; i<xArr.length; i++){
        let x = xArr[i] * scaleX;
        let y = centerY - rArr[i] * scaleY;
        i===0 ? ctx.moveTo(x,y) : ctx.lineTo(x,y);
    }
    ctx.stroke();
    ctx.beginPath();
    for(let i=0; i<xArr.length; i++){
        let x = xArr[i] * scaleX;
        let y = centerY + rArr[i] * scaleY;
        i===0 ? ctx.moveTo(x,y) : ctx.lineTo(x,y);
    }
    ctx.stroke();

    // Draw Throat Line (Dotted)
    // Find index of min radius
    let minR = Infinity; let idxTh = 0;
    for(let i=0; i<rArr.length; i++){ if(rArr[i] < minR) { minR = rArr[i]; idxTh = i; } }
    ctx.strokeStyle = 'rgba(255, 255, 0, 0.5)';
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(xArr[idxTh]*scaleX, centerY - rArr[idxTh]*scaleY);
    ctx.lineTo(xArr[idxTh]*scaleX, centerY + rArr[idxTh]*scaleY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Update & Draw Particles
    ctx.globalCompositeOperation = 'lighter';
    const dt = 0.000016; // Time Step constant
    const N = xArr.length - 1;

    for (let p of particles) {
        // Interpolate velocity
        let idx = Math.floor((p.x / L) * N);
        if(idx > N) idx = N;
        if(idx < 0) idx = 0;
        
        let v = VArr[idx];
        let r = rArr[idx];
        
        // Update Position
        let dx = v * dt * p.speedFactor;
        let prevX = p.x;
        p.x += dx;

        // Draw
        let normV = (vMax > 0) ? (v / vMax) : 0;
        let hue = 240 - (normV * 240); // Blue to Red
        let light = 50 + (normV * 0); // Brighter if faster

        let px = p.x * scaleX;
        let py = centerY + (p.yRel * r * scaleY);
        let ppx = prevX * scaleX;
        // Previous radius approx same
        let ppy = centerY + (p.yRel * r * scaleY); 

        ctx.strokeStyle = `hsl(${hue}, 100%, ${light}%)`;
        ctx.lineWidth = 1 + normV * 2;
        ctx.beginPath();
        ctx.moveTo(ppx, ppy);
        ctx.lineTo(px, py);
        ctx.stroke();

        // Reset
        if(p.x >= L) {
            p.x = 0;
            p.yRel = (Math.random() - 0.5) * 1.8;
        }
    }
    ctx.globalCompositeOperation = 'source-over';

    animationId = requestAnimationFrame(animate);
}

// --- Custom Canvas Plotting (No Libraries) ---
function drawPlot(canvasId, xData, yData, label, color) {
    const cvs = document.getElementById(canvasId);
    const ctx = cvs.getContext('2d');
    
    // Resize
    const w = cvs.parentElement.clientWidth;
    const h = cvs.parentElement.clientHeight;
    cvs.width = w; 
    cvs.height = h;

    // Clear
    ctx.clearRect(0, 0, w, h);
    
    // Bounds
    let yMin = Math.min(...yData);
    let yMax = Math.max(...yData);
    // Add margin
    let range = yMax - yMin;
    if(range === 0) range = 1;
    yMin -= range * 0.1;
    yMax += range * 0.1;

    const padL = 40, padR = 10, padT = 20, padB = 20;
    const graphW = w - padL - padR;
    const graphH = h - padT - padB;

    // Draw Axes
    ctx.strokeStyle = '#ccc';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, h - padB); // Y axis
    ctx.lineTo(w - padR, h - padB); // X axis
    ctx.stroke();

    // Draw Data
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    
    for (let i = 0; i < xData.length; i++) {
        let xNorm = xData[i] / globalData.L; // 0 to 1
        let px = padL + xNorm * graphW;
        
        let yNorm = (yData[i] - yMin) / (yMax - yMin);
        let py = (h - padB) - yNorm * graphH;

        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Text Labels
    ctx.fillStyle = '#555';
    ctx.font = '10px Arial';
    ctx.textAlign = 'right';
    ctx.fillText(yMax.toFixed(1), padL - 5, padT + 5);
    ctx.fillText(yMin.toFixed(1), padL - 5, h - padB);
    
    ctx.textAlign = 'left';
    ctx.fillText(label, padL + 5, padT + 10);
}

// --- Table Update ---
function updateTable(x, p, T, M, V) {
    const tbody = document.getElementById('tableBody');
    tbody.innerHTML = '';
    
    // Sample 10-15 rows
    const step = Math.floor(x.length / 15) || 1;
    
    for(let i=0; i<x.length; i+=step) {
        if(i >= x.length) break;
        let row = `<tr>
            <td>${(x[i]*1000).toFixed(0)}</td>
            <td>${(p[i]/1000).toFixed(1)}</td>
            <td>${T[i].toFixed(0)}</td>
            <td>${M[i].toFixed(2)}</td>
            <td>${V[i].toFixed(0)}</td>
        </tr>`;
        tbody.innerHTML += row;
    }
}