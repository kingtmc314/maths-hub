import type { LucideIcon } from 'lucide-react';
import { ArrowLeftRight, BarChart3, ChartNoAxesCombined, CircleDot, Equal, Layers3, MoveHorizontal, Percent, ScanLine, SlidersHorizontal, SquareSigma } from 'lucide-react';

export type Language = 'zh' | 'en';
export type Level = 'junior' | 'senior';
export type TopicId = 'mean' | 'median' | 'mode' | 'centralTransform' | 'range' | 'q1' | 'q3' | 'iqr' | 'variance' | 'sd' | 'z' | 'spreadTransform' | 'charts' | 'unknownFrequency';
export type StudioMode = 'overview' | 'boxplot' | 'transform' | 'unknown' | 'combined' | 'graphs';

type Pair = { zh: string; en: string };
export type Topic = {
  id: TopicId;
  label: Pair;
  shortLabel: Pair;
  description: Pair;
  intro: Pair;
  intuition: Pair;
  note: Pair;
  formula: Pair;
  icon: LucideIcon;
  category: 'junior' | 'senior' | 'both';
};

const p = (zh: string, en: string): Pair => ({ zh, en });

export const topics: Topic[] = [
  {
    id: 'mean', category: 'junior', icon: Equal,
    label: p('平均數', 'Mean'),
    shortLabel: p('平均數 x̄', 'Mean x̄'),
    description: p('把所有數值平均分配，找出數據的平衡點。', 'Share the total equally to find the balance point.'),
    intro: p('平均數會受到每一個數值影響。頻數表中，先將每個數值乘以它的頻數 fᵢ，再除以總頻數 n。', 'The mean uses every observation. For a frequency table, multiply each value by its frequency fᵢ, then divide by total frequency n.'),
    intuition: p('想像把數據放在一把尺上，平均數 x̄ 就是令尺子剛好水平平衡的「支點」——一個極大離群值會把支點拉過去！', 'Picture data as weights on a ruler: the mean x̄ is the exact fulcrum where the ruler balances — a single extreme outlier pulls it sideways!'),
    note: p('組距數據以組中點 mᵢ 代表每組，因此平均數只是估計值。', 'For class intervals, the mean is estimated using class midpoints mᵢ.'),
    formula: p('\\bar{x}=\\dfrac{\\sum x}{n}\\qquad \\text{或} \\qquad \\bar{x}=\\dfrac{\\sum f_i x_i}{n}', '\\bar{x}=\\dfrac{\\sum x}{n}\\qquad \\text{or} \\qquad \\bar{x}=\\dfrac{\\sum f_i x_i}{n}'),
  },
  {
    id: 'median', category: 'junior', icon: ScanLine,
    label: p('中位數', 'Median'),
    shortLabel: p('中位數 Q₂', 'Median Q₂'),
    description: p('先排序，再找中間；讓位置告訴你答案。', 'Sort first, then let the middle position reveal the answer.'),
    intro: p('把數據由小至大排列。若 n 為奇數，取正中間第 (n+1)/2 項；若 n 為偶數，取中間兩項的平均。', 'Arrange observations in ascending order. With odd n, take position (n+1)/2; with even n, average the two middle values.'),
    intuition: p('中位數只看「排位」不看極端數值：就算最高分由 90 飆升到 9000，正中間那個人的分數依然紋絲不動！', 'The median cares only about rank, not magnitude: even if the top score jumps from 90 to 9000, the middle person’s score stays completely unchanged!'),
    note: p('頻數表用累積頻數 F 定位；組距表的中位數以組內均勻分佈作線性內插估計。', 'Use cumulative frequencies F to locate values. For intervals, the median is estimated by linear interpolation.'),
    formula: p('\\text{中間位置}=\\dfrac{n+1}{2}', '\\text{middle position}=\\dfrac{n+1}{2}'),
  },
  {
    id: 'mode', category: 'junior', icon: CircleDot,
    label: p('眾數', 'Mode'),
    shortLabel: p('眾數', 'Mode'),
    description: p('找出出現次數最多的數值。', 'Find the value or values appearing most often.'),
    intro: p('比較每個數值的頻數 fᵢ，頻數最高的數值就是眾數；可以有多個眾數。', 'Compare frequencies fᵢ: the value with the highest frequency is a mode. There can be more than one.'),
    intuition: p('鞋店老闆進貨最關心眾數（最多人穿的尺碼），而不是平均尺碼 40.37 號！', 'A shoe shop cares about the mode (most popular size), not a mythical average size like 40.37!'),
    note: p('若多個不同數值的頻數全部相同，按常見教學慣例顯示「無眾數」；組距表只列最高頻數的眾數組。', 'When all distinct values share the same frequency, we show no mode. For intervals we list the highest-frequency modal class.'),
    formula: p('\\text{眾數}=\\operatorname*{arg\\,max}_{x}(f_i)', '\\text{mode}=\\operatorname*{arg\\,max}_{x}(f_i)'),
  },
  {
    id: 'centralTransform', category: 'junior', icon: ArrowLeftRight,
    label: p('集中趨勢的變換', 'Transforming centre'),
    shortLabel: p('集中趨勢變換', 'Centre transform'),
    description: p('加、減、乘、除後，集中趨勢會怎樣改變？', 'See how linear operations y = ax + b change measures of centre.'),
    intro: p('每個數值都作 y = ax + b 變換。平均數與中位數直接跟隨變成 a 倍加 b；非零倍數下眾數亦同步變換。', 'Apply y = ax + b to every observation. Mean and median transform directly as a×old + b; nonzero scaling transforms modes identically.'),
    intuition: p('全班同時加 5 分（+b），平均分和中位數自然一齊升 5 分；全班分數乘 2（×a），位置指標亦同樣乘 2！', 'Give everyone +5 bonus marks (+b) and both mean and median shift up by 5; double all scores (×a) and every centre measure doubles too!'),
    note: p('負數倍會反轉次序；乘以零再加 b，所有數值均變成 b。', 'A negative multiplier reverses order. Multiplying by 0 then adding b collapses every value to b.'),
    formula: p('y=ax+b\\quad\\Rightarrow\\quad \\bar{y}=a\\bar{x}+b', 'y=ax+b\\quad\\Rightarrow\\quad \\bar{y}=a\\bar{x}+b'),
  },
  {
    id: 'range', category: 'senior', icon: MoveHorizontal,
    label: p('分佈域', 'Range'),
    shortLabel: p('分佈域', 'Range'),
    description: p('由最小值到最大值，量度數據的總跨度。', 'Measure the full span from the smallest to the largest value.'),
    intro: p('先找出最大值及最小值，再以最大值減去最小值。', 'Identify the maximum and minimum, then subtract the minimum from the maximum.'),
    intuition: p('分佈域最快看清全距，但它完全取決於最極端的兩個數——多一個離群值，分佈域立刻暴漲。', 'Range gives an instant full-span check, but depends solely on the two extremes — a single outlier inflates it dramatically.'),
    note: p('只有組距與頻數時，實際最大值和最小值未知，所以不能求出精確分佈域。', 'Class intervals alone do not reveal the actual minimum or maximum, so the exact range is unknown.'),
    formula: p('\\text{分佈域}=x_{\\max}-x_{\\min}', '\\mathrm{Range}=x_{\\max}-x_{\\min}'),
  },
  {
    id: 'q1', category: 'senior', icon: Layers3,
    label: p('下四分位數', 'Lower quartile'),
    shortLabel: p('下四分位數 Q₁', 'Q₁'),
    description: p('找出較小一半數據的中間位置。', 'Find the middle of the lower half of the ordered data.'),
    intro: p('先排序，再把數據分成較小與較大兩半。下四分位數 Q₁ 是較小一半的中位數。', 'Sort the data and split it into lower and upper halves. Q₁ is the median of the lower half.'),
    intuition: p('約有 25% 的數據低於或等於 Q₁，它是盒鬚圖「箱體」的左邊界。', 'Roughly 25% of observations lie at or below Q₁ — it marks the left edge of the box plot.'),
    note: p('不同教材對奇數項是否包括整體中位數有不同慣例，可在數據工作區切換。', 'Textbooks differ on whether odd-n halves include the overall median. Toggle this in the workspace.'),
    formula: p('Q_1=\\text{下半組中位數}', 'Q_1=\\text{median of lower half}'),
  },
  {
    id: 'q3', category: 'senior', icon: Layers3,
    label: p('上四分位數', 'Upper quartile'),
    shortLabel: p('上四分位數 Q₃', 'Q₃'),
    description: p('找出較大一半數據的中間位置。', 'Find the middle of the upper half of the ordered data.'),
    intro: p('先排序，再把數據分成較小與較大兩半。上四分位數 Q₃ 是較大一半的中位數。', 'Sort the data and split it into lower and upper halves. Q₃ is the median of the upper half.'),
    intuition: p('約有 75% 的數據低於或等於 Q₃（前 25% 的起點），它是盒鬚圖「箱體」的右邊界。', 'Roughly 75% of observations lie at or below Q₃ (the top-quarter threshold) — it marks the right edge of the box plot.'),
    note: p('不同教材對奇數項是否包括整體中位數有不同慣例，可在數據工作區切換。', 'Textbooks differ on whether odd-n halves include the overall median. Toggle this in the workspace.'),
    formula: p('Q_3=\\text{上半組中位數}', 'Q_3=\\text{median of upper half}'),
  },
  {
    id: 'iqr', category: 'senior', icon: MoveHorizontal,
    label: p('四分位數間距', 'Interquartile range'),
    shortLabel: p('四分位距 IQR', 'IQR'),
    description: p('聚焦中間一半數據，量度它們的分散程度。', 'Measure the spread of the middle 50% of the data.'),
    intro: p('求出上四分位數 Q₃ 及下四分位數 Q₁，再計算 Q₃ − Q₁。', 'Find the upper and lower quartiles Q₃ and Q₁, then compute Q₃ − Q₁.'),
    intuition: p('IQR 只量度最核心中間 50% 數據的寬度（即盒鬚圖箱子的長度），天然免疫最高與最低 25% 的極端離群值！', 'IQR measures the width of the core middle 50% (the box length), making it naturally immune to extreme outliers in the top or bottom 25%!'),
    note: p('四分位數間距對極端值不像分佈域那麼敏感；組距數據使用 pn 累積頻數內插估算。', 'IQR is resistant to extreme outliers; grouped data uses pn cumulative-frequency interpolation.'),
    formula: p('\\mathrm{IQR}=Q_3-Q_1', '\\mathrm{IQR}=Q_3-Q_1'),
  },
  {
    id: 'variance', category: 'senior', icon: SquareSigma,
    label: p('方差', 'Variance'),
    shortLabel: p('方差 σ² / s²', 'Variance σ² / s²'),
    description: p('計算每個數值與平均數的平方離差的平均。', 'Average the squared deviations from the mean.'),
    intro: p('先求平均數 x̄，計算每個數值與平均數之差的平方 (xᵢ − x̄)²，乘頻數 fᵢ 相加後除以 n（總體方差 σ²）或 n−1（樣本方差 s²）。', 'Compute squared deviations (xᵢ − x̄)², weight by fᵢ, and divide by n for population variance σ² or n−1 for sample variance s².'),
    intuition: p('為甚麼要先平方？因為直接把 (x − x̄) 相加永遠抵消成 0！平方令正負偏差都變正，同時特別放大遠離平均數的離散程度。', 'Why square deviations? Plain (x − x̄) always cancels out to 0! Squaring makes all deviations positive and emphasizes values far from the mean.'),
    note: p('HKDSE 卷一／卷二預設使用總體方差 σ²（分母為 n）；樣本方差 s²（分母為 n−1）同時列出供參考。', 'HKDSE Paper 1 & 2 default to population variance σ² (denominator n); sample variance s² (denominator n−1) is shown alongside.'),
    formula: p('\\sigma^2=\\dfrac{\\sum f_i(x_i-\\bar{x})^2}{n},\\qquad s^2=\\dfrac{\\sum f_i(x_i-\\bar{x})^2}{n-1}', '\\sigma^2=\\dfrac{\\sum f_i(x_i-\\bar{x})^2}{n},\\qquad s^2=\\dfrac{\\sum f_i(x_i-\\bar{x})^2}{n-1}'),
  },
  {
    id: 'sd', category: 'senior', icon: ChartNoAxesCombined,
    label: p('標準差', 'Standard deviation'),
    shortLabel: p('標準差 σ / s', 'SD σ / s'),
    description: p('把平方離差還原到原本單位，觀察數據散布。', 'Return squared spread to the original units.'),
    intro: p('取總體方差 σ² 的非負平方根得總體標準差 σ；取樣本方差 s² 的平方根得樣本標準差 s。', 'Take the non-negative square root of variance: σ (population, divide by n) and s (sample, divide by n−1).'),
    intuition: p('標準差 σ 可直覺理解為「數據平均離平均數有多遠」：σ 越小，數據越緊密集中在 x̄ 附近；σ = 0 代表所有數完全相同！', 'Think of SD σ as the typical distance of observations from the mean: small σ means tightly clustered data; σ = 0 means every value is identical!'),
    note: p('HKDSE 卷一／二預設用總體標準差 σ（除以 n），樣本標準差 s 除以 n−1。組距表以組中點估算。', 'HKDSE defaults to population SD σ (divide by n); sample SD s divides by n−1. Grouped tables use midpoint estimates.'),
    formula: p('\\sigma=\\sqrt{\\dfrac{\\sum f_i(x_i-\\bar{x})^2}{n}},\\qquad s=\\sqrt{\\dfrac{\\sum f_i(x_i-\\bar{x})^2}{n-1}}', '\\sigma=\\sqrt{\\dfrac{\\sum f_i(x_i-\\bar{x})^2}{n}},\\qquad s=\\sqrt{\\dfrac{\\sum f_i(x_i-\\bar{x})^2}{n-1}}'),
  },
  {
    id: 'z', category: 'senior', icon: Percent,
    label: p('標準分', 'Standard score'),
    shortLabel: p('標準分 z', 'z-score'),
    description: p('一個數值距離平均數有多少個標準差？', 'How many standard deviations is a value from the mean?'),
    intro: p('用所選數值 x 減去平均數 x̄，再除以總體標準差 σ。正值高於平均數，負值低於平均數。', 'Subtract mean x̄ from x, then divide by population SD σ. Positive z is above the mean; negative z is below.'),
    intuition: p('標準分 z 是「跨科比較神器」：數學考 80 分（平均 70，σ=5 → z=+2）其實比英文考 85 分（平均 80，σ=10 → z=+0.5）更突出！', 'z-scores put different exams on one scale: scoring 80 when mean=70, σ=5 (z=+2) beats scoring 85 when mean=80, σ=10 (z=+0.5)!'),
    note: p('當標準差 σ = 0 時，標準分未定義。組距表使用組中點估計的平均數及標準差。', 'Undefined if σ = 0. For intervals, mean and SD use midpoint estimates.'),
    formula: p('z=\\dfrac{x-\\bar{x}}{\\sigma}', 'z=\\dfrac{x-\\bar{x}}{\\sigma}'),
  },
  {
    id: 'spreadTransform', category: 'senior', icon: ArrowLeftRight,
    label: p('離差的變換', 'Transforming spread'),
    shortLabel: p('離差變換', 'Spread transform'),
    description: p('看看加、減、乘、除如何改變數據的散布。', 'See how linear operations y = ax + b affect spread.'),
    intro: p('平移（+b）不改變離差；乘以常數 a 時，分佈域、IQR 和標準差乘以 |a|，方差乘以 a²。', 'Shifting (+b) never changes spread. Scaling by a multiplies Range, IQR, and SD by |a|, and variance by a².'),
    intuition: p('全班同時加 b 分就像把整幅圖向右平移，人與人之間的差距完全不變，所以 IQR 和 σ 不變！但把分數乘以 a 倍，彼此間距拉闊 |a| 倍，方差因平方而變成 a² 倍！', 'Adding b slides the entire distribution sideways without changing gaps between points, so SD & IQR stay unchanged! Multiplying by a stretches all gaps by |a|, and variance scales by a²!'),
    note: p('乘以負數會逆轉數據次序，新的 Q₁ 來自原本的 Q₃，新的 Q₃ 來自原本的 Q₁。', 'A negative scale reverses order: new Q₁ comes from old Q₃ and new Q₃ comes from old Q₁.'),
    formula: p('\\sigma_y=|a|\\sigma_x,\\quad \\mathrm{IQR}_y=|a|\\mathrm{IQR}_x,\\quad \\sigma_y^2=a^2\\sigma_x^2', '\\sigma_y=|a|\\sigma_x,\\quad \\mathrm{IQR}_y=|a|\\mathrm{IQR}_x,\\quad \\sigma_y^2=a^2\\sigma_x^2'),
  },
  {
    id: 'unknownFrequency', category: 'both', icon: SlidersHorizontal,
    label: p('未知頻數極值', 'Unknown frequency'),
    shortLabel: p('未知頻數', 'Unknown freq'),
    description: p('拖動未知頻數，探索中位數條件下的最大與最小值。', 'Explore maximum and minimum values under a median condition.'),
    intro: p('逐一代入未知頻數，先找中間位置，再比較中位數與題目條件，最後比較合格情況的標準差。', 'Try integer frequencies, locate middle positions, check the median condition, and compare resulting standard deviations.'),
    intuition: p('HKDSE 必考題型：增加某數值的頻數會把「中位數位置」向該數值那邊拉扯，找出剛好踩線的臨界值就是最大／最小可能頻數！', 'Classic HKDSE problem: increasing a row’s frequency pulls the median position toward that value — finding the boundary values gives the min/max valid frequencies!'),
    note: p('適用於一個未知頻數的離散數據；系統會自動檢查搜尋是否涵蓋全部可能解。', 'Applies to discrete data with one unknown frequency; completeness is verified automatically.'),
    formula: p('\\sigma=\\sqrt{\\dfrac{\\sum f_i(x_i-\\bar{x})^2}{n}}', '\\sigma=\\sqrt{\\dfrac{\\sum f_i(x_i-\\bar{x})^2}{n}}'),
  },
  {
    id: 'charts', category: 'both', icon: BarChart3,
    label: p('統計圖表', 'Statistical graphs'),
    shortLabel: p('統計圖表', 'Graphs'),
    description: p('換個角度，從圖像看見數據的分佈。', 'See the distribution from a different perspective.'),
    intro: p('圖表與輸入數據同步更新，支援頻數圖／直方圖、盒鬚圖、點線圖、幹葉圖及累積頻數多邊形。', 'Graphs sync live with your data: frequency/histogram, box plot, dotplot, stem-and-leaf, and cumulative frequency.'),
    intuition: p('數字有時會騙人，畫出圖表一眼就看出對稱、偏態、雙峰和離群值！', 'Summary numbers can hide shape — plotting the data instantly reveals symmetry, skewness, clusters, and outliers!'),
    note: p('組距資料的原始個別數值未知；直方圖以「面積＝頻數、高＝頻數密度」繪製。', 'Individual values are unknown in class intervals; histograms encode frequency as bar area (height = frequency density).'),
    formula: p('n=\\sum f_i', 'n=\\sum f_i'),
  },
];

export const getTopic = (id: TopicId) => topics.find(t => t.id === id)!;
