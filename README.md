# Nozzle Flow Simulator (Quasi-1D Isentropic)

A browser-based nozzle flow simulator for visualizing **compressible gas dynamics** in converging and converging–diverging nozzles.
The project combines **fundamental gas-dynamics theory** with **real-time visualization**, inspired by CFD post-processing but implemented using only **HTML, CSS, and vanilla JavaScript**.

This tool is designed for **mechanical engineering students**, **aerodynamics learners**, and **research-oriented exploration** of isentropic nozzle flow.

---

## Overview

This simulator models **quasi-one-dimensional isentropic flow** through a nozzle using classical gas-dynamics relations.
It supports both **subsonic and supersonic regimes**, including **choked flow detection**, and visualizes results dynamically.

The goal is not brute-force CFD, but **clarity of physics**.

---

## Features

### Gas Properties

* Specific heat ratio (γ)
* Gas constant (R)

### Stagnation Conditions

* Stagnation temperature T₀
* Stagnation pressure p₀

### Nozzle Geometry

* Converging nozzle
* Converging–diverging nozzle
* Inlet, throat, and exit diameters
* Total nozzle length
* Adjustable throat position (for CD nozzle)

### Flow Control

* Optional back pressure p_b
* Automatic choking detection
* User-selectable flow branch (subsonic or supersonic)

---

## Outputs

### Visual Simulation

* Nozzle geometry rendered on canvas
* Particle-based velocity visualization
* Color-mapped velocity field
  Blue → low velocity
  Red → high velocity
* Throat location highlighted dynamically

### Numerical Results

* Mach number distribution
* Velocity distribution
* Static pressure distribution
* Static temperature distribution
* Tabulated values along nozzle length

### Interactive Plots

* Mach vs axial position
* Velocity vs axial position
* Pressure vs axial position
* Temperature vs axial position

All plots are rendered using **custom canvas logic**, without external plotting libraries.

---

## Theory Implemented

The solver is based on standard **isentropic flow relations**:

* Stagnation–static relations
* Area–Mach number relation
* Critical pressure ratio for choking
* Quasi-1D continuity and energy equations

A built-in **Theory & Formulas** panel explains the governing equations directly inside the simulator.

---

## File Structure

```
├── index.html     # UI layout and structure
├── style.css      # Styling and responsive design
├── script.js      # Physics engine, solver, and visualization
└── README.md
```

---

## Design Philosophy

* Physics first, visuals second
* No black-box solvers
* No external JavaScript libraries
* Educational clarity over numerical brute force

This project sits between:

* textbook gas dynamics
* and full CFD solvers like ANSYS Fluent

It is meant to **teach intuition**, not replace CFD.

---

## Limitations

* Assumes ideal gas
* Isentropic flow only (no shocks, friction, or heat loss)
* Quasi-1D approximation
* Not suitable for design validation

---

## Possible Extensions

* Normal shock modeling in CD nozzle
* Real-gas effects
* Export data as CSV
* Mach contour visualization
* Comparison with CFD results
* Python or MATLAB backend coupling

---

## License

This project is open for academic and educational use.
Attribution is appreciated if used in coursework, tutorials, or research demonstrations.

---

## Author

Developed by Arafat Hossain, a mechanical engineering student with a focus on
gas dynamics, numerical methods, and engineering visualization.


লিখে দিতে পারি।
