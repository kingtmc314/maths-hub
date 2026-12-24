export interface UnitConversion {
  id: number;
  label: string;
  nameZh: string;
  nameEn: string;
  category: string;
  convert: (x: number) => number;
  formula: string;
}

export const CONVERSIONS: UnitConversion[] = [
  { id: 1, label: "in▶cm", nameZh: "吋 → 厘米", nameEn: "inch to cm", category: "長度", convert: (x) => x * 2.54, formula: "× 2.54" },
  { id: 2, label: "cm▶in", nameZh: "厘米 → 吋", nameEn: "cm to inch", category: "長度", convert: (x) => x / 2.54, formula: "÷ 2.54" },
  { id: 3, label: "ft▶m", nameZh: "呎 → 米", nameEn: "foot to m", category: "長度", convert: (x) => x * 0.3048, formula: "× 0.3048" },
  { id: 4, label: "m▶ft", nameZh: "米 → 呎", nameEn: "m to foot", category: "長度", convert: (x) => x / 0.3048, formula: "÷ 0.3048" },
  { id: 5, label: "mile▶km", nameZh: "哩 → 公里", nameEn: "mile to km", category: "長度", convert: (x) => x * 1.609344, formula: "× 1.609344" },
  { id: 6, label: "km▶mile", nameZh: "公里 → 哩", nameEn: "km to mile", category: "長度", convert: (x) => x / 1.609344, formula: "÷ 1.609344" },
  { id: 7, label: "lb▶kg", nameZh: "磅 → 公斤", nameEn: "pound to kg", category: "質量", convert: (x) => x * 0.45359237, formula: "× 0.45359237" },
  { id: 8, label: "kg▶lb", nameZh: "公斤 → 磅", nameEn: "kg to pound", category: "質量", convert: (x) => x / 0.45359237, formula: "÷ 0.45359237" },
  { id: 9, label: "oz▶g", nameZh: "安士 → 克", nameEn: "ounce to g", category: "質量", convert: (x) => x * 28.349523125, formula: "× 28.34952" },
  { id: 10, label: "g▶oz", nameZh: "克 → 安士", nameEn: "g to ounce", category: "質量", convert: (x) => x / 28.349523125, formula: "÷ 28.34952" },
  { id: 11, label: "°F▶°C", nameZh: "華氏 → 攝氏", nameEn: "°F to °C", category: "溫度", convert: (x) => ((x - 32) * 5) / 9, formula: "(x−32)×5/9" },
  { id: 12, label: "°C▶°F", nameZh: "攝氏 → 華氏", nameEn: "°C to °F", category: "溫度", convert: (x) => (x * 9) / 5 + 32, formula: "x×9/5+32" },
  { id: 13, label: "km/h▶m/s", nameZh: "公里/時 → 米/秒", nameEn: "km/h to m/s", category: "速度", convert: (x) => x / 3.6, formula: "÷ 3.6" },
  { id: 14, label: "m/s▶km/h", nameZh: "米/秒 → 公里/時", nameEn: "m/s to km/h", category: "速度", convert: (x) => x * 3.6, formula: "× 3.6" },
  { id: 15, label: "atm▶Pa", nameZh: "大氣壓 → 帕斯卡", nameEn: "atm to Pa", category: "壓強", convert: (x) => x * 101325, formula: "× 101325" },
  { id: 16, label: "Pa▶atm", nameZh: "帕斯卡 → 大氣壓", nameEn: "Pa to atm", category: "壓強", convert: (x) => x / 101325, formula: "÷ 101325" },
  { id: 17, label: "cal▶J", nameZh: "卡路里 → 焦耳", nameEn: "cal to J", category: "能量", convert: (x) => x * 4.1868, formula: "× 4.1868" },
  { id: 18, label: "J▶cal", nameZh: "焦耳 → 卡路里", nameEn: "J to cal", category: "能量", convert: (x) => x / 4.1868, formula: "÷ 4.1868" },
  { id: 19, label: "L▶gal(US)", nameZh: "公升 → 美制加侖", nameEn: "L to US gal", category: "容積", convert: (x) => x / 3.785411784, formula: "÷ 3.78541" },
  { id: 20, label: "gal▶L", nameZh: "美制加侖 → 公升", nameEn: "US gal to L", category: "容積", convert: (x) => x * 3.785411784, formula: "× 3.78541" },
];
