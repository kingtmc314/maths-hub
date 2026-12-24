import { describe, expect, it } from 'vitest';
import katex from 'katex';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import QuadraticGraph from '../client/src/components/QuadraticGraph';
import { analysis, derivation, exactRoots, generalEquation, rational, vertexEquation, type Topic, type Form } from '../client/src/lib/quadratic';

describe('quadratic analysis', () => {
  it('distinguishes two, one and no real intercepts', () => {
    expect(analysis(1,-4,3).roots).toEqual([1,3]);
    expect(analysis(-1,4,-4).roots).toEqual([2]);
    expect(analysis(2,4,5).roots).toEqual([]);
  });
  it('computes correct vertex, symmetric values, and every root across the control ranges', () => {
    for (let a=-3;a<=3;a+=.5) { if(a===0) continue;
      for (let b=-8;b<=8;b++) for (let c=-8;c<=8;c++) {
        const {h,k,roots}=analysis(a,b,c);
        const f=(x:number)=>a*x*x+b*x+c;
        expect(f(h)).toBeCloseTo(k,8);
        expect(f(h-1)).toBeCloseTo(f(h+1),8);
        roots.forEach(x=>expect(f(x)).toBeCloseTo(0,8));
        if(roots.length===2)expect((roots[0]+roots[1])/2).toBeCloseTo(h,8);
      }
    }
  });
  it('prints fractions and handles signed coefficients', () => {
    expect(rational(4/3)).toBe('\\frac{4}{3}');
    expect(rational(-1/2)).toBe('-\\frac{1}{2}');
    expect(generalEquation(-1,0,0)).toBe('y=-x^2');
    expect(vertexEquation(-2,-1,8)).toBe('y=-2\\left(x+1\\right)^2+8');
  });
  it('renders all generated explanations as valid LaTeX', () => {
    const topics:Topic[]=['opening','xint','yint','axis','extremum','vertex'];
    const forms:Form[]=['general','vertex'];
    for(const form of forms) for(const [a,b,c] of [[1,-4,3],[-1,4,-4],[2,4,5],[.5,-3,1]])
      for(const topic of topics) for(const lang of ['zh','en'] as const)
        for(const step of derivation(topic,form,a,b,c,lang)) expect(()=>katex.renderToString(step.formula,{throwOnError:true})).not.toThrow();
  });
  it('draws vertex-form curves when the expanded constant is a half integer', () => {
    const markup = renderToStaticMarkup(React.createElement(QuadraticGraph,{a:0.5,b:-1,c:-0.5,highlight:'vertex',lang:'zh'}));
    expect(markup).toContain('頂點 (1, -1)');
    expect(markup).toContain('y 截距: -1/2');
    expect(markup).toContain('x 截距');
    for (const a of [-3,-1.5,-0.5,0.5,1.5,3]) for (const h of [-3,-1,0,1,3]) for (const k of [-2,0,3]) {
      const b = -2*a*h, c = a*h*h+k;
      expect(()=>renderToStaticMarkup(React.createElement(QuadraticGraph,{a,b,c,highlight:'axis',lang:'en'}))).not.toThrow();
    }
  });
  it('starts zoomed out and expands the coordinate range without changing the vertex or roots', () => {
    const render = (zoom?:number) => renderToStaticMarkup(React.createElement(QuadraticGraph,{a:1,b:-4,c:3,highlight:'vertex',lang:'en',zoom}));
    const bounds = (html:string) => {
      const get = (name:string) => Number(html.match(new RegExp(`data-${name}="([^"]+)"`))?.[1]);
      return {xmin:get('x-min'),xmax:get('x-max'),ymin:get('y-min'),ymax:get('y-max')};
    };
    const close = bounds(render(1)), normal = bounds(render()), far = bounds(render(3.2));
    expect(normal.xmax-normal.xmin).toBeCloseTo((close.xmax-close.xmin)*1.8,8);
    expect(normal.ymax-normal.ymin).toBeCloseTo((close.ymax-close.ymin)*1.8,8);
    expect(far.xmax-far.xmin).toBeGreaterThan(normal.xmax-normal.xmin);
    expect(far.ymax-far.ymin).toBeGreaterThan(normal.ymax-normal.ymin);
    expect(normal.xmin).toBeLessThanOrEqual(0);
    expect(normal.xmax).toBeGreaterThanOrEqual(3);
    expect(normal.ymin).toBeLessThanOrEqual(-1);
    expect(normal.ymax).toBeGreaterThanOrEqual(3);
    expect(render()).toContain('Vertex (2, -1)');
    expect(render(3.2)).toContain('Vertex (2, -1)');
  });
  it('uses exact scalar intercepts, not coordinate pairs, in both languages and forms', () => {
    expect(exactRoots(1,-4,3).map(root=>root.latex)).toEqual(['1','3']);
    expect(exactRoots(1,0,-2).map(root=>root.latex)).toEqual(['-\\sqrt{2}','\\sqrt{2}']);
    expect(exactRoots(1,1,-1).map(root=>root.latex)).toEqual(['\\frac{-1-\\sqrt{5}}{2}','\\frac{-1+\\sqrt{5}}{2}']);
    expect(exactRoots(-1,4,-4).map(root=>root.latex)).toEqual(['2']);
    expect(exactRoots(1,0,1)).toEqual([]);
    for (const form of ['general','vertex'] as const) for (const lang of ['zh','en'] as const) {
      const xSteps = derivation('xint',form,1,0,-2,lang);
      expect(xSteps.at(-1)?.formula).toBe('-\\sqrt{2},\\quad \\sqrt{2}');
      const ySteps = derivation('yint',form,1,0,-2,lang);
      expect(ySteps.at(-1)?.formula).toBe('-2');
      expect(xSteps.at(-1)?.title).not.toMatch(/point|交點/i);
      expect(ySteps.at(-1)?.title).not.toMatch(/point|交點/i);
      expect(derivation('vertex',form,1,-4,3,lang).at(-1)?.formula).toContain('\\left(2,\\,-1\\right)');
    }
    const markup = renderToStaticMarkup(React.createElement(QuadraticGraph,{a:1,b:0,c:-2,highlight:'xint',lang:'zh'}));
    expect(markup).toContain('x 截距: -√2  ·  √2');
    expect(markup).toContain('y 截距: -2');
    expect(markup).not.toContain('x 截距: (');
    expect(markup).not.toContain('y 截距: (');
  });
  it('computes exact root expressions across the supported coefficient ranges', () => {
    const value = (text:string) => {
      const expression = text.replace(/(\d)√/g,'$1*√').replace(/√(\d+)/g,'Math.sqrt($1)');
      return Function(`"use strict"; return (${expression});`)() as number;
    };
    for (let a=-3;a<=3;a+=0.5) { if (a===0) continue;
      for (let b=-8;b<=8;b++) for (let c=-8;c<=8;c+=0.5) {
        const numerical = analysis(a,b,c).roots;
        const exact = exactRoots(a,b,c);
        expect(exact).toHaveLength(numerical.length);
        exact.forEach((root,index)=>expect(value(root.text)).toBeCloseTo(numerical[index],8));
      }
    }
  });
});
