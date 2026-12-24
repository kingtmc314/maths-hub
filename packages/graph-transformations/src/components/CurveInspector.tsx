import { Formula } from './Formula';
import { formatLinearLatex, numberToLatex } from '../lib/transforms';
import { tangentAt, type Marker } from '../lib/plotting';
import type { GraphAffine, SpecialTransform } from '../types';

interface Props {
  evaluator: (x: number) => number;
  transformed: (x: number) => number;
  affine: GraphAffine;
  specialTransform?: SpecialTransform;
  probeX: number;
  setProbeX: (x: number) => void;
  showProbe: boolean;
  setShowProbe: (show: boolean) => void;
  showTangent: boolean;
  setShowTangent: (show: boolean) => void;
  markers: Marker[];
  language: 'zh' | 'en';
  moving: boolean;
}

export function CurveInspector({
  evaluator, transformed, affine, specialTransform = 'none',
  probeX, setProbeX, showProbe, setShowProbe, showTangent, setShowTangent,
  markers, language, moving,
}: Props) {
  const t = (zh: string, en: string) => (language === 'zh' ? zh : en);
  const y = evaluator(probeX);
  let xResult = affine.ax * probeX + affine.bx;
  let yResult = affine.ay * y + affine.by;
  let mappingLatex = `(x,y)\\mapsto\\left(${formatLinearLatex(affine.ax, affine.bx, 'x')},\\;${formatLinearLatex(affine.ay, affine.by, 'y')}\\right)`;

  if (specialTransform === 'abs-y') {
    xResult = probeX;
    yResult = Math.abs(y);
    mappingLatex = `(x,y)\\mapsto\\left(x,\\;|y|\\right)`;
  } else if (specialTransform === 'abs-x') {
    xResult = probeX;
    yResult = evaluator(Math.abs(probeX));
    mappingLatex = `x\\ge 0:\\;(x,y)\\mapsto(x,y),\\quad x<0:\\;g(x)=f(-x)`;
  } else if (specialTransform === 'reciprocal') {
    xResult = probeX;
    yResult = Math.abs(y) < 1e-12 ? NaN : 1 / y;
    mappingLatex = `(x,y)\\mapsto\\left(x,\\;\\frac{1}{y}\\right)\\quad(y\\ne 0)`;
  }

  const tangent = tangentAt(transformed, xResult);
  const h = Math.max(1, Math.abs(xResult)) * 1e-4;
  const ym = transformed(xResult - h);
  const yc = transformed(xResult);
  const yp = transformed(xResult + h);
  const second = (yp - 2 * yc + ym) / (h * h);
  const finite = [ym, yc, yp].every(Number.isFinite);
  const curvatureNoise = 1e-5 * Math.max(1, Math.abs(yc));
  const shape = !finite || !tangent
    ? t('此點不可微或接近斷點', 'Non-differentiable or near break')
    : Math.abs(second) < curvatureNoise
      ? t('曲率接近零', 'Curvature ≈ 0')
      : second > 0 ? t('凹向上', 'Concave up') : t('凹向下', 'Concave down');

  return (
    <div className="gt-inspector">
      <div className="gt-probe-bar">
        <label className="gt-probe-num">
          <span>{t('追蹤點 x =', 'Track x =')}</span>
          <input
            type="number"
            step="0.5"
            value={probeX}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) setProbeX(v);
            }}
          />
        </label>
        <label className="gt-chk">
          <input type="checkbox" checked={showProbe} onChange={(e) => setShowProbe(e.target.checked)} />
          <span>{t('顯示 P → P′ 箭頭', 'Show P → P′ arrow')}</span>
        </label>
        <label className="gt-chk">
          <input type="checkbox" checked={showTangent} onChange={(e) => setShowTangent(e.target.checked)} />
          <span>{t('切線', 'Tangent')}</span>
        </label>
      </div>

      <div className="gt-proof-row">
        <Formula latex={mappingLatex} />
      </div>

      {Number.isFinite(y) && Number.isFinite(yResult) ? (
        <div className="gt-proof-row sub">
          <Formula
            latex={`P\\left(${numberToLatex(probeX)},\\,${numberToLatex(y)}\\right)\\;\\longrightarrow\\;P'\\left(${numberToLatex(xResult)},\\,${numberToLatex(yResult)}\\right)`}
          />
          {!moving && tangent && (
            <span className="gt-tan-pill">
              <Formula latex={`\\text{${t('切線', 'Tan')}}: y = ${formatLinearLatex(tangent.slope, tangent.intercept, 'x')}`} /> · {shape}
            </span>
          )}
        </div>
      ) : (
        <p className="gt-domain-warn">{t('此 x 超出定義域或為漸近線，無對應實數點。', 'Outside real domain or on an asymptote.')}</p>
      )}

      {markers.length > 0 && (
        <div className="gt-markers-strip">
          {markers.slice(0, 8).map((m) => (
            <span key={`${m.label}-${m.x}-${m.kind}`} className="gt-m-chip">
              <b>{m.label}</b> ({Number(m.x.toPrecision(4))}, {Number(m.y.toPrecision(4))})
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
