export type Lang = 'zh' | 'en';

export interface Translations {
  appTitle: string;
  tabCalc: string;
  tabWizard: string;
  tabBayes: string;
  tabFormulas: string;
}

export const translations: Record<Lang, Translations> = {
  zh: {
    appTitle: 'HKDSE 排列組合與概率',
    tabCalc: '計數計算器',
    tabWizard: '情境精靈',
    tabBayes: '條件概率與貝葉斯',
    tabFormulas: '公式',
  },
  en: {
    appTitle: 'HKDSE P&C & Probability Studio',
    tabCalc: 'Calculator',
    tabWizard: 'Scenario Wizard',
    tabBayes: 'Conditional & Bayes',
    tabFormulas: 'Formulas',
  },
};
