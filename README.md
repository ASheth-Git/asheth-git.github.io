# Alpesh Sheth, PhD

Postdoctoral Research Associate, INMA (CSIC – Universidad de Zaragoza) · Lead Developer, [SQUAD](https://ml-qsim-squad.github.io)

[alpeshsheth.phy@gmail.com](mailto:alpeshsheth.phy@gmail.com) · [asheth-git.github.io](https://asheth-git.github.io) · [LinkedIn](https://www.linkedin.com/in/alpesh-sheth/) · [Google Scholar](https://scholar.google.com/citations?user=TpDyu0AAAAAJ)

Computational condensed-matter physicist developing neural-network variational methods for quantum lattice models and effective orbital-resolved models of correlated materials. Lead developer of SQUAD (Scalable QUantum Ansätze with Deep learning), a neural-network quantum-state software project within Machine Learning for Quantum Simulations with Rydberg Atoms (ML-QSIM) at the Instituto de Nanociencia y Materiales de Aragón (INMA). Doctoral research at the Université de Bordeaux developed an effective orbital-resolved model of the infinite-layer nickelates, in which the hybridisation of Ni 3*d*<sub>*z*²</sub> and rare-earth 5*d*<sub>*z*²</sub> states adds a tunable Fermi-surface pocket.

## This repository

The source of [asheth-git.github.io](https://asheth-git.github.io):

| File | Content |
|---|---|
| `index.html` | Home page: research, publications, curriculum vitae, contact |
| `simulations.html`, `simulations.js` | Six simulations, each with a reference for comparison |
| `portfolio.html`, `quantum-portfolio/app.js` | Portfolio selection with sector limits (Simulation 4 for ten stocks), with illustrative data |
| `main.js`, `plot.js`, `style.css` | Shared script, plotting layer and stylesheet |
| `cv.tex` → `Alpesh_Sheth_CV.pdf` | Curriculum vitae; build with `xelatex cv.tex` (run twice) |

## Research positions

**Postdoctoral Research Associate** · Instituto de Nanociencia y Materiales de Aragón (INMA), CSIC – Universidad de Zaragoza, Spain; Theory, Modelling and Simulation group (ATMOS) · 2026 – present

- Lead the development of [SQUAD](https://ml-qsim-squad.github.io), a neural-network quantum-state software project within ML-QSIM.
- Develop symmetry-aware neural-network wavefunctions for lattice spin and bosonic models, with workflows that record simulation settings and run information.
- Investigate how Monte Carlo sampling statistics affect variational-energy estimates and stochastic optimisation, using exact diagonalisation as a benchmark where system sizes permit.

**Doctoral Researcher** · Laboratoire Ondes et Matière d'Aquitaine (LOMA), CNRS – Université de Bordeaux, France · Dec 2021 – Nov 2025

- Developed an orbital-resolved modelling framework and an effective two-orbital model for the layered nickelates *R*NiO₂, using parameters informed by published density functional theory (DFT) calculations.
- Investigated the emergence and tunability of an additional Fermi-surface pocket, which arises from the hybridisation of Ni 3*d*<sub>*z*²</sub> and rare-earth 5*d*<sub>*z*²</sub> states.
- Calculated the bare Lindhard susceptibility to identify candidate wavevectors for charge- or spin-ordering tendencies, and traced how they shift as parameters associated with doping and pressure are varied.
- Developed and optimised simulation codes in Python and Fortran, with automated workflows on high-performance computing (HPC) clusters.

**Data Science Research Intern** · Uresearcher, Berlin, Germany · Jun 2022 – Nov 2022

- Automated data retrieval from public application programming interfaces (APIs), replacing manual pre-processing.
- Applied machine-learning methods to predict active compounds in drug-design datasets, and screened open molecular databases for candidate molecules.

**Research Fellow** · The Maharaja Sayajirao University of Baroda, Vadodara, India · Apr 2020 – Nov 2021

- Investigated boron-based nanomaterials for potential radiation-shielding applications using DFT and molecular-dynamics simulations.
- Designed modular HPC workflows that processed more than twenty structural parameter sets.

**Research Intern** · Physical Research Laboratory, Ahmedabad, India · Jun 2018 – Nov 2021

- Computed the non-linear alternating-current admittance of materials.
- Analysed electronic transport with the Kubo formalism and second-order perturbation theory.
- Investigated the critical size of superconducting nanoparticles for magnetic sensing.

## Education

- **PhD in Materials Science**, Université de Bordeaux, 2021 – 2025. Thesis: *Theoretical modelling of infinite-layer nickelates* ([HAL](https://theses.hal.science/tel-05502836)). Supervisor: S. Burdin. Defended on 4 November 2025.
- **MSc in Condensed Matter Physics**, The Maharaja Sayajirao University of Baroda, 2018 – 2020.
- **BSc in Physics**, The Maharaja Sayajirao University of Baroda, 2015 – 2018.

## Publications

1. **A. Sheth**, C. Lacroix and S. Burdin, *Emergence and tunability of Fermi-pocket and electronic instabilities in layered Nickelates*, J. Phys.: Condens. Matter **37**, 125703 (2025). [doi:10.1088/1361-648X/ada908](https://doi.org/10.1088/1361-648X/ada908) · [arXiv:2407.16042](https://arxiv.org/abs/2407.16042)
2. **A. Sheth**, *Theoretical modelling of infinite-layer nickelates*, doctoral thesis, Université de Bordeaux (2025). [HAL: tel-05502836](https://theses.hal.science/tel-05502836)
3. B. Devanarayanan, A. Sharma, **A. Sheth** et al., *Background for the Self Consistent Renormalisation (SCR) Theory*, [arXiv:2108.12683](https://arxiv.org/abs/2108.12683) (2021).

## Talks

- Invited talk: *Modelling oxygen and rare-earth atomic impurities in nickelates*, WE-Heraeus Workshop on New Frontiers in Emergent Materials, International Institute of Physics (IIP), Natal, Brazil (2023). [Recording](https://www.youtube.com/live/tUv6uxbzKBw)
- Contributed talk: *Twisted graphene–hexagonal boron nitride heterostructures from density functional theory*, International e-Conference on Advanced Functional Materials and Optoelectronic Devices (ICAFMOD), online (2020).

## Skills

- **Programming:** Python, C++, Fortran, Julia, Bash, MATLAB and LaTeX
- **Many-body and response methods:** variational Monte Carlo, exact diagonalisation, dynamical mean-field theory, Green's-function methods, tensor-network methods, perturbation theory and the Kubo formalism; TRIQS
- **Electronic-structure calculations and atomistic simulation:** VASP, Quantum ESPRESSO and CP2K; LAMMPS
- **Machine learning and data analysis:** neural-network quantum states, predictive modelling, statistical analysis and data pipelines
- **Computing:** HPC (Slurm, OpenMP, MPI), GPU computing, Git and workflow automation
