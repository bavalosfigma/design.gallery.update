/** Seamless vertical loop: duplicated panel content + scroll repositioning. */

function loopIsActive(panelEl) {
  return panelEl?.dataset.mode === "about";
}

export function syncPanelLoop(panelEl) {
  if (!loopIsActive(panelEl)) return;
  const segments = panelEl.querySelectorAll(".panel__segment");
  if (segments.length < 2) return;
  const first = segments[0];
  const second = segments[1];
  const loopHeight = second.offsetTop - first.offsetTop || first.offsetHeight;
  if (loopHeight > 0) panelEl.scrollTop = loopHeight;
}

export function initPanelInfiniteScroll(panelEl) {
  const segments = panelEl.querySelectorAll(".panel__segment");
  if (segments.length < 2) return;

  const first = segments[0];
  const second = segments[1];
  let loopHeight = 0;
  let adjusting = false;

  const measure = () => {
    if (!loopIsActive(panelEl)) return;
    loopHeight = second.offsetTop - first.offsetTop;
    if (loopHeight <= 0) loopHeight = first.offsetHeight;
  };

  const scrollPadBottom = () =>
    parseFloat(getComputedStyle(panelEl).paddingBottom) || 0;

  const normalizeScroll = () => {
    if (!loopIsActive(panelEl) || loopHeight <= 0 || adjusting) return;

    measure();
    const { scrollTop, clientHeight } = panelEl;
    const endOfSecond = loopHeight + second.offsetHeight;
    const scrollEnd = endOfSecond + scrollPadBottom();

    if (scrollTop <= 1) {
      adjusting = true;
      panelEl.scrollTop = scrollTop + loopHeight;
      adjusting = false;
      return;
    }

    if (scrollTop + clientHeight >= scrollEnd - 2) {
      adjusting = true;
      panelEl.scrollTop = scrollTop - loopHeight;
      adjusting = false;
    }
  };

  const onScroll = () => normalizeScroll();

  const boot = () => {
    if (!loopIsActive(panelEl)) return;
    measure();
    if (loopHeight > 0) {
      adjusting = true;
      panelEl.scrollTop = loopHeight;
      adjusting = false;
    }
  };

  panelEl.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", measure);

  if (document.fonts?.ready) {
    document.fonts.ready.then(boot);
  }
  requestAnimationFrame(boot);
}