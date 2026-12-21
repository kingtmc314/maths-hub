/*
 * 解題步驟控制：在 base.js、solutions.js 之後及 app.js 之前，
 * 置於同一個 closure，並移除 solutions.js 中原有的 renderSolution。
 * 對外介面：renderSolution()；讀取 S.id、S.cfg、S.lang、S.showAnswer、S.quiz
 * 及 solutionFor()，使用 $、tr、esc、texHTML、renderMathIn 排版。
 * 切換 S.lang 後呼叫 renderSolution()（或呼叫包含它的 renderContent()）。
 * 課堂模式由第一步開始；小測從隱藏狀態揭曉時顯示全部。
 */
const animatedSolutionController = (() => {
  const STEP_DELAY = 1600;
  const state = {
    target: null,
    refs: null,
    signature: null,
    visible: null,
    quiz: null,
    lang: null,
    data: null,
    shown: 0,
    playing: false,
    timer: null,
    generation: 0
  };

  function signature() {
    // P、畫布播放狀態及軌跡殘影並不影響推導，故不納入簽名。
    return JSON.stringify([S.id, S.cfg, S.lang]);
  }

  function stop() {
    state.generation += 1;
    if (state.timer !== null) clearTimeout(state.timer);
    state.timer = null;
    state.playing = false;
  }

  function mount(target) {
    stop();
    state.target = target;
    state.signature = null;
    state.visible = null;
    state.quiz = null;
    state.lang = null;
    state.data = null;
    state.shown = 0;
    target.innerHTML = `
      <div class="solution-progress" role="status" aria-live="polite" aria-atomic="true"></div>
      <div class="solution-controls" role="group">
        <button type="button" class="solution-control solution-control-play" data-solution-action="play" aria-controls="solutionWorkingArea"></button>
        <button type="button" class="solution-control" data-solution-action="previous" aria-controls="solutionWorkingArea"></button>
        <button type="button" class="solution-control" data-solution-action="next" aria-controls="solutionWorkingArea"></button>
        <button type="button" class="solution-control" data-solution-action="all" aria-controls="solutionWorkingArea"></button>
      </div>
      <div class="solution-working" id="solutionWorkingArea"></div>`;
    state.refs = {
      progress: target.querySelector('.solution-progress'),
      controls: target.querySelector('.solution-controls'),
      working: target.querySelector('.solution-working'),
      play: target.querySelector('[data-solution-action="play"]'),
      previous: target.querySelector('[data-solution-action="previous"]'),
      next: target.querySelector('[data-solution-action="next"]'),
      all: target.querySelector('[data-solution-action="all"]'),
      steps: null,
      result: null
    };
    target.addEventListener('click', handleClick);
  }

  function updateControls() {
    const refs = state.refs;
    const available = state.visible && state.data;
    const total = available ? state.data.steps.length : 0;
    const complete = available && state.shown >= total;
    const progressText = available
      ? tr(`步驟 ${state.shown} / ${total}${complete ? ' · 推導完成' : ''}`,
           `Steps ${state.shown} / ${total}${complete ? ' · Derivation complete' : ''}`)
      : tr('步驟 — / —', 'Steps — / —');
    // 不重寫相同的文字，以免頻繁 renderContent 造成無謂的朗讀。
    if (refs.progress.textContent !== progressText) refs.progress.textContent = progressText;
    refs.controls.setAttribute('aria-label', tr('推導步驟控制', 'Derivation step controls'));
    refs.play.textContent = state.playing ? tr('暫停播放', 'Pause') : tr('自動播放', 'Auto-play');
    refs.play.setAttribute('aria-label', state.playing
      ? tr('暫停推導播放', 'Pause derivation playback')
      : tr('自動播放推導步驟', 'Auto-play derivation steps'));
    refs.previous.textContent = tr('上一步', 'Previous');
    refs.previous.setAttribute('aria-label', tr('顯示上一步推導', 'Show previous derivation step'));
    refs.next.textContent = tr('下一步', 'Next');
    refs.next.setAttribute('aria-label', tr('顯示下一步推導', 'Show next derivation step'));
    refs.all.textContent = tr('顯示全部', 'Show all');
    refs.all.setAttribute('aria-label', tr('立即顯示全部推導及答案', 'Show all derivation steps and the answer now'));

    const controls = [
      [refs.play, !available || (!state.playing && complete)],
      [refs.previous, !available || state.shown <= 1],
      [refs.next, !available || complete],
      // 即使最後一步正進場，仍可按此鈕立即結束動畫。
      [refs.all, !available]
    ];
    controls.forEach(([button, unavailable]) => {
      // 邊界採用 aria-disabled 而非 disabled，避免操作後鍵盤焦點消失。
      // 隱藏答案時則真正停用所有控制，並清除計時器。
      button.disabled = !available;
      button.setAttribute('aria-disabled', String(!!unavailable));
    });
  }

  function makeStep(step, index, animate) {
    const row = document.createElement('div');
    row.className = 'working-step' + (animate ? ' solution-enter' : '');
    row.innerHTML = `<span class="step-number" aria-hidden="true">${index + 1}</span><div class="step-body"><span class="solution-sr-only">${esc(tr(`第 ${index + 1} 步：`, `Step ${index + 1}:`))}</span><p>${esc(step.p)}</p>${texHTML(step.t)}</div>`;
    renderMathIn(row);
    return row;
  }

  function showResult(animate) {
    if (state.refs.result || !state.data) return;
    const result = document.createElement('div');
    result.className = 'solution-result' + (animate ? ' solution-enter' : '');
    const description = state.data.desc;
    result.innerHTML = `<div class="answer-box"><div class="answer-label">${esc(tr('軌跡方程', 'Locus equation'))}</div>${texHTML(state.data.answer)}<p><strong>${esc(tr('標準描述：', 'Geometric description: '))}</strong>${esc(description)}</p></div>` +
      (state.data.extra ? `<div class="answer-extra">${esc(state.data.extra)}</div>` : '');
    renderMathIn(result);
    state.refs.working.append(result);
    state.refs.result = result;
  }

  function advanceOne(animate) {
    if (!state.data || state.shown >= state.data.steps.length) return;
    const index = state.shown;
    state.refs.steps.replaceChildren(makeStep(state.data.steps[index], index, animate));
    state.shown += 1;
    if (state.shown >= state.data.steps.length) showResult(animate);
  }

  function schedule() {
    const generation = state.generation;
    const timer = setTimeout(() => {
      if (state.timer !== timer || generation !== state.generation || !state.playing) return;
      state.timer = null;
      // 即使外部狀態已變而尚未繪製，舊計時器也不能揭示舊推導。
      if (state.target !== $('solution') || !S.showAnswer ||
          state.signature !== signature() || state.quiz !== !!S.quiz) {
        renderSolution();
        return;
      }
      advanceOne(true);
      if (state.shown >= state.data.steps.length) stop();
      updateControls();
      if (state.playing) schedule();
    }, STEP_DELAY);
    state.timer = timer;
  }

  function handleClick(event) {
    const button = event.target.closest('[data-solution-action]');
    if (!button || !state.target.contains(button)) return;
    // 避免處理按鈕時引用未同步的幾何條件。
    if (state.target !== $('solution') || state.signature !== signature() ||
        state.visible !== !!S.showAnswer || state.quiz !== !!S.quiz) renderSolution();
    if (!state.visible || !state.data || button.getAttribute('aria-disabled') === 'true') return;

    const action = button.dataset.solutionAction;
    if (action === 'play') {
      if (state.playing) stop();
      else {
        state.playing = true;
        schedule();
      }
    } else if (action === 'previous') {
      stop();
      const index=state.shown-2;
      state.refs.steps.replaceChildren(makeStep(state.data.steps[index],index,true));
      state.shown -= 1;
    } else if (action === 'next') {
      stop();
      advanceOne(true);
    } else if (action === 'all') {
      stop();
      // 取消已出現項目的入場效果，令答案可即刻閱讀。
      state.refs.working.querySelectorAll('.solution-enter').forEach(el => el.classList.remove('solution-enter'));
      state.refs.steps.replaceChildren(...state.data.steps.map((step,index)=>makeStep(step,index,false)));
      state.shown=state.data.steps.length;
      if (!state.refs.result) showResult(false);
    }
    updateControls();
  }

  function render() {
    const target = $('solution');
    if (!target) {
      stop();
      state.target = null;
      return;
    }
    if (state.target !== target || !state.refs || !target.contains(state.refs.working)) mount(target);

    const nextSignature = signature();
    const nextVisible = !!S.showAnswer;
    const nextQuiz = !!S.quiz;
    if (state.signature === nextSignature && state.visible === nextVisible && state.quiz === nextQuiz) return;

    const wasVisible = state.visible;
    const wasQuiz = state.quiz;
    const wasLang = state.lang;
    const previousSignature = state.signature;
    const previousShown = state.shown;
    const previousWasPlaying = state.playing;
    const previouslyAll = !!state.refs.steps && state.refs.steps.querySelectorAll('.working-step').length > 1;
    // 僅語言改變時保留推導進度；題目條件改變時仍由第一步開始。
    const languageOnly = !!previousSignature && wasLang !== S.lang &&
      wasVisible === nextVisible && wasQuiz === nextQuiz &&
      JSON.stringify(JSON.parse(previousSignature).slice(0, 2)) === JSON.stringify([S.id, S.cfg]);
    stop();
    state.signature = nextSignature;
    state.visible = nextVisible;
    state.quiz = nextQuiz;
    state.lang = S.lang;

    if (!nextVisible) {
      state.data = null;
      state.shown = 0;
      state.refs.steps = null;
      state.refs.result = null;
      // 拖曳條件時保留提示；切換語言時更新提示，但絕不揭曉答案。
      if (wasVisible !== false || wasLang !== S.lang || !state.refs.working.querySelector('.hidden-answer')) {
        state.refs.working.innerHTML = `<div class="hidden-answer">${esc(tr('答案暫時隱藏', 'The answer is hidden for now'))}<br>${esc(tr('先思考幾何形狀和 P(x, y) 的方程，再點擊上方按鈕揭曉。', 'First consider the geometric shape and the equation for P(x, y), then click the button above to reveal the answer.'))}</div>`;
      }
      updateControls();
      return;
    }

    state.data = solutionFor();
    state.shown = 0;
    state.refs.result = null;
    state.refs.steps = document.createElement('div');
    state.refs.steps.className = 'solution-steps';
    state.refs.working.replaceChildren(state.refs.steps);

    // 僅在小測「揭曉」的轉換顯示全部；之後改條件一律回第一步。
    const quizReveal = nextQuiz && (wasVisible !== true || wasQuiz !== true);
    if (languageOnly && previousShown > 0) {
      state.shown = Math.min(previousShown, state.data.steps.length);
      if (previouslyAll) {
        state.refs.steps.replaceChildren(...state.data.steps.slice(0, state.shown).map((step,index)=>makeStep(step,index,false)));
      } else {
        const index = state.shown - 1;
        state.refs.steps.replaceChildren(makeStep(state.data.steps[index], index, false));
      }
    } else if (quizReveal) {
      state.refs.steps.replaceChildren(...state.data.steps.map((step,index)=>makeStep(step,index,false)));
      state.shown=state.data.steps.length;
    } else if (state.data.steps.length) advanceOne(false);
    // 保留即時軌跡方程，同時讓推導步驟循序出現。
    showResult(false);
    if (languageOnly && previousWasPlaying && state.shown < state.data.steps.length) {
      state.playing = true;
      schedule();
    }
    updateControls();
  }

  return { render };
})();

function renderSolution() {
  animatedSolutionController.render();
}
