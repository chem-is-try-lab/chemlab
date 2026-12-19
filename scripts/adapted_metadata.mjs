/**
 * Curated native context, data tables, and exact diagram-only crop specs
 * for the 157 verified `adapted` HKDSE questions (Paper 1B & Paper 2).
 *
 * Guarantee:
 * - Self-contained text items have figures: [] (ZERO image displayed).
 * - Data/table questions render crisp native HTML tables/context cards.
 * - Visual questions show ONLY the tightly cropped diagram/structure/graph/spectrum
 *   (no printed question wording, no question numbers, no margins, no neighbors).
 */

export const ADAPTED_CROP_SPECS = [
  { dst: 'fig_2012_1b_02_monomer.png', src: '2012-1B-15.jpg', x: 0.39, y: 0.195, w: 0.19, h: 0.076 },
  { dst: 'fig_2012_1b_03_lemon_cells.png', src: '2012-1B-16.jpg', x: 0.11, y: 0.106, w: 0.79, h: 0.246 },
  { dst: 'fig_2012_1b_07_setup.png', src: '2012-1B-20.jpg', x: 0.14, y: 0.138, w: 0.68, h: 0.335 },
  { dst: 'fig_2012_1b_09_rust_nails.png', src: '2012-1B-24.jpg', x: 0.125, y: 0.118, w: 0.75, h: 0.175 },
  { dst: 'fig_2012_1b_11_h2_rate.png', src: '2012-1B-25.jpg', x: 0.24, y: 0.205, w: 0.45, h: 0.214 },
  { dst: 'fig_2012_1b_12_cinnam.png', src: '2012-1B-26.jpg', x: 0.39, y: 0.124, w: 0.22, h: 0.068 },
  { dst: 'fig_2012_1b_14_oil_fat.png', src: '2012-1B-29.jpg', x: 0.21, y: 0.110, w: 0.56, h: 0.165 },
  { dst: 'fig_2012_2_02_kevlar_nylon.png', src: '2012-2-4.jpg', x: 0.19, y: 0.178, w: 0.70, h: 0.135 },
  { dst: 'fig_2012_2_02_monomer_a.png', src: '2012-2-4.jpg', x: 0.24, y: 0.440, w: 0.45, h: 0.162 },
  { dst: 'fig_2012_2_02_rubber.png', src: '2012-2-5.jpg', x: 0.36, y: 0.122, w: 0.23, h: 0.070 },
  { dst: 'fig_2012_2_03_mass_spec.png', src: '2012-2-6.jpg', x: 0.22, y: 0.448, w: 0.50, h: 0.278 },
  { dst: 'fig_2016_2_03_polymers.png', src: '2016-2-6.jpg', x: 0.21, y: 0.312, w: 0.69, h: 0.130 },
  { dst: 'fig_2019_1b_11_mass_graph.png', src: '2019-1B-26.jpg', x: 0.14, y: 0.575, w: 0.74, h: 0.316 },
  { dst: 'fig_2019_2_02_polymers_xyz.png', src: '2019-2-5.jpg', x: 0.185, y: 0.095, w: 0.68, h: 0.470 },
  { dst: 'fig_2020_1b_01_box.png', src: '2020-1B-14.jpg', x: 0.16, y: 0.632, w: 0.68, h: 0.194 },
  { dst: 'fig_2020_1b_02_precip_graph.png', src: '2020-1B-16.jpg', x: 0.165, y: 0.165, w: 0.65, h: 0.264 },
  { dst: 'fig_2024_1b_03_cell.png', src: '2024-1B-14.jpg', x: 0.22, y: 0.140, w: 0.60, h: 0.235 },
  { dst: 'fig_pp_2_01_reichstein.png', src: 'PP-2-2.jpg', x: 0.195, y: 0.195, w: 0.70, h: 0.275 },
  { dst: 'fig_sp_2_03_ir.png', src: 'SP-2-6.jpg', x: 0.11, y: 0.200, w: 0.76, h: 0.285 },
  { dst: 'fig_sp_2_03_ms.png', src: 'SP-2-6.jpg', x: 0.11, y: 0.500, w: 0.76, h: 0.352 }
];

