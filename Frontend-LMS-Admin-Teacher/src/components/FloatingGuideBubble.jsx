import { useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useLocation } from 'react-router-dom';

let userGuidePromise = null;
function loadUserGuide() {
  userGuidePromise ||= import('../utils/userGuide');
  return userGuidePromise;
}

function readSavedBubblePos() {
  try {
    const saved = localStorage.getItem('dls_guide_bubble_pos');
    if (!saved) return null;
    const parsed = JSON.parse(saved);
    if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
      return parsed;
    }
  } catch {}
  return null;
}

function clampBubblePosition(x, y, el) {
  const margin = 12;
  const width = el?.offsetWidth || 48;
  const height = el?.offsetHeight || 48;
  const maxX = Math.max(margin, window.innerWidth - width - margin);
  const maxY = Math.max(margin, window.innerHeight - height - margin);
  return {
    x: Math.min(Math.max(margin, x), maxX),
    y: Math.min(Math.max(margin, y), maxY),
  };
}

function getGuideMenuPositionStyle({ inlineHeader, isSmallScreen, anchorRect }) {
  if (inlineHeader) {
    return { position: 'fixed', zIndex: 60, top: '70px', right: '16px', width: 'min(340px, calc(100vw - 24px))' };
  }
  if (isSmallScreen) {
    const bottomOffset = anchorRect ? window.innerHeight - anchorRect.top + 10 : 76;
    return {
      position: 'fixed',
      zIndex: 60,
      left: '12px',
      right: '12px',
      width: 'auto',
      maxHeight: '72vh',
      overflowY: 'auto',
      bottom: `${Math.max(76, bottomOffset)}px`,
    };
  }
  if (!anchorRect) {
    return { position: 'fixed', zIndex: 60, right: '24px', bottom: '80px', width: 'min(340px, calc(100vw - 24px))' };
  }
  const openLeft = anchorRect.left > window.innerWidth / 2;
  const openUp = anchorRect.top > window.innerHeight / 2;
  return {
    position: 'fixed',
    zIndex: 60,
    width: 'min(340px, calc(100vw - 24px))',
    ...(openLeft
      ? { right: `${Math.max(12, window.innerWidth - anchorRect.right)}px` }
      : { left: `${Math.max(12, anchorRect.left)}px` }),
    ...(openUp
      ? { bottom: `${Math.max(12, window.innerHeight - anchorRect.top + 10)}px` }
      : { top: `${Math.max(12, anchorRect.bottom + 10)}px` }),
  };
}

