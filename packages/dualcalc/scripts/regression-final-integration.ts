import assert from 'node:assert/strict';
import { Calculator } from '../client/src/engine/calculator';
import { formattedNumberText } from '../client/src/engine/numeric';
import { PROGRAMS } from '../shared/programs';
import { buildLcdView } from '../client/src/components/calculator/Display';

let passed = 0, failed = 0;
function check(name: string, fn: () => void) {
  try { fn(); passed++; console.log('PASS', name); }
  catch (e) { failed++; process.exitCode = 1; console.error('FAIL', name, e); }
}
const number = (c: Calculator) => c.state.result?.kind === 'real' ? c.state.result.value.toString() : undefined;
const ans = (c: Calculator) => c.state.ans.kind === 'real' ? c.state.ans.value.toString() : undefined;
const program = (id: string) => PROGRAMS.find(p => p.id === id)!;

for (const id of ['date-shift', 'eq-cubic-full']) {
  check(`${id}: physical model-switch RUN refuses total capacity before setup`, () => {
    const c = new Calculator('fx-50FHII'), p = program(id);
    assert.ok(c.saveProgram('P1', p.code, 'COMP').ok);
    c.setModel('fx-3650PII'); c.state.display.angle = 'RAD'; c.state.display.display = 'SCI';
    const display = { ...c.state.display }, before = ans(c);
    c.press('prog'); c.press('1');
    assert.equal(c.state.error, 'Memory ERROR'); assert.equal(c.state.programStatus, 'failed');
    assert.equal(c.state.running, null); assert.deepEqual(c.state.display, display); assert.equal(ans(c), before);
    assert.match(c.state.auxText!, /超出容量估算/); assert.equal(c.state.programSlots.P1.code, p.code);
    assert.match(c.programInfo('P1').error!, /超出容量估算/);
  });
  check(`${id}: returning to larger model retains and runs the same source`, () => {
    const c = new Calculator('fx-50FHII'), p = program(id);
    assert.ok(c.saveProgram('P1', p.code, 'COMP').ok); c.setModel('fx-3650PII'); c.runProgram('P1');
    c.setModel('fx-50FHII'); c.runProgram('P1'); assert.equal(c.state.error, null);
    assert.equal(c.state.running?.waiting, 'prompt'); assert.equal(c.state.programSlots.P1.code, p.code); c.stopRun();
  });
}
check('RUN guards shared total even when each individual slot fits 390 B', () => {
  const c = new Calculator('fx-50FHII'), source = '1→A:'.repeat(50) + '1◢';
  const bytes = c.prepareProgram(source, 'COMP').bytes; assert.ok(bytes < 390 && bytes * 2 > 390 && bytes * 2 <= 680);
  assert.ok(c.saveProgram('P1', source, 'COMP').ok); assert.ok(c.saveProgram('P2', source, 'COMP').ok);
  c.setModel('fx-3650PII'); c.runProgram('P1'); assert.equal(c.state.error, 'Memory ERROR'); assert.equal(c.state.running, null);
  c.deleteProgram('P2'); c.runProgram('P1'); assert.equal(c.state.error, null); assert.equal(number(c), '1'); c.stopRun();
});
check('website serializer retains negative scientific exponent', () => assert.equal(formattedNumberText({main:'1', scientific:true, exponent:'−20'}), '1×10^−20'));
check('website serializer retains positive scientific exponent', () => assert.equal(formattedNumberText({main:'2.5', scientific:true, exponent:'12'}), '2.5×10^12'));
check('website serializer retains base suffix and ordinary text', () => assert.equal(formattedNumberText({main:'2B', scientific:false, suffix:'h'}), '2Bh'));
check('ordinary calculation history retains scientific exponent', () => {
  const c = new Calculator('fx-3650PII'); c.setExpression('1e-20'); c.press('exe');
  assert.equal(c.state.history[0].result, '1×10^−20'); assert.equal(c.state.resultText?.exponent, '−20');
});
check('FMLA tiny result button, note and history retain scientific exponent', () => {
  const c = new Calculator('fx-50FHII'); c.press('fmla'); c.press('0'); c.press('6');
  for (const value of [1e-6, 1e-6, 100]) { c.setExpression(String(value)); c.press('exe'); }
  assert.equal(c.state.error, null); assert.equal(c.state.resultText?.exponent, '−07');
  assert.match(c.state.formulaRun!.outputs![0].value, /×10\^−07 N$/);
  assert.match(c.state.auxText!, /×10\^−07 N$/); assert.match(c.state.history[0].result, /×10\^−07$/);
});
check('full cubic tiny root output list keeps exponent, unlike degree output', () => {
  const c = new Calculator('fx-50FHII'), p = program('eq-cubic-full'); assert.ok(c.saveProgram('P1', p.code, 'COMP').ok);
  c.runProgram('P1'); for (const value of [0, 0, 1, -1e-20]) { assert.equal(c.state.running?.waiting, 'prompt'); c.setExpression(String(value)); c.press('exe'); }
  assert.equal(c.state.running?.output[0].text, '1'); c.press('exe');
  assert.equal(c.state.running?.output[1].text, '1×10^−20'); assert.equal(c.state.resultText?.exponent, '−20'); c.stopRun();
});
for (const subtract of [false, true]) {
  check(`DMS failed M${subtract ? '−' : '+'} leaves M, Ans, result and display intact`, () => {
    const c = new Calculator('fx-3650PII'); c.setExpression('1'); c.press('exe'); c.press('dms');
    const old = { ans:ans(c), result:number(c), M:c.state.variables.M, memory:c.state.memory, display:c.state.resultText, settings:{...c.state.display} };
    c.setExpression('10000000'); if(subtract)c.press('shift'); c.press('mplus');
    assert.equal(c.state.error, 'Math ERROR'); assert.equal(ans(c), old.ans); assert.equal(number(c), old.result);
    assert.deepEqual(c.state.variables.M, old.M); assert.deepEqual(c.state.memory, old.memory);
    assert.deepEqual(c.state.resultText, old.display); assert.deepEqual(c.state.display, old.settings);
  });
}
check('DMS failed physical recall is atomic and clears pending RCL', () => {
  const c = new Calculator('fx-3650PII'); c.setExpression('10000000'); c.press('exe'); c.press('shift'); c.press('rcl'); c.press('neg');
  c.setExpression('1'); c.press('exe'); c.press('dms'); const previous = { ans:ans(c), result:number(c), text:c.state.resultText };
  c.press('rcl'); c.press('neg'); assert.equal(c.state.error, 'Math ERROR'); assert.equal(ans(c), previous.ans);
  assert.equal(number(c), previous.result); assert.deepEqual(c.state.resultText, previous.text); assert.equal(c.state.pendingRecall, false);
  assert.equal(c.state.variables.A.kind === 'real' && c.state.variables.A.value.toString(), '10000000');
});
for (const source of ['10000000°0°0°', '-10000000°0°0°', '9999999°60°0°']) {
  check(`valid large component input uses a safe decimal presentation: ${source}`, () => {
    const c = new Calculator('fx-3650PII'); c.setExpression(source); c.press('exe'); assert.equal(c.state.error, null);
    assert.equal(number(c), source.startsWith('-') ? '-10000000' : '10000000'); assert.equal(ans(c), number(c));
    assert.equal(c.state.display.dms, false); assert.doesNotMatch(c.state.resultText!.main, /°/);
    assert.match(c.state.auxText!, /真機呈現待核實/); assert.doesNotMatch(buildLcdView(c).line2, /ERROR/);
    c.press('dms'); assert.equal(c.state.error, 'Math ERROR'); assert.equal(c.state.display.dms, false);
  });
}
check('restored persisted smaller-model slots also refuse over-capacity RUN', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const entries = new Map<string, string>();
  const storage = { getItem:(key:string)=>entries.get(key) ?? null, setItem:(key:string,value:string)=>entries.set(key,value) };
  Object.defineProperty(globalThis, 'localStorage', { value:storage, configurable:true });
  try {
    const c = new Calculator('fx-50FHII'), p = program('date-shift');
    assert.ok(c.saveProgram('P1', p.code, 'COMP').ok); c.setModel('fx-3650PII');
    const restored = new Calculator('fx-50FHII'); assert.equal(restored.state.model, 'fx-3650PII');
    assert.equal(restored.state.programSlots.P1.code, p.code); restored.press('prog'); restored.press('1');
    assert.equal(restored.state.error, 'Memory ERROR'); assert.equal(restored.state.running, null);
    assert.match(restored.programInfo('P1').error!, /533\/390 B/);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
check('component-input repair does not enable nonnative dms() source syntax', () => {
  const c = new Calculator('fx-3650PII'); c.setExpression('7'); c.press('exe');
  c.setExpression('dms(10000000,0,0)'); c.press('exe');
  assert.equal(c.state.error, 'Syntax ERROR'); assert.equal(ans(c), '7');
});
console.log(JSON.stringify({passed, failed, hardwareVerified:false, exactDmsOverflowPresentationVerified:false}));
