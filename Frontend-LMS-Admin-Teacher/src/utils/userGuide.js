import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import { buildPageConfig } from './user-guide/tourConfigs';

function isElementVisible(el) {
  if (!el) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || Number.parseFloat(style.opacity) === 0) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

// Returns the first DOM node matching the selector that is currently visible with non-zero bounds.
function findVisibleElement(selectorOrEl) {
  if (!selectorOrEl) return null;
  if (typeof selectorOrEl !== 'string') return isElementVisible(selectorOrEl) ? selectorOrEl : null;
  const nodes = document.querySelectorAll(selectorOrEl);
  for (const node of nodes) {
    if (isElementVisible(node)) return node;
  }
  return null;
}

// Collapses side-by-side popover placements to 'bottom' on narrow viewports.
function resolveResponsiveSide(side) {
  const isMobile = window.innerWidth < 1024;
  if (isMobile && (side === 'left' || side === 'right')) return 'bottom';
  return side || 'bottom';
}

// Resolves visible tour steps for a route/role; falls back to generic main sections if selectors miss.
export function getPageGuideInfo(pathname, role) {
  const currentPath = (pathname || '/').split('?')[0].split('#')[0] || '/';
  const config = buildPageConfig(currentPath, role);

  const visibleSteps = [];
  for (const step of config.steps) {
    const el = step.element ? findVisibleElement(step.element) : null;
    if (!step.element || el) {
      visibleSteps.push({
        ...step,
        element: el || undefined,
        popover: { ...step.popover, side: resolveResponsiveSide(step.popover?.side) },
      });
    }
  }

  if (visibleSteps.length === 0) {
    const sections = Array.from(document.querySelectorAll('main section, main form, main article, main table'))
      .filter(isElementVisible)
      .slice(0, 6);
    sections.forEach((sec, idx) => {
      const heading = sec.querySelector('h1, h2, h3, h4')?.textContent?.trim();
      visibleSteps.push({
        label: heading || `Bagian ${idx + 1}`,
        element: sec,
        popover: {
          title: heading || `Bagian Halaman ${idx + 1}`,
          description:
            'Bagian ini memuat data operasional, filter pencarian, tabel informasi, atau formulir interaktif pada modul yang sedang Anda buka.',
          side: 'top',
          align: 'start',
        },
      });
    });
  }

  return {
    pageName: config.pageName,
    roleSummary: config.roleSummary,
    sections: visibleSteps.map((s, idx) => ({ index: idx, label: s.label || s.popover?.title || `Bagian ${idx + 1}` })),
    steps: visibleSteps,
  };
}

let activeDriver = null;
let isDestroyingTour = false;

// Animates the closing Driver.js popover collapsing back into the header guide button before teardown.
function animateTourSuckBack(driverInstance) {
  if (isDestroyingTour) return;
  isDestroyingTour = true;

  const finishDestroy = () => {
    try {
      driverInstance.destroy();
    } catch {}
    if (activeDriver === driverInstance) activeDriver = null;
    isDestroyingTour = false;
  };

  const popoverEl = document.querySelector('.driver-popover');
  const overlayEl = document.querySelector('.driver-overlay');
  const bubbleEl = document.getElementById('tour-guide-btn');
  if (!popoverEl || !bubbleEl) {
    finishDestroy();
    return;
  }

  const pRect = popoverEl.getBoundingClientRect();
  const bRect = bubbleEl.getBoundingClientRect();
  const dx = bRect.left + bRect.width / 2 - (pRect.left + pRect.width / 2);
  const dy = bRect.top + bRect.height / 2 - (pRect.top + pRect.height / 2);

  popoverEl.style.transition = 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.4s ease';
  popoverEl.style.transform = `translate(${dx}px, ${dy}px) scale(0.08)`;
  popoverEl.style.opacity = '0';

  if (overlayEl) {
    overlayEl.style.transition = 'opacity 0.35s ease';
    overlayEl.style.opacity = '0';
  }
  setTimeout(finishDestroy, 400);
}

// Destroys any active tour and starts a new Driver.js walkthrough for the given route and role.
export function startUserGuide(pathname, role, startIndex = 0) {
  if (activeDriver) {
    try {
      activeDriver.destroy();
    } catch {}
    activeDriver = null;
  }

  const guideInfo = getPageGuideInfo(pathname, role);
  if (!guideInfo.steps.length) return;

  const tourSteps = guideInfo.steps.map((step) => ({
    element: step.element,
    popover: {
      title: step.popover?.title || step.label,
      description: step.popover?.description || '',
      side: step.popover?.side || 'bottom',
      align: step.popover?.align || 'start',
    },
  }));

  const d = driver({
    showProgress: true,
    animate: true,
    overlayColor: 'rgba(15, 20, 28, 0.72)',
    allowClose: true,
    nextBtnText: 'Lanjut →',
    prevBtnText: '← Kembali',
    doneBtnText: 'Selesai Panduan ✓',
    steps: tourSteps,
    onDestroyStarted: () => animateTourSuckBack(d),
  });

  activeDriver = d;
  d.drive(startIndex >= 0 && startIndex < tourSteps.length ? startIndex : 0);
}
