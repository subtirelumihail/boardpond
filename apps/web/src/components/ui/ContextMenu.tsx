import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { Check, ChevronRight } from 'lucide-react';
import { cx } from '../../lib/format';

export type MenuSpec =
  | {
      type?: 'item';
      label: ReactNode;
      icon?: ReactNode;
      onSelect?: () => void;
      danger?: boolean;
      checked?: boolean;
      disabled?: boolean;
      hint?: ReactNode;
      submenu?: MenuSpec[];
    }
  | { type: 'separator' }
  | { type: 'header'; label: ReactNode };

interface MenuState {
  menu: { x: number; y: number; items: MenuSpec[]; anchor?: DOMRect } | null;
}

const useMenu = create<MenuState>(() => ({ menu: null }));

export const closeContextMenu = () => useMenu.setState({ menu: null });

/** Open at the mouse position (right click) or above/below an anchor element (buttons). */
export function openContextMenu(at: React.MouseEvent | MouseEvent | HTMLElement, items: MenuSpec[]) {
  if (at instanceof HTMLElement) {
    const r = at.getBoundingClientRect();
    useMenu.setState({ menu: { x: r.left, y: r.bottom + 6, items, anchor: r } });
    return;
  }
  at.preventDefault();
  at.stopPropagation();
  useMenu.setState({ menu: { x: at.clientX, y: at.clientY, items } });
}

/** Spread onto any element: `<div {...contextMenu(() => items)}>` */
export function contextMenu(build: () => MenuSpec[]) {
  return {
    onContextMenu: (e: React.MouseEvent) => openContextMenu(e, build()),
  };
}

export function ContextMenuHost() {
  const menu = useMenu((s) => s.menu);
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.ctx-menu')) closeContextMenu();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeContextMenu();
      }
    };
    const onBlur = () => closeContextMenu();
    document.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onBlur);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onBlur);
      window.removeEventListener('blur', onBlur);
    };
  }, [menu]);
  if (!menu) return null;
  return createPortal(<MenuPanel items={menu.items} x={menu.x} y={menu.y} anchor={menu.anchor} />, document.body);
}

function MenuPanel({ items, x, y, anchor, parentRect }: { items: MenuSpec[]; x: number; y: number; anchor?: DOMRect; parentRect?: DOMRect }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const [subRect, setSubRect] = useState<DOMRect | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = x;
    let top = y;
    if (parentRect) {
      // Submenu: to the right of the parent, flip left when there is no room.
      left = parentRect.right + w + 4 > vw ? parentRect.left - w - 4 : parentRect.right + 4;
      top = Math.min(y - 5, vh - h - 8);
    } else if (anchor) {
      if (top + h > vh - 8) top = anchor.top - h - 6;
      left = Math.min(left, vw - w - 8);
    } else {
      if (left + w > vw - 8) left = Math.max(8, x - w);
      if (top + h > vh - 8) top = Math.max(8, vh - h - 8);
    }
    setPos({ left: Math.max(8, left), top: Math.max(8, top) });
  }, [x, y, anchor, parentRect, items]);

  const hover = (i: number, el: HTMLElement, hasSub: boolean) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(
      () => {
        setOpenIdx(hasSub ? i : null);
        setSubRect(hasSub ? el.getBoundingClientRect() : null);
      },
      hasSub ? 60 : 120,
    );
  };

  const open = openIdx !== null ? items[openIdx] : null;

  return (
    <>
      <div
        ref={ref}
        className="ctx-menu"
        style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {items.map((it, i) => {
          if (it.type === 'separator') return <div key={i} className="menu-sep" />;
          if (it.type === 'header') return <div key={i} className="menu-header">{it.label}</div>;
          const hasSub = !!it.submenu?.length;
          return (
            <button
              key={i}
              className={cx('menu-item', it.danger && 'danger', openIdx === i && 'sub-open')}
              disabled={it.disabled}
              onMouseEnter={(e) => hover(i, e.currentTarget, hasSub)}
              onClick={(e) => {
                if (hasSub) {
                  setOpenIdx(i);
                  setSubRect(e.currentTarget.getBoundingClientRect());
                  return;
                }
                closeContextMenu();
                it.onSelect?.();
              }}
            >
              <span className="menu-icon">{it.icon}</span>
              <span className="menu-label">{it.label}</span>
              {it.hint && <span className="menu-hint">{it.hint}</span>}
              {it.checked && <Check size={14} className="menu-check" />}
              {hasSub && <ChevronRight size={14} className="menu-chevron" />}
            </button>
          );
        })}
      </div>
      {open && open.type !== 'separator' && open.type !== 'header' && open.submenu && subRect && (
        <MenuPanel items={open.submenu} x={subRect.right} y={subRect.top} parentRect={subRect} />
      )}
    </>
  );
}
