import type { Optimisation } from "./linear-programming";
import type { Locale } from "./locale";

export interface WorkspacePreset {
  objective: string;
  constraints: string[];
  optimisation: Optimisation;
}

export type TemplateCategory = "profit" | "cost" | "allocation";

export interface ProblemTemplate extends WorkspacePreset {
  id: string;
  category: TemplateCategory;
  discrete: boolean;
  copy: Record<
    Locale,
    {
      title: string;
      subtitle: string;
      scenario: string;
      variables: [string, string];
      constraintReasons: string[];
      teachingNote: string;
    }
  >;
}

const continuousNoteZh =
  "幾何法求解的是連續模型；公斤或時數可取分數，不需取整。";
const continuousNoteEn =
  "The geometric method solves a continuous model; kilograms or hours may be fractional and need not be rounded.";
const discreteNoteZh =
  "幾何法先求解連續模型。本題的連續最優點剛好是整數，也符合件數限制；一般題目的分數頂點不可隨便四捨五入，必須另行檢查整數可行解。";
const discreteNoteEn =
  "The geometric method first solves a continuous model. In this example the continuous optimum is integral and satisfies the whole-unit requirement; do not simply round fractional vertices in general problems, but check integer feasible solutions separately.";

/** Original DSE-style teaching examples, not reproduced past-paper questions. */
export const problemTemplates: ProblemTemplate[] = [
  {
    id: "two-products",
    category: "profit",
    discrete: false,
    objective: "P = 3x + 2y",
    constraints: ["x + y ≤ 8", "2x + y ≤ 12", "x ≥ 0", "y ≥ 0"],
    optimisation: "max",
    copy: {
      "zh-HK": {
        title: "兩種產品的利潤",
        subtitle: "原創 DSE 風格 · 資源上限與最大利潤",
        scenario:
          "設 x、y 分別為產品A、B的產量（kg）。每 kg 產品A需 1 kg 原料及 2 小時工時；每 kg 產品B需 1 kg 原料及 1 小時工時。原料最多有 8 kg，工時最多有 12 小時。產品A、B每 kg 的利潤分別為 3 元、2 元，產量不可為負。求最大總利潤 P。",
        variables: ["產品A的產量（kg）", "產品B的產量（kg）"],
        constraintReasons: [
          "兩種產品每 kg 均需 1 kg 原料，原料總用量不得超過 8 kg。",
          "產品A、B每 kg 分別需 2、1 小時，總工時不得超過 12 小時。",
          "產品A的產量不得少於 0 kg。",
          "產品B的產量不得少於 0 kg。",
        ],
        teachingNote: `${continuousNoteZh} 比較可行域各頂點的總利潤，留意兩條資源邊界的交點。`,
      },
      en: {
        title: "Profit from two products",
        subtitle: "Original DSE-style · Resource limits and maximum profit",
        scenario:
          "Let x and y be the kilograms of products A and B respectively. Each kg of A requires 1 kg of raw material and 2 labour hours; each kg of B requires 1 kg of raw material and 1 labour hour. At most 8 kg of raw material and 12 labour hours are available. Profit per kg is $3 for A and $2 for B, and production cannot be negative. Find the maximum total profit P.",
        variables: [
          "Production of product A (kg)",
          "Production of product B (kg)",
        ],
        constraintReasons: [
          "Both products require 1 kg of raw material per kg; total usage must not exceed 8 kg.",
          "A and B require 2 and 1 labour hours per kg respectively; total labour must not exceed 12 hours.",
          "Production of A must be at least 0 kg.",
          "Production of B must be at least 0 kg.",
        ],
        teachingNote: `${continuousNoteEn} Compare profit at every feasible vertex, including the intersection of the resource boundaries.`,
      },
    },
  },
  {
    id: "cost-threshold",
    category: "cost",
    discrete: false,
    objective: "C = 4x + 3y",
    constraints: [
      "x + y ≥ 6",
      "x + 2y ≥ 10",
      "x ≤ 8",
      "y ≤ 8",
      "x ≥ 0",
      "y ≥ 0",
    ],
    optimisation: "min",
    copy: {
      "zh-HK": {
        title: "最低服務成本",
        subtitle: "原創 DSE 風格 · 最低要求與成本最小化",
        scenario:
          "設 x、y 分別為服務A、B的時數。總服務時間至少為 6 小時。每小時服務A、B分別完成 1、2 個工作單位，合共至少須完成 10 個工作單位。服務A、B各最多可安排 8 小時，每小時費用分別為 4 元、3 元，時數不可為負。求最低總成本 C。",
        variables: ["服務A的時數（小時）", "服務B的時數（小時）"],
        constraintReasons: [
          "兩種服務的總時間至少須達 6 小時。",
          "服務A、B每小時分別完成 1、2 個工作單位，總量至少須達 10 個。",
          "服務A最多可安排 8 小時。",
          "服務B最多可安排 8 小時。",
          "服務A的時數不得少於 0 小時。",
          "服務B的時數不得少於 0 小時。",
        ],
        teachingNote: `${continuousNoteZh} 「至少」對應大於或等於；最低成本不一定出現在兩條最低要求邊界的交點。`,
      },
      en: {
        title: "Minimum service cost",
        subtitle:
          "Original DSE-style · Minimum requirements and cost minimisation",
        scenario:
          "Let x and y be the hours of services A and B respectively. At least 6 service hours are required in total. A and B complete 1 and 2 work units per hour respectively, and at least 10 work units must be completed in total. Each service can be booked for at most 8 hours. Hourly costs are $4 for A and $3 for B, and hours cannot be negative. Find the minimum total cost C.",
        variables: ["Hours of service A (hours)", "Hours of service B (hours)"],
        constraintReasons: [
          "The combined service time must be at least 6 hours.",
          "A and B complete 1 and 2 work units per hour respectively; at least 10 units are required in total.",
          "Service A can be booked for at most 8 hours.",
          "Service B can be booked for at most 8 hours.",
          "Hours of service A must be at least 0 hours.",
          "Hours of service B must be at least 0 hours.",
        ],
        teachingNote: `${continuousNoteEn} 'At least' means greater than or equal to; minimum cost need not occur at the intersection of the minimum-requirement boundaries.`,
      },
    },
  },
  {
    id: "seating",
    category: "allocation",
    discrete: true,
    objective: "R = 4x + 3y",
    constraints: ["x + y ≤ 7", "2x + y ≤ 10", "x ≥ 0", "y ≥ 0"],
    optimisation: "max",
    copy: {
      "zh-HK": {
        title: "座位與套票分配",
        subtitle: "原創 DSE 風格 · 套票上限與座位分配",
        scenario:
          "設 x、y 分別為雙人、單人套票的售出套數，必須為非負整數。活動最多接受 7 套套票訂單，並有 10 個座位。每套雙人套票佔 2 個座位，每套單人套票佔 1 個座位；售價分別為 4 元、3 元。求最大總收入 R。",
        variables: ["雙人套票的售出數量（套）", "單人套票的售出數量（套）"],
        constraintReasons: [
          "雙人與單人套票合共最多可售出 7 套。",
          "每套雙人、單人套票分別佔 2、1 個座位，總用量不得超過 10 個座位。",
          "雙人套票的售出數量不得少於 0 套。",
          "單人套票的售出數量不得少於 0 套。",
        ],
        teachingNote: `${discreteNoteZh} 套票訂單上限與座位上限是兩種不同的限制。`,
      },
      en: {
        title: "Seats and ticket-package allocation",
        subtitle: "Original DSE-style · Package limits and seat allocation",
        scenario:
          "Let x and y be the numbers of two-person and one-person ticket packages sold respectively; both must be non-negative integers. The event accepts at most 7 package orders and has 10 seats. Each two-person package uses 2 seats and each one-person package uses 1 seat; their prices are $4 and $3 respectively. Find the maximum total revenue R.",
        variables: [
          "Two-person ticket packages sold (packages)",
          "One-person ticket packages sold (packages)",
        ],
        constraintReasons: [
          "At most 7 two-person and one-person packages may be sold in total.",
          "Two-person and one-person packages use 2 and 1 seats respectively; total usage must not exceed 10 seats.",
          "The number of two-person packages sold must be at least 0.",
          "The number of one-person packages sold must be at least 0.",
        ],
        teachingNote: `${discreteNoteEn} The package-order limit and seat limit are different constraints.`,
      },
    },
  },
  {
    id: "production-mix",
    category: "profit",
    discrete: false,
    objective: "P = 5x + 4y",
    constraints: ["2x + y ≤ 9", "x + 2y ≤ 8", "x ≥ 0", "y ≥ 0"],
    optimisation: "max",
    copy: {
      "zh-HK": {
        title: "原料與工時的生產組合",
        subtitle: "原創 DSE 風格 · 連續產量與兩種資源",
        scenario:
          "設 x、y 分別為混合產品A、B的產量（kg）。每 kg 產品A需 2 kg 原料及 1 小時工時；每 kg 產品B需 1 kg 原料及 2 小時工時。原料最多有 9 kg，工時最多有 8 小時。產品A、B每 kg 的利潤分別為 5 元、4 元，產量不可為負且可含分數。求最大總利潤 P。",
        variables: ["混合產品A的產量（kg）", "混合產品B的產量（kg）"],
        constraintReasons: [
          "產品A、B每 kg 分別需 2、1 kg 原料，原料總用量不得超過 9 kg。",
          "產品A、B每 kg 分別需 1、2 小時，總工時不得超過 8 小時。",
          "混合產品A的產量不得少於 0 kg。",
          "混合產品B的產量不得少於 0 kg。",
        ],
        teachingNote: `${continuousNoteZh} 原料與工時邊界相交於分數座標；這是可實現的公斤產量，不是整數件數。`,
      },
      en: {
        title: "Production mix with material and labour",
        subtitle:
          "Original DSE-style · Continuous production and two resources",
        scenario:
          "Let x and y be the kilograms of blended products A and B respectively. Each kg of A requires 2 kg of raw material and 1 labour hour; each kg of B requires 1 kg of raw material and 2 labour hours. At most 9 kg of raw material and 8 labour hours are available. Profit per kg is $5 for A and $4 for B. Production cannot be negative and may be fractional. Find the maximum total profit P.",
        variables: [
          "Production of blended product A (kg)",
          "Production of blended product B (kg)",
        ],
        constraintReasons: [
          "A and B require 2 and 1 kg of raw material per kg respectively; total usage must not exceed 9 kg.",
          "A and B require 1 and 2 labour hours per kg respectively; total labour must not exceed 8 hours.",
          "Production of blended product A must be at least 0 kg.",
          "Production of blended product B must be at least 0 kg.",
        ],
        teachingNote: `${continuousNoteEn} The material and labour boundaries intersect at fractional coordinates; these are achievable kilogram amounts, not whole-unit counts.`,
      },
    },
  },
  {
    id: "minimum-orders",
    category: "profit",
    discrete: true,
    objective: "P = 5x + 6y",
    constraints: ["x ≥ 2", "y ≥ 1", "x + 2y ≤ 12", "x ≤ 6", "x ≥ 0", "y ≥ 0"],
    optimisation: "max",
    copy: {
      "zh-HK": {
        title: "最低訂單與生產上限",
        subtitle: "原創 DSE 風格 · 訂單下限、工時及最大利潤",
        scenario:
          "設 x、y 分別為產品A、B的生產件數，必須為非負整數。已接訂單要求至少生產 2 件A及 1 件B。每件A、B分別需 1、2 小時工時，最多有 12 小時；產品A最多可生產 6 件。每件A、B的利潤分別為 5 元、6 元。求最大總利潤 P。",
        variables: ["產品A的生產數量（件）", "產品B的生產數量（件）"],
        constraintReasons: [
          "產品A的已接訂單至少為 2 件。",
          "產品B的已接訂單至少為 1 件。",
          "每件A、B分別需 1、2 小時，總工時不得超過 12 小時。",
          "產品A的生產上限為 6 件。",
          "產品A的生產數量不得少於 0 件。",
          "產品B的生產數量不得少於 0 件。",
        ],
        teachingNote: `${discreteNoteZh} 先以最低訂單排除不合要求的區域，再比較工時及生產上限上的可行頂點。`,
      },
      en: {
        title: "Minimum orders and a production cap",
        subtitle:
          "Original DSE-style · Order minima, labour and maximum profit",
        scenario:
          "Let x and y be the numbers of products A and B produced respectively; both must be non-negative integers. Accepted orders require at least 2 units of A and 1 unit of B. Each unit of A and B needs 1 and 2 labour hours respectively, with at most 12 hours available. At most 6 units of A may be produced. Profit per unit is $5 for A and $6 for B. Find the maximum total profit P.",
        variables: [
          "Production of product A (units)",
          "Production of product B (units)",
        ],
        constraintReasons: [
          "Accepted orders require at least 2 units of A.",
          "Accepted orders require at least 1 unit of B.",
          "A and B need 1 and 2 labour hours per unit respectively; total labour must not exceed 12 hours.",
          "The production cap for A is 6 units.",
          "Production of A must be at least 0 units.",
          "Production of B must be at least 0 units.",
        ],
        teachingNote: `${discreteNoteEn} First exclude regions that fail the minimum orders, then compare feasible vertices on the labour and production-cap boundaries.`,
      },
    },
  },
  {
    id: "nutrition-blend",
    category: "cost",
    discrete: false,
    objective: "C = 2x + 3y",
    constraints: ["2x + y ≥ 7", "x + 3y ≥ 8", "x ≥ 0", "y ≥ 0"],
    optimisation: "min",
    copy: {
      "zh-HK": {
        title: "飼料營養混合",
        subtitle: "原創 DSE 風格 · 營養下限與最低成本",
        scenario:
          "設 x、y 分別為飼料A、B的用量（kg）。每 kg 飼料A提供 2 個蛋白質營養單位及 1 個纖維營養單位；每 kg 飼料B提供 1 個蛋白質營養單位及 3 個纖維營養單位。混合飼料至少須有 7 個蛋白質營養單位及 8 個纖維營養單位。A、B每 kg 的成本分別為 2 元、3 元，用量不可為負且可含分數，沒有額外重量上限。求最低總成本 C。",
        variables: ["飼料A的用量（kg）", "飼料B的用量（kg）"],
        constraintReasons: [
          "飼料A、B每 kg 分別提供 2、1 個蛋白質營養單位，總量至少須達 7 個。",
          "飼料A、B每 kg 分別提供 1、3 個纖維營養單位，總量至少須達 8 個。",
          "飼料A的用量不得少於 0 kg。",
          "飼料B的用量不得少於 0 kg。",
        ],
        teachingNote: `${continuousNoteZh} 可行域雖然無界，但正的單位成本仍可給出有限的最小值；不用為了畫圖而加上額外重量上限。`,
      },
      en: {
        title: "Nutritional feed blend",
        subtitle: "Original DSE-style · Nutrient minima and minimum cost",
        scenario:
          "Let x and y be the kilograms of feeds A and B used respectively. Each kg of A provides 2 protein nutrient units and 1 fibre nutrient unit; each kg of B provides 1 protein nutrient unit and 3 fibre nutrient units. The blend must provide at least 7 protein nutrient units and 8 fibre nutrient units. Cost per kg is $2 for A and $3 for B. Amounts cannot be negative and may be fractional, with no additional weight cap. Find the minimum total cost C.",
        variables: ["Amount of feed A (kg)", "Amount of feed B (kg)"],
        constraintReasons: [
          "A and B provide 2 and 1 protein nutrient units per kg respectively; at least 7 units are required in total.",
          "A and B provide 1 and 3 fibre nutrient units per kg respectively; at least 8 units are required in total.",
          "The amount of feed A must be at least 0 kg.",
          "The amount of feed B must be at least 0 kg.",
        ],
        teachingNote: `${continuousNoteEn} An unbounded feasible region can still have a finite minimum with positive unit costs; do not add an extra weight cap merely to draw the graph.`,
      },
    },
  },
  {
    id: "sales-ratio",
    category: "profit",
    discrete: true,
    objective: "P = 6x + 5y",
    constraints: ["x ≤ 2y", "x + y ≤ 6", "y ≤ 4", "x ≥ 0", "y ≥ 0"],
    optimisation: "max",
    copy: {
      "zh-HK": {
        title: "產品比例與銷售上限",
        subtitle: "原創 DSE 風格 · 比例限制與最大利潤",
        scenario:
          "設 x、y 分別為產品A、B的售出件數，必須為非負整數。產品A的售出數量不得超過產品B的 2 倍；兩種產品合共最多可售出 6 件，而產品B最多可售出 4 件。每件A、B的利潤分別為 6 元、5 元。求最大總利潤 P。",
        variables: ["產品A的售出數量（件）", "產品B的售出數量（件）"],
        constraintReasons: [
          "產品A的售出數量不得超過產品B的 2 倍。",
          "兩種產品的總銷售上限為 6 件。",
          "產品B的銷售上限為 4 件。",
          "產品A的售出數量不得少於 0 件。",
          "產品B的售出數量不得少於 0 件。",
        ],
        teachingNote: `${discreteNoteZh} 比例限制應寫成變數之間的不等式，不能誤當成固定件數上限。`,
      },
      en: {
        title: "Product ratio and sales caps",
        subtitle: "Original DSE-style · Ratio restriction and maximum profit",
        scenario:
          "Let x and y be the numbers of products A and B sold respectively; both must be non-negative integers. Sales of A must not exceed 2 times sales of B. At most 6 units may be sold in total, and at most 4 units of B may be sold. Profit per unit is $6 for A and $5 for B. Find the maximum total profit P.",
        variables: ["Sales of product A (units)", "Sales of product B (units)"],
        constraintReasons: [
          "Sales of A must not exceed 2 times sales of B.",
          "The total sales cap for both products is 6 units.",
          "The sales cap for B is 4 units.",
          "Sales of A must be at least 0 units.",
          "Sales of B must be at least 0 units.",
        ],
        teachingNote: `${discreteNoteEn} Write a ratio restriction as an inequality between variables, not as a fixed unit cap.`,
      },
    },
  },
];

export const classicPreset = problemTemplates[0];