// Default is pure text (context: null, table: null, figures: []).
// Only questions that genuinely need context, a table, or a diagram specify them here.
export const ADAPTED_METADATA = {
  // 2012-1B-Q1: Neon isotopes
  '2012-1B-01(b)': {
    context: 'Neon occurs naturally in three isotopes with the abundances shown below:',
    table: {
      headers: ['Isotope', 'Abundance (%)'],
      rows: [
        ['²⁰Ne', '90.48'],
        ['²¹Ne', '0.27'],
        ['²²Ne', '9.25']
      ]
    }
  },

  // 2012-1B-Q2: Poly(ethenyl ethanoate)
  '2012-1B-02(b)': {
    context: 'Poly(ethenyl ethanoate) is an addition polymer formed from the monomer ethenyl ethanoate shown below:',
    figures: ['fig_2012_1b_02_monomer.png']
  },
  '2012-1B-02(c)(ii)': {
    context: 'Compare the two esters ethenyl ethanoate (CH₃COOCH=CH₂) and ethyl ethanoate (CH₃COOCH₂CH₃).'
  },

  // 2012-1B-Q3: Lemon cells
  '2012-1B-03(a)': { figures: ['fig_2012_1b_03_lemon_cells.png'] },
  '2012-1B-03(b)': { figures: ['fig_2012_1b_03_lemon_cells.png'] },
  '2012-1B-03(c)(i)': {
    context: 'Metal X is a Group II metal.',
    figures: ['fig_2012_1b_03_lemon_cells.png']
  },
  '2012-1B-03(c)(ii)': { figures: ['fig_2012_1b_03_lemon_cells.png'] },
  '2012-1B-03(d)': { figures: ['fig_2012_1b_03_lemon_cells.png'] },

  // 2012-1B-Q5: Electroplating CuSO₄
  '2012-1B-05(a)': {
    context: 'To prepare 50 dm³ of 0.1 M CuSO₄(aq), a worker dissolved CuSO₄·5H₂O(s) in water and stirred the mixture with an iron rod. The final [Cu²⁺] was lower than 0.1 M.'
  },
  '2012-1B-05(b)(i)': {
    context: 'The worker used the prepared CuSO₄(aq) to electroplate a metallic object with copper using an unreasonably high voltage.'
  },
  '2012-1B-05(b)(ii)': {
    context: 'During copper electroplating from aqueous CuSO₄ at an excessively high voltage, gas bubbles formed at the cathode and the copper coating easily flaked off.'
  },

  // 2012-1B-Q7: Fertiliser titration
  '2012-1B-07(b)': {
    context: 'The experiment uses 50.0 cm³ of 8 M KOH(aq), 3.150 g of fertiliser (NH₄NO₃ + KCl), and HCl(aq).'
  },
  '2012-1B-07(c)': {
    context: 'Ammonia is very soluble in water. The liberated NH₃ gas is absorbed into HCl(aq) through the set-up shown below:',
    figures: ['fig_2012_1b_07_setup.png']
  },
  '2012-1B-07(d)(iii)': {
    context: '3.150 g of fertiliser (containing NH₄NO₃ and KCl only) was heated with excess 8 M KOH(aq). The NH₃ evolved was absorbed in 0.0485 mol of HCl(aq) and made up to 100.00 cm³ (solution S). A 25.00 cm³ portion of S required 41.00 cm³ of 0.100 M NaOH(aq) for complete neutralisation. (Molar mass of NH₄NO₃ = 80.0 g mol⁻¹)'
  },

  // 2012-1B-Q8: KHCO₃ decomposition & Hess's law
  '2012-1B-08(c)(i)': {
    context: 'Reaction (1): KHCO₃(s) + HCl(aq) → KCl(aq) + H₂O(l) + CO₂(g). In a polystyrene cup experiment, 3.39 g of KHCO₃(s) was added to excess HCl(aq). (Cup heat capacity negligible.)',
    table: {
      headers: ['Measurement', 'Value'],
      rows: [
        ['Initial temperature of solution', '25.8 °C'],
        ['Final temperature of solution', '20.2 °C'],
        ['Mass of resulting solution', '27.5 g'],
        ['Specific heat capacity of contents', '4.3 J g⁻¹ K⁻¹'],
        ['Molar mass of KHCO₃', '100.1 g mol⁻¹']
      ]
    }
  },
  '2012-1B-08(c)(ii)': {
    context: 'Reaction (1): KHCO₃(s) + HCl(aq) → KCl(aq) + H₂O(l) + CO₂(g) (ΔH₁ = +19.6 kJ mol⁻¹). Reaction (2): K₂CO₃(s) + 2HCl(aq) → 2KCl(aq) + H₂O(l) + CO₂(g) (ΔH₂ = −49.1 kJ mol⁻¹).'
  },
  '2012-1B-08(d)(i)': {
    context: 'Standard enthalpy changes of formation (ΔH°f, 298) are given below for 2KHCO₃(s) → K₂CO₃(s) + CO₂(g) + H₂O(l):',
    table: {
      headers: ['Compound', 'ΔH°f, 298 / kJ mol⁻¹'],
      rows: [
        ['K₂CO₃(s)', '−1146'],
        ['KHCO₃(s)', '−959'],
        ['CO₂(g)', '−394'],
        ['H₂O(l)', '−286']
      ]
    }
  },
  '2012-1B-08(d)(ii)': {
    context: 'Compare the experimental decomposition enthalpy from calorimetry (polystyrene cup) with the theoretical value from standard enthalpies of formation.'
  },

  // 2012-1B-Q9: Iron nails rusting
  '2012-1B-09(a)': {
    context: 'The gel contains NaCl(aq), potassium hexacyanoferrate(III) (K₃Fe(CN)₆(aq)), and phenolphthalein.'
  },
  '2012-1B-09(b)': {
    context: 'Three iron nails A (bare), B (wrapped with magnesium ribbon), and C (sealed with grease) are placed in NaCl/K₃Fe(CN)₆/phenolphthalein gel:',
    figures: ['fig_2012_1b_09_rust_nails.png']
  },

  // 2012-1B-Q11: Rate of Zn + HCl
  '2012-1B-11(a)': {
    context: '50 cm³ of 2.0 M HCl(aq) was added to 2.0 g of zinc powder. The curve shows the volume of H₂(g) evolved with time:',
    figures: ['fig_2012_1b_11_h2_rate.png']
  },
  '2012-1B-11(b)': {
    context: 'In the reaction with excess zinc powder, 50 cm³ of 2.0 M HCl(aq) is replaced by 50 cm³ of 2.0 M H₂SO₄(aq).'
  },
  '2012-1B-11(c)': {
    context: 'Upon completion of the reaction, all 2.0 g of zinc powder was used up. (Relative atomic mass: Zn = 65.4; molar volume of gas at r.t.p. = 24 dm³ mol⁻¹)'
  },

  // 2012-1B-Q12: Cinnamaldehyde
  '2012-1B-12(a)': {
    context: 'The structure of cinnamaldehyde (C₉H₈O) is shown below:',
    figures: ['fig_2012_1b_12_cinnam.png']
  },
  '2012-1B-12(c)': {
    context: 'Boiling points: cinnamaldehyde = 248 °C, ethyl ethanoate = 77 °C.'
  },
  '2012-1B-12(d)': {
    context: 'Conversion target: C₆H₅–CH=CH–CHO → C₆H₅–CH₂–CH₂–COOH (no more than three steps).'
  },

  // 2012-1B-Q13: FeSCN²⁺ equilibrium
  '2012-1B-13(a)': {
    context: 'Fe³⁺(aq) + SCN⁻(aq) ⇌ Fe(SCN)²⁺(aq). 25.0 cm³ of 0.010 M Fe₂(SO₄)₃(aq) and 25.0 cm³ of 0.010 M KSCN(aq) were mixed. At equilibrium, [Fe(SCN)²⁺(aq)] = 0.0043 M.'
  },
  '2012-1B-13(b)': {
    context: 'For Fe³⁺(aq) + SCN⁻(aq) ⇌ Fe(SCN)²⁺(aq), FePO₄(s) is insoluble in water.'
  },

  // 2012-1B-Q14: Oil X -> Fat Y
  '2012-1B-14(a)(i)': {
    context: 'All alkyl groups in oil molecule X and fat molecule Y are straight chains:',
    figures: ['fig_2012_1b_14_oil_fat.png']
  },
  '2012-1B-14(a)(ii)': {
    context: 'All alkyl groups in oil molecule X and fat molecule Y are straight chains:',
    figures: ['fig_2012_1b_14_oil_fat.png']
  },
  '2012-1B-14(b)': {
    context: 'Alkaline hydrolysis of fat Y produces a carboxylate soap ion (RCOO⁻).'
  },

  // 2012-2-Q1: Industrial Chemistry (Kinetics table)
  '2012-2-01(c)(ii)': {
    context: 'Reaction: 2NO(g) + 2H₂(g) → N₂(g) + 2H₂O(g). Initial rate data at constant temperature:',
    table: {
      headers: ['Trial', '[NO]₀ / mol dm⁻³', '[H₂]₀ / mol dm⁻³', 'Initial rate (N₂) / mol dm⁻³ s⁻¹'],
      rows: [
        ['1', '2.50 × 10⁻²', '5.00 × 10⁻³', '1.20 × 10⁻⁶'],
        ['2', '2.50 × 10⁻²', '1.00 × 10⁻²', '2.40 × 10⁻⁶'],
        ['3', '1.25 × 10⁻²', '1.00 × 10⁻²', '6.00 × 10⁻⁷']
      ]
    }
  },
  '2012-2-01(c)(iii)': {
    context: 'Using the initial rate data below for 2NO(g) + 2H₂(g) → N₂(g) + 2H₂O(g):',
    table: {
      headers: ['Trial', '[NO]₀ / mol dm⁻³', '[H₂]₀ / mol dm⁻³', 'Initial rate (N₂) / mol dm⁻³ s⁻¹'],
      rows: [
        ['1', '2.50 × 10⁻²', '5.00 × 10⁻³', '1.20 × 10⁻⁶'],
        ['2', '2.50 × 10⁻²', '1.00 × 10⁻²', '2.40 × 10⁻⁶'],
        ['3', '1.25 × 10⁻²', '1.00 × 10⁻²', '6.00 × 10⁻⁷']
      ]
    }
  },

  // 2012-2-Q2: Kevlar, Nylon-6,6, Monomer A, Natural rubber
  '2012-2-02(a)(i)(1)': { figures: ['fig_2012_2_02_kevlar_nylon.png'] },
  '2012-2-02(a)(ii)(1)': {
    context: 'Compound A is one of the monomers used to make nylon-6,6 via Reactions (1) and (2):',
    figures: ['fig_2012_2_02_monomer_a.png']
  },
  '2012-2-02(a)(ii)(2)': { figures: ['fig_2012_2_02_monomer_a.png'] },
  '2012-2-02(a)(ii)(3)': { figures: ['fig_2012_2_02_monomer_a.png'] },
  '2012-2-02(a)(iii)': { figures: ['fig_2012_2_02_kevlar_nylon.png'] },
  '2012-2-02(b)(ii)': {
    context: 'A repeating unit of natural rubber is shown below. Bromine spilt on natural rubber gloves made them brittle:',
    figures: ['fig_2012_2_02_rubber.png']
  },

  // 2012-2-Q3: Compound X tests & mass spectrum
  '2012-2-03(a)(i)': {
    context: 'Compound X (molar mass < 118 g mol⁻¹) contains a –C₆H₅ group. Test (1): X turns acidified K₂Cr₂O₇(aq) green.'
  },
  '2012-2-03(a)(ii)(2)': {
    context: 'Test (2) uses 2,4-dinitrophenylhydrazine (2,4-DNPH).'
  },
  '2012-2-03(a)(iii)': {
    context: 'Compound X contains a –C₆H₅ group. Test (1): turns acidified K₂Cr₂O₇(aq) green. Test (2): negative result with 2,4-DNPH.'
  },
  '2012-2-03(a)(iv)': {
    context: 'Compound X (molar mass < 118 g mol⁻¹) contains –C₆H₅, turns acidified K₂Cr₂O₇(aq) green, and gives a negative 2,4-DNPH test:',
    figures: ['fig_2012_2_03_mass_spec.png']
  },
  '2012-2-03(a)(v)': {
    context: 'Compound X (molar mass < 118 g mol⁻¹) contains –C₆H₅, turns acidified K₂Cr₂O₇(aq) green, and gives a negative 2,4-DNPH test:',
    figures: ['fig_2012_2_03_mass_spec.png']
  },

  // 2016-1B-Q7: Hess's law MgCO₃
  '2016-1B-07(d)': {
    context: 'Use the standard enthalpy changes below to calculate ΔH°f of MgCO₃(s):',
    table: {
      headers: ['Enthalpy change', 'Value / kJ mol⁻¹'],
      rows: [
        ['MgCO₃(s) + H₂SO₄(aq)', '−50'],
        ['Mg(s) + H₂SO₄(aq)', '−467'],
        ['ΔH°f of CO₂(g)', '−394'],
        ['ΔH°f of H₂O(l)', '−286']
      ]
    }
  },

  // 2016-2-Q3: Cellulose vs chitin & Na₂Cr₂O₇ titration
  '2016-2-03(a)(iii)': {
    context: 'IR stretches (cm⁻¹): C=O (1680–1800), O–H alcohols/phenols H-bonded (3230–3670). Structures of cellulose and chitin:',
    figures: ['fig_2016_2_03_polymers.png']
  },
  '2016-2-03(b)(i)(2)': {
    context: '25.00 cm³ of acidified Na₂Cr₂O₇(aq) sample A required 26.88 cm³ of 0.0642 mol dm⁻³ Fe²⁺(aq) to reach the end point. (Mole ratio Cr₂O₇²⁻ : Fe²⁺ = 1 : 6)'
  },

  // 2018-1B-Q4: Isomeric alkenes D, E, F
  '2018-1B-04(b)(i)': {
    context: 'D, E and F are isomeric alkenes containing four carbon atoms. D and E are cis–trans isomers, and E is the trans-isomer.'
  },
  '2018-1B-04(b)(ii)': {
    context: 'D, E and F are isomeric alkenes containing four carbon atoms. D and E are cis–trans isomers (cis/trans-but-2-ene).'
  },

  // 2019-1B-Q11: CaCO₃ + HNO₃ rate curves
  '2019-1B-11(b)(i)': {
    context: 'Trial 1: 3.0 g CaCO₃ + 10.0 cm³ 3.0 M HNO₃ + 20.0 cm³ H₂O. Trial 2: 3.0 g CaCO₃ + 20.0 cm³ 3.0 M HNO₃ + 10.0 cm³ H₂O.',
    figures: ['fig_2019_1b_11_mass_graph.png']
  },
  '2019-1B-11(b)(ii)': {
    context: 'Trial 1 used 10.0 cm³ of 3.0 M HNO₃ + 20.0 cm³ H₂O; Trial 2 used 20.0 cm³ of 3.0 M HNO₃ + 10.0 cm³ H₂O (both with 3.0 g CaCO₃).',
    figures: ['fig_2019_1b_11_mass_graph.png']
  },

  // 2019-2-Q2(c): Polymers X, Y, Z
  '2019-2-02(c)(i)(1)': { figures: ['fig_2019_2_02_polymers_xyz.png'] },
  '2019-2-02(c)(i)(2)': { figures: ['fig_2019_2_02_polymers_xyz.png'] },
  '2019-2-02(c)(ii)(1)': {
    context: 'In industry, heating polymer Y with a substance W gives polymer Z:',
    figures: ['fig_2019_2_02_polymers_xyz.png']
  },
  '2019-2-02(c)(ii)(2)': {
    context: 'In industry, heating polymer Y with substance W gives polymer Z:',
    figures: ['fig_2019_2_02_polymers_xyz.png']
  },
  '2019-2-02(c)(iii)(1)': {
    context: 'Compare polymers X (thermosetting), Y (unvulcanised rubber), and Z (vulcanised rubber) for making car tyres:',
    figures: ['fig_2019_2_02_polymers_xyz.png']
  },
  '2019-2-02(c)(iii)(2)': {
    context: 'Compare unvulcanised rubber Y and vulcanised rubber Z:',
    figures: ['fig_2019_2_02_polymers_xyz.png']
  },

  // 2020-1B-Q1: Elements Y and Z
  '2020-1B-01(a)': {
    table: {
      headers: ['Property', 'Element Y', 'Element Z'],
      rows: [
        ['Atomic number', '35', '53'],
        ['Occupied electron shells', '4', '5'],
        ['Outermost shell electrons', '7', '7']
      ]
    }
  },
  '2020-1B-01(b)': {
    table: {
      headers: ['Property', 'Element Y', 'Element Z'],
      rows: [
        ['Atomic number', '35', '53'],
        ['Occupied electron shells', '4', '5'],
        ['Outermost shell electrons', '7', '7']
      ]
    }
  },
  '2020-1B-01(c)(ii)': {
    context: 'Dilute HCl(aq) is added to K₂SO₃ crystals inside a closed box containing Container (1): aqueous Y₂ (reddish brown, Br₂) and Container (2): aqueous Z₂ (pale brown, I₂).',
    figures: ['fig_2020_1b_01_box.png']
  },
  '2020-1B-01(c)(iii)': {
    table: {
      headers: ['Property', 'Element Y', 'Element Z'],
      rows: [
        ['Atomic number', '35', '53'],
        ['Occupied electron shells', '4', '5'],
        ['Outermost shell electrons', '7', '7']
      ]
    }
  },

  // 2020-1B-Q2: Precipitation MClₙ
  '2020-1B-02(a)': {
    context: 'Different volumes of 0.50 mol dm⁻³ M(NO₃)ₙ(aq) were added to 50 cm³ of 0.36 mol dm⁻³ HCl(aq). Mass of insoluble MClₙ(s) formed:',
    figures: ['fig_2020_1b_02_precip_graph.png']
  },
  '2020-1B-02(b)(i)': {
    context: 'Different volumes of 0.50 mol dm⁻³ M(NO₃)ₙ(aq) were added to 50 cm³ of 0.36 mol dm⁻³ HCl(aq). Mass of insoluble MClₙ(s) formed:',
    figures: ['fig_2020_1b_02_precip_graph.png']
  },
  '2020-1B-02(b)(ii)': {
    context: 'The 0.50 mol dm⁻³ M(NO₃)ₙ(aq) completely reacts with 50 cm³ of 0.36 mol dm⁻³ HCl(aq) at the volume where the rising line meets the plateau (~18 cm³):',
    figures: ['fig_2020_1b_02_precip_graph.png']
  },

  // 2024-1B-Q3: Chemical cells 1-4
  '2024-1B-03(a)': {
    context: 'All solutions in Chemical cell 1 are 1.0 M:',
    figures: ['fig_2024_1b_03_cell.png']
  },
  '2024-1B-03(c)(i)': {
    context: 'Chemical cell 1 contains Cu(s)/CuSO₄(aq) in half cell A and Ag(s)/AgNO₃(aq) in half cell B.',
    figures: ['fig_2024_1b_03_cell.png']
  },
  '2024-1B-03(c)(ii)': {
    context: 'Chemical cell 1 contains Cu(s)/CuSO₄(aq) and Ag(s)/AgNO₃(aq). Avoid any salt-bridge ion that precipitates Ag⁺.'
  },
  '2024-1B-03(d)(i)': {
    table: {
      headers: ['Cell', 'Half cell A', 'Half cell B', 'Voltage / V'],
      rows: [
        ['1', 'Cu(s) / Cu²⁺(aq)', 'Ag(s) / Ag⁺(aq)', '−0.46'],
        ['2', 'Cu(s) / Cu²⁺(aq)', 'Zn(s) / Zn²⁺(aq)', '+1.10'],
        ['3', 'Cu(s) / Cu²⁺(aq)', 'Mn(s) / Mn²⁺(aq)', '+1.15'],
        ['4', 'Ag(s) / Ag⁺(aq)', 'Mn(s) / Mn²⁺(aq)', 'y']
      ]
    }
  },
  '2024-1B-03(d)(ii)': {
    table: {
      headers: ['Cell', 'Half cell A', 'Half cell B', 'Voltage / V'],
      rows: [
        ['1', 'Cu(s) / Cu²⁺(aq)', 'Ag(s) / Ag⁺(aq)', '−0.46'],
        ['2', 'Cu(s) / Cu²⁺(aq)', 'Zn(s) / Zn²⁺(aq)', '+1.10'],
        ['3', 'Cu(s) / Cu²⁺(aq)', 'Mn(s) / Mn²⁺(aq)', '+1.15'],
        ['4', 'Ag(s) / Ag⁺(aq)', 'Mn(s) / Mn²⁺(aq)', 'y']
      ]
    }
  },
  '2024-1B-03(d)(iii)': {
    table: {
      headers: ['Cell', 'Half cell A', 'Half cell B', 'Voltage / V'],
      rows: [
        ['1', 'Cu(s) / Cu²⁺(aq)', 'Ag(s) / Ag⁺(aq)', '−0.46'],
        ['2', 'Cu(s) / Cu²⁺(aq)', 'Zn(s) / Zn²⁺(aq)', '+1.10'],
        ['3', 'Cu(s) / Cu²⁺(aq)', 'Mn(s) / Mn²⁺(aq)', '+1.15'],
        ['4', 'Ag(s) / Ag⁺(aq)', 'Mn(s) / Mn²⁺(aq)', 'y']
      ]
    }
  },

  // 2024-2-Q1(b): Ethanoic acid Method 1 & Method 2
  '2024-2-01(b)(i)': {
    table: {
      headers: ['Method', 'Reaction in chamber', 'Conditions'],
      rows: [
        ['Method 1', '2CH₃(CH₂)₂CH₃ + 5O₂ → 4CH₃COOH + 2H₂O (exothermic)', '110–120 °C, 60 atm, Co(II) ethanoate catalyst'],
        ['Method 2', 'Step 1: CH₃OH + HI → CH₃I + H₂O\nStep 2: CH₃I + CO → CH₃COI\nStep 3: CH₃COI + H₂O → CH₃COOH + HI (overall exothermic)', '150–200 °C, 30–60 atm, Ir compound catalyst']
      ]
    }
  },
  '2024-2-01(b)(ii)': {
    context: 'Method 1: 2CH₃(CH₂)₂CH₃ + 5O₂ → 4CH₃COOH + 2H₂O. (Mr: CH₃(CH₂)₂CH₃ = 58.0, O₂ = 32.0, CH₃COOH = 60.0, H₂O = 18.0)'
  },
  '2024-2-01(b)(iii)': {
    context: 'Method 2 has three steps: (1) CH₃OH + HI → CH₃I + H₂O; (2) CH₃I + CO → CH₃COI; (3) CH₃COI + H₂O → CH₃COOH + HI.'
  },
  '2024-2-01(b)(iv)': {
    context: 'Method 2: (1) CH₃OH + HI → CH₃I + H₂O; (2) CH₃I + CO → CH₃COI; (3) CH₃COI + H₂O → CH₃COOH + HI.'
  },
  '2024-2-01(b)(v)(1)': {
    table: {
      headers: ['Method', 'Reaction in chamber', 'Conditions'],
      rows: [
        ['Method 1', '2CH₃(CH₂)₂CH₃ + 5O₂ → 4CH₃COOH + 2H₂O', '110–120 °C, 60 atm'],
        ['Method 2', 'CH₃OH + CO → CH₃COOH (3 steps with HI)', '150–200 °C, 30–60 atm']
      ]
    }
  },
  '2024-2-01(b)(v)(2)': {
    table: {
      headers: ['Method', 'Reaction in chamber', 'Conditions'],
      rows: [
        ['Method 1', '2CH₃(CH₂)₂CH₃ + 5O₂ → 4CH₃COOH + 2H₂O', '110–120 °C, 60 atm'],
        ['Method 2', 'CH₃OH + CO → CH₃COOH (3 steps with HI)', '150–200 °C, 30–60 atm']
      ]
    }
  },

  // 2025-1B-Q13: Oxides
  '2025-1B-13(a)': {
    context: 'Consider the Period 3 oxides: Na₂O, MgO, Al₂O₃, SiO₂, Cl₂O.'
  },

  // PP-2-Q1: Reichstein process
  'PP-2-01(a)(ii)': { figures: ['fig_pp_2_01_reichstein.png'] },
  'PP-2-01(a)(iii)(1)': {
    context: 'Step 2 oxidises D-sorbitol to L-sorbose using the enzyme sorbitol dehydrogenase at pH 4–6 and ~30 °C.',
    figures: ['fig_pp_2_01_reichstein.png']
  },
  'PP-2-01(a)(iii)(2)': {
    context: 'Step 2 uses the enzyme sorbitol dehydrogenase at pH 4–6 and ~30 °C.'
  },
  'PP-2-01(a)(iv)': {
    context: 'A newer method uses gluconolactonase enzyme to convert KGA directly to L-ascorbic acid, replacing the 3-step CH₃OH/HCl, CH₃ONa, H₃O⁺ conversion.',
    figures: ['fig_pp_2_01_reichstein.png']
  },

  // SP-2-Q3: Compound G & Spirit titration
  'SP-2-03(a)(i)': {
    context: 'Compound G has relative molecular mass 58 and composition by mass: C 62.1%, H 10.3%, O 27.6%.'
  },
  'SP-2-03(a)(ii)': {
    context: 'Compound G (Mr = 58, C 62.1%, H 10.3%, O 27.6%). Key IR range: C=O 1680–1800 cm⁻¹. Infrared (top) and mass spectrum (bottom):',
    figures: ['fig_sp_2_03_ir.png', 'fig_sp_2_03_ms.png']
  },
  'SP-2-03(b)(iv)': {
    context: '10.0 cm³ of spirit was diluted to 250.0 cm³. Each 25.0 cm³ portion was treated with 25.0 cm³ of 0.156 M K₂Cr₂O₇(aq) and excess dilute H₂SO₄. Excess Cr₂O₇²⁻ was titrated against 0.118 M (NH₄)₂Fe(SO₄)₂(aq), giving a mean titre of 12.23 cm³. (Cr₂O₇²⁻ : Fe²⁺ = 1 : 6; ethanol : Cr₂O₇²⁻ = 3 : 2)'
  }
};
