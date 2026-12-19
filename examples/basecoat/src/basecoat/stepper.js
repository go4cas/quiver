/*
  stepper.js: navigation for .stepper (see stepper.css). Load after Basecoat's JS.

  - Starts at the step marked aria-current="step" (or the first).
  - [data-step="prev"] / [data-step="next"] buttons move between steps; on the last step the next button
    reads its data-finish-label (default "Finish") and fires `stepper:finish` instead.
  - Shows the <section> for the current step, hides the rest, and moves focus to it.
  - API on the element: el.goTo(index). Fires `stepper:change` with { index }.
*/
/** @param {any} root the .stepper element; gets goTo and _destroy */
function initStepper(root) {
  const steps = [...root.querySelectorAll(':scope > ol > li')];
  const panels = [...root.querySelectorAll(':scope > section')];
  const prevButton = root.querySelector(':scope > footer [data-step="prev"]');
  const nextButton = root.querySelector(':scope > footer [data-step="next"]');
  const nextLabel = nextButton?.textContent;
  let current = Math.max(0, steps.findIndex((step) => step.getAttribute('aria-current') === 'step'));

  const render = () => {
    steps.forEach((step, i) => {
      if (i < current) step.dataset.state = 'complete';
      else delete step.dataset.state;
      if (i === current) step.setAttribute('aria-current', 'step');
      else step.removeAttribute('aria-current');
    });
    panels.forEach((panel, i) => { panel.hidden = i !== current; });
    if (prevButton) prevButton.disabled = current === 0;
    if (nextButton) {
      nextButton.textContent = current === steps.length - 1 ? (nextButton.dataset.finishLabel || 'Finish') : nextLabel;
    }
  };

  /** @param {number} index @param {{ focus?: boolean }} [options] */
  const goTo = (index, { focus = false } = {}) => {
    const target = Math.min(Math.max(index, 0), steps.length - 1);
    if (target === current) return;
    current = target;
    render();
    const panel = panels[current];
    if (focus && panel) {
      panel.tabIndex = -1;
      panel.focus({ preventScroll: true });
    }
    root.dispatchEvent(new CustomEvent('stepper:change', { bubbles: true, detail: { index: current } }));
  };

  /** @param {Event} event */
  const onClick = (event) => {
    const button = /** @type {HTMLElement | null} */ (/** @type {Element} */ (event.target).closest('[data-step]'));
    if (!button || !root.contains(button)) return;
    if (button.dataset.step === 'prev') goTo(current - 1, { focus: true });
    else if (current === steps.length - 1) root.dispatchEvent(new CustomEvent('stepper:finish', { bubbles: true }));
    else goTo(current + 1, { focus: true });
  };

  root.addEventListener('click', onClick);
  root.goTo = (/** @type {number} */ index) => goTo(index);
  root._destroy = () => {
    root.removeEventListener('click', onClick);
    delete root.goTo;
  };

  render();
  root.dataset.stepperInitialized = 'true';
  root.dispatchEvent(new CustomEvent('basecoat:initialized'));
}

window.basecoat.register('stepper', '.stepper:not([data-stepper-initialized])', initStepper);
