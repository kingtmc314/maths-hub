export interface ScientificConstant {
  id: number;
  symbol: string;
  nameZh: string;
  nameEn: string;
  value: string;
  unit: string;
  category: string;
}

/**
 * Comparison-derived 40-constant table from official fx-50F PLUS E-25–26.
 * Exact fx-50FH II confirms the count only; its IDs and numeric edition remain
 * unverified. Do not silently replace these historical values with modern SI.
 */
export const CONSTANTS: ScientificConstant[] = [
  { id: 1, symbol: "mₚ", nameZh: "質子質量", nameEn: "Proton mass", value: "1.67262171e-27", unit: "kg", category: "原子物理" },
  { id: 2, symbol: "mₙ", nameZh: "中子質量", nameEn: "Neutron mass", value: "1.67492728e-27", unit: "kg", category: "原子物理" },
  { id: 3, symbol: "mₑ", nameZh: "電子質量", nameEn: "Electron mass", value: "9.1093826e-31", unit: "kg", category: "原子物理" },
  { id: 4, symbol: "mμ", nameZh: "μ子質量", nameEn: "Muon mass", value: "1.8835314e-28", unit: "kg", category: "原子物理" },
  { id: 5, symbol: "a₀", nameZh: "玻爾半徑", nameEn: "Bohr radius", value: "5.291772108e-11", unit: "m", category: "原子物理" },
  { id: 6, symbol: "h", nameZh: "普朗克常數", nameEn: "Planck constant", value: "6.6260693e-34", unit: "J·s", category: "原子物理" },
  { id: 7, symbol: "μN", nameZh: "核磁子", nameEn: "Nuclear magneton", value: "5.05078343e-27", unit: "J/T", category: "原子物理" },
  { id: 8, symbol: "μB", nameZh: "玻爾磁子", nameEn: "Bohr magneton", value: "9.27400949e-24", unit: "J/T", category: "原子物理" },
  { id: 9, symbol: "ħ", nameZh: "約化普朗克常數", nameEn: "Reduced Planck constant", value: "1.05457168e-34", unit: "J·s", category: "原子物理" },
  { id: 10, symbol: "α", nameZh: "精細結構常數", nameEn: "Fine-structure constant", value: "7.297352568e-3", unit: "—", category: "原子物理" },
  { id: 11, symbol: "re", nameZh: "古典電子半徑", nameEn: "Classical electron radius", value: "2.817940325e-15", unit: "m", category: "原子物理" },
  { id: 12, symbol: "λc", nameZh: "康普頓波長", nameEn: "Compton wavelength", value: "2.426310238e-12", unit: "m", category: "原子物理" },
  { id: 13, symbol: "γp", nameZh: "質子旋磁比", nameEn: "Proton gyromagnetic ratio", value: "2.67522205e8", unit: "s⁻¹·T⁻¹", category: "原子物理" },
  { id: 14, symbol: "λcp", nameZh: "質子康普頓波長", nameEn: "Proton Compton wavelength", value: "1.3214098555e-15", unit: "m", category: "原子物理" },
  { id: 15, symbol: "λcn", nameZh: "中子康普頓波長", nameEn: "Neutron Compton wavelength", value: "1.3195909067e-15", unit: "m", category: "原子物理" },
  { id: 16, symbol: "R∞", nameZh: "里德伯常數", nameEn: "Rydberg constant", value: "10973731.568525", unit: "m⁻¹", category: "原子物理" },
  { id: 17, symbol: "u", nameZh: "原子質量常數", nameEn: "Atomic mass constant", value: "1.66053886e-27", unit: "kg", category: "原子物理" },
  { id: 18, symbol: "μp", nameZh: "質子磁矩", nameEn: "Proton magnetic moment", value: "1.41060671e-26", unit: "J/T", category: "原子物理" },
  { id: 19, symbol: "μe", nameZh: "電子磁矩", nameEn: "Electron magnetic moment", value: "-9.28476412e-24", unit: "J/T", category: "原子物理" },
  { id: 20, symbol: "μn", nameZh: "中子磁矩", nameEn: "Neutron magnetic moment", value: "-9.6623645e-27", unit: "J/T", category: "原子物理" },
  { id: 21, symbol: "μμ", nameZh: "μ子磁矩", nameEn: "Muon magnetic moment", value: "-4.49044799e-26", unit: "J/T", category: "原子物理" },
  { id: 22, symbol: "F", nameZh: "法拉第常數", nameEn: "Faraday constant", value: "96485.3383", unit: "C/mol", category: "電磁" },
  { id: 23, symbol: "e", nameZh: "基本電荷", nameEn: "Elementary charge", value: "1.60217653e-19", unit: "C", category: "電磁" },
  { id: 24, symbol: "Nₐ", nameZh: "亞佛加厥常數", nameEn: "Avogadro constant", value: "6.0221415e23", unit: "mol⁻¹", category: "熱學" },
  { id: 25, symbol: "k", nameZh: "玻爾茲曼常數", nameEn: "Boltzmann constant", value: "1.3806505e-23", unit: "J/K", category: "熱學" },
  { id: 26, symbol: "Vm", nameZh: "理想氣體摩爾體積", nameEn: "Molar volume of ideal gas", value: "22.413996e-3", unit: "m³/mol", category: "熱學" },
  { id: 27, symbol: "R", nameZh: "摩爾氣體常數", nameEn: "Molar gas constant", value: "8.314472", unit: "J/(mol·K)", category: "熱學" },
  { id: 28, symbol: "c₀", nameZh: "真空光速", nameEn: "Speed of light in vacuum", value: "299792458", unit: "m/s", category: "物理常數" },
  { id: 29, symbol: "C₁", nameZh: "第一輻射常數", nameEn: "First radiation constant", value: "3.74177138e-16", unit: "W·m²", category: "熱學" },
  { id: 30, symbol: "C₂", nameZh: "第二輻射常數", nameEn: "Second radiation constant", value: "1.4387752e-2", unit: "m·K", category: "熱學" },
  { id: 31, symbol: "σ", nameZh: "斯特凡—玻爾茲曼常數", nameEn: "Stefan–Boltzmann constant", value: "5.670400e-8", unit: "W/(m²·K⁴)", category: "熱學" },
  { id: 32, symbol: "ε₀", nameZh: "真空介電常數", nameEn: "Electric constant", value: "8.854187817e-12", unit: "F/m", category: "電磁" },
  { id: 33, symbol: "μ₀", nameZh: "真空磁導率", nameEn: "Magnetic constant", value: "1.2566370614e-6", unit: "N/A²", category: "電磁" },
  { id: 34, symbol: "φ₀", nameZh: "磁通量量子", nameEn: "Magnetic flux quantum", value: "2.06783372e-15", unit: "Wb", category: "電磁" },
  { id: 35, symbol: "g", nameZh: "標準重力加速度", nameEn: "Standard acceleration of gravity", value: "9.80665", unit: "m/s²", category: "物理常數" },
  { id: 36, symbol: "G₀", nameZh: "電導量子", nameEn: "Conductance quantum", value: "7.748091733e-5", unit: "S", category: "電磁" },
  { id: 37, symbol: "Z₀", nameZh: "真空特性阻抗", nameEn: "Characteristic impedance of vacuum", value: "376.730313461", unit: "Ω", category: "電磁" },
  { id: 38, symbol: "t", nameZh: "攝氏溫度", nameEn: "Celsius temperature", value: "273.15", unit: "K", category: "熱學" },
  { id: 39, symbol: "G", nameZh: "萬有引力常數", nameEn: "Newtonian constant of gravitation", value: "6.6742e-11", unit: "m³/(kg·s²)", category: "物理常數" },
  { id: 40, symbol: "atm", nameZh: "標準大氣壓", nameEn: "Standard atmosphere", value: "101325", unit: "Pa", category: "物理常數" },
];
