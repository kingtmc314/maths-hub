import { UnitCircleModule } from './unit-circle/UnitCircleModule.jsx';
import { TransformationsModule } from './transformations/TransformationsModule.jsx';
import { CompoundAngleModule } from './compound/CompoundAngleModule.jsx';
import { SumToProductModule } from './superposition/SumToProductModule.jsx';
import { LimitModule } from './limit/LimitModule.jsx';
import { ExamStudioModule } from './exam/ExamStudioModule.jsx';

export const MODULES = [
  {
    id: 'unit-circle',
    no: '01',
    icon: 'circle',
    titleZh: '單位圓與六大函數',
    titleEn: 'Unit Circle & Six Functions',
    shortZh: '單位圓',
    shortEn: 'Unit Circle',
    Component: UnitCircleModule,
  },
  {
    id: 'transformations',
    no: '02',
    icon: 'wave',
    titleZh: '圖像變換',
    titleEn: 'Graph Transformations',
    shortZh: '圖像變換',
    shortEn: 'Transforms',
    Component: TransformationsModule,
  },
  {
    id: 'compound-angle',
    no: '03',
    icon: 'triangle',
    titleZh: '複角與倍角',
    titleEn: 'Compound & Multiple Angles',
    shortZh: '複角倍角',
    shortEn: 'Compound',
    Component: CompoundAngleModule,
  },
  {
    id: 'sum-to-product',
    no: '04',
    icon: 'superpose',
    titleZh: '和差化積與疊加',
    titleEn: 'Sum↔Product & Beats',
    shortZh: '和差化積',
    shortEn: 'Sum↔Prod',
    Component: SumToProductModule,
  },
  {
    id: 'limit',
    no: '05',
    icon: 'limit',
    titleZh: '重要極限 sinθ/θ',
    titleEn: 'Limit sinθ/θ',
    shortZh: '極限 sinθ/θ',
    shortEn: 'Limit sinθ/θ',
    Component: LimitModule,
  },
  {
    id: 'exam',
    no: '06',
    icon: 'exam',
    titleZh: 'DSE 解題與方程求解',
    titleEn: 'Exam & Equation Solver',
    shortZh: '解題 · 求解器',
    shortEn: 'Exam & Solver',
    Component: ExamStudioModule,
  },
];