function GuideMenuPopover({ menuRef, menuPositionStyle, guideInfo, closeMenuWithSuck, onSelectSection, onStartTour }) {
  return (
    <div
      ref={menuRef}
      data-dls-action-ignore="true"
      style={menuPositionStyle}
      className="rounded-xl border border-outline bg-surface p-4 text-on-surface shadow-xl dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="mt-1 text-sm font-bold">{guideInfo.pageName}</h3>
        </div>
        <button
          type="button"
          data-dls-action-ignore="true"
          onClick={closeMenuWithSuck}
          className="rounded p-1 text-xs text-muted hover:bg-surface-low"
          aria-label="Tutup panduan"
        >
          ✕
        </button>
      </div>

      <p className="mt-1.5 text-xs leading-relaxed text-muted dark:text-[#b8b8b8]">{guideInfo.roleSummary}</p>

      {guideInfo.sections.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
            Sorot Bagian Halaman (Interaktif)
          </p>
          <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
            {guideInfo.sections.map((sec, i) => (
              <button
                key={sec.label + i}
                type="button"
                onClick={() => onSelectSection(sec.index)}
                className="flex w-full items-center justify-between rounded-lg border border-outline/60 px-2.5 py-1.5 text-left text-xs font-medium hover:border-primary hover:bg-primary/5 dark:border-[#3f3f3f]"
              >
                <span className="truncate">{sec.label}</span>
                <span className="ml-2 text-[11px] text-primary">Lihat →</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={onStartTour}
        className="mt-3 w-full rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-container transition-colors"
      >
        Mulai Tur Lengkap Halaman Ini
      </button>
    </div>
  );
}

GuideMenuPopover.propTypes = {
  menuRef: PropTypes.object,
  menuPositionStyle: PropTypes.object,
  guideInfo: PropTypes.object,
  closeMenuWithSuck: PropTypes.func,
  onSelectSection: PropTypes.func,
  onStartTour: PropTypes.func,
};

// Interactive page-guide launcher (inline in the topbar or draggable floating bubble) backed by Driver.js.
export default function FloatingGuideBubble({ role, inlineHeader = true }) {
  const { pathname } = useLocation();
  const bubbleRef = useRef(null);
  const menuRef = useRef(null);
  const dragRef = useRef(null);

  const [position, setPosition] = useState(readSavedBubblePos);
  const [isDragging, setIsDragging] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);
  const [menuState, setMenuState] = useState({ open: false, closing: false, pathname });
  const [guideInfo, setGuideInfo] = useState(null);
  const [anchorRect, setAnchorRect] = useState(null);

  const menuOpen = menuState.open && menuState.pathname === pathname;
  const isClosingMenu = menuState.closing && menuState.pathname === pathname;

  // Animates the guide popover shrinking back into the launcher button before unmounting it.
  const closeMenuWithSuck = useCallback(() => {
    if (!menuOpen || isClosingMenu) return;
    const menuEl = menuRef.current;
    const bubbleEl = bubbleRef.current;
    if (!menuEl || typeof menuEl.animate !== 'function') {
      setMenuState({ open: false, closing: false, pathname });
      return;
    }

    setMenuState({ open: true, closing: true, pathname });
    const mRect = menuEl.getBoundingClientRect();
    const bRect = bubbleEl?.getBoundingClientRect() || {
      left: window.innerWidth - 44,
      top: window.innerHeight - 44,
      width: 44,
      height: 44,
    };
    const dx = bRect.left + bRect.width / 2 - (mRect.left + mRect.width / 2);
    const dy = bRect.top + bRect.height / 2 - (mRect.top + mRect.height / 2);

    const anim = menuEl.animate(
      [
        { transform: 'translate3d(0px, 0px, 0) scale(1)', opacity: 1 },
        { transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.08)`, opacity: 0 },
      ],
      {
        duration: 260,
        easing: 'cubic-bezier(0.32, 0, 0.24, 1)',
        fill: 'forwards',
      }
    );

    if (bubbleEl) {
      window.setTimeout(() => {
        bubbleEl.classList.remove('dls-guide-absorb-pulse');
        bubbleEl.getBoundingClientRect();
        bubbleEl.classList.add('dls-guide-absorb-pulse');
        window.setTimeout(() => bubbleEl.classList.remove('dls-guide-absorb-pulse'), 450);
      }, 170);
    }

    const done = () => setMenuState({ open: false, closing: false, pathname });
    anim.onfinish = done;
    anim.oncancel = done;
  }, [menuOpen, isClosingMenu, pathname]);

  function toggleMenu() {
    if (!menuOpen) {
      setAnchorRect(bubbleRef.current?.getBoundingClientRect() || null);
      setMenuState({ open: true, closing: false, pathname });
      setShowTooltip(false);
      void loadUserGuide()
        .then(({ getPageGuideInfo }) => {
          setGuideInfo(getPageGuideInfo(pathname, role));
        })
        .catch(() => {});
    } else {
      closeMenuWithSuck();
    }
  }

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutside(e) {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        bubbleRef.current &&
        !bubbleRef.current.contains(e.target)
      ) {
        closeMenuWithSuck();
      }
    }
    function handleKey(e) {
      if (e.key === 'Escape') closeMenuWithSuck();
    }
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen, closeMenuWithSuck]);

  // Distinguishes click vs. drag using a 4px movement threshold; persists position on drag end.
  function handlePointerDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const el = bubbleRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      initialLeft: rect.left,
      initialTop: rect.top,
      hasMoved: false,
    };

    try {
      el.setPointerCapture(e.pointerId);
    } catch {}
  }

  function handlePointerMove(e) {
    if (!dragRef.current || dragRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;

    if (!dragRef.current.hasMoved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
      dragRef.current.hasMoved = true;
      setIsDragging(true);
      setShowTooltip(false);
      setMenuState({ open: false, closing: false, pathname });
    }

    if (dragRef.current.hasMoved) {
      const nextX = dragRef.current.initialLeft + dx;
      const nextY = dragRef.current.initialTop + dy;
      setPosition(clampBubblePosition(nextX, nextY, bubbleRef.current));
    }
  }

  function handlePointerUp(e) {
    if (!dragRef.current || dragRef.current.pointerId !== e.pointerId) return;
    const moved = dragRef.current.hasMoved;
    try {
      if (bubbleRef.current?.hasPointerCapture(e.pointerId)) {
        bubbleRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {}

    dragRef.current = null;
    setIsDragging(false);

    if (moved && position) {
      try {
        localStorage.setItem('dls_guide_bubble_pos', JSON.stringify(position));
      } catch {}
    } else if (!moved) {
      toggleMenu();
    }
  }

  useEffect(() => {
    function handleResize() {
      if (position && bubbleRef.current) {
        setPosition((prev) => clampBubblePosition(prev.x, prev.y, bubbleRef.current));
      }
    }
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [position]);

  const style = position
    ? { left: `${position.x}px`, top: `${position.y}px`, right: 'auto', bottom: 'auto' }
    : undefined;

  const isSmallScreen = typeof window !== 'undefined' && window.innerWidth < 640;
  const menuPositionStyle = getGuideMenuPositionStyle({ inlineHeader, isSmallScreen, anchorRect });

  function handleSelectSection(sectionIndex) {
    setMenuState({ open: false, closing: false, pathname });
    void loadUserGuide()
      .then(({ startUserGuide }) => {
        startUserGuide(pathname, role, sectionIndex, false);
      })
      .catch(() => {});
  }

  function handleStartTour() {
    setMenuState({ open: false, closing: false, pathname });
    void loadUserGuide()
      .then(({ startUserGuide }) => {
        startUserGuide(pathname, role, 0, true);
      })
      .catch(() => {});
  }

  return (
    <>
      {menuOpen && guideInfo && (
        <GuideMenuPopover
          menuRef={menuRef}
          menuPositionStyle={menuPositionStyle}
          guideInfo={guideInfo}
          closeMenuWithSuck={closeMenuWithSuck}
          onSelectSection={handleSelectSection}
          onStartTour={handleStartTour}
        />
      )}

      {inlineHeader ? (
        <button
          ref={bubbleRef}
          id="tour-guide-btn"
          type="button"
          data-dls-action-ignore="true"
          onClick={toggleMenu}
          aria-label="Panduan Interaktif Halaman"
          title="Panduan Interaktif Halaman"
          className="relative grid size-10 cursor-pointer place-items-center rounded-xl border border-white/20 bg-white/10 text-white transition hover:bg-white/20 active:scale-95"
        >
          <span className="text-base font-bold leading-none select-none font-sans">?</span>
        </button>
      ) : (
        <div
          style={style}
          className={`fixed z-50 flex items-center justify-center ${position ? '' : 'bottom-6 right-6'}`}
        >
          {showTooltip && !isDragging && !menuOpen && (
            <div
              className="absolute right-full mr-2.5 whitespace-nowrap rounded-md bg-neutral-900 px-2.5 py-1 text-xs font-medium text-white shadow-md pointer-events-none"
              role="tooltip"
            >
              <span>Panduan Interaktif (Klik / Geser)</span>
              <span className="absolute -right-1 top-1/2 -translate-y-1/2 border-4 border-transparent border-l-neutral-900" />
            </div>
          )}

          <button
            ref={bubbleRef}
            id="tour-guide-btn"
            type="button"
            data-dls-action-ignore="true"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onMouseEnter={() => !isDragging && !menuOpen && setShowTooltip(true)}
            onMouseLeave={() => setShowTooltip(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleMenu();
              }
            }}
            aria-label="Buka Panduan Interaktif Halaman (Bisa Digeser)"
            title="Panduan Interaktif Halaman (Bisa Digeser)"
            className={`flex size-11 items-center justify-center rounded-full bg-primary text-white shadow-md hover:bg-primary-container border-2 border-white dark:border-[#2e2e2e] select-none touch-none cursor-pointer transition-all ${
              isDragging ? 'scale-105 cursor-grabbing opacity-90' : 'hover:scale-105 active:scale-95'
            }`}
          >
            <span className="text-xl font-bold leading-none select-none font-sans">?</span>
          </button>
        </div>
      )}
    </>
  );
}

FloatingGuideBubble.propTypes = {
  role: PropTypes.string,
  inlineHeader: PropTypes.bool,
};
