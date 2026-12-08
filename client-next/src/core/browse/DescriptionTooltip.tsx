import { cloneElement, useContext, useEffect, useRef, type ReactElement, type Ref, type SyntheticEvent } from 'react';
import { Tooltip, TooltipContext, TooltipTrigger, TooltipTriggerStateContext } from 'react-aria-components';
import { Markdown } from '../markdown/Markdown';
import { plainText, truncate } from '../markdown/plainText';

/** Characters of a description in the trigger's accessible description (the shown markdown is cut by height). */
const TOOLTIP_MAX = 300;

type TriggerProps = Record<string, unknown> & { ref?: Ref<Element> };

/**
 * Shows the description of a list row or card as markdown (links as text) when it is hovered or gets keyboard
 * focus (WCAG 1.4.13: Escape closes it, the pointer may move onto it, it stays until then); while open it
 * describes the trigger (aria-describedby) as plain text. `children` is one host element (or a component that passes
 * props and ref on to one, like a router Link). Without a description the child is returned as it is.
 */
export function DescriptionTooltip({ description, children }: { description: string; children: ReactElement }) {
  const text = truncate(plainText(description), TOOLTIP_MAX);
  const trigger = useRef<Element | null>(null);
  if (!text) return children;
  return (
    <TooltipTrigger delay={600}>
      <Trigger triggerRef={trigger}>{children as ReactElement<TriggerProps>}</Trigger>
      <Tooltip triggerRef={trigger} className="tooltip" placement="bottom start" offset={4}>
        {/* data-cut fades the bottom edge when the markdown is taller than the limit, so a cut line is not mistaken for the end. */}
        <div
          className="tooltip-text"
          aria-hidden="true"
          ref={(el) => void el?.toggleAttribute('data-cut', el.scrollHeight > el.clientHeight)}
        ><Markdown text={description} links={false} /></div>
        <span className="visually-hidden">{text}</span>
      </Tooltip>
    </TooltipTrigger>
  );
}

/**
 * Opens and closes the trigger's tooltip through react-aria's state (its delays and one-at-a-time rule).
 * Not react-aria's `Focusable`: that warns for a table or grid row, which is what most triggers are.
 */
function Trigger({ triggerRef, children }: { triggerRef: { current: Element | null }; children: ReactElement<TriggerProps> }) {
  const state = useContext(TooltipTriggerStateContext)!;
  // The id TooltipTrigger gives its Tooltip.
  const tooltipId = (useContext(TooltipContext) as { id?: string } | null)?.id;
  const { isOpen } = state;
  // The listeners must outlive re-renders: the first key press after a hover changes the input modality, which
  // re-renders the list (a new `state`) while that Escape is still on its way to the document.
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    if (!isOpen) return;
    const close = () => stateRef.current.close(true);
    // A hover delay that ran out after a dialog opened: the trigger is behind it now.
    const behindDialog = () => !!triggerRef.current?.closest('[inert]');
    if (behindDialog()) return close();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // First Escape closes only the tooltip (unless a dialog is open: that one closes).
      if (!behindDialog()) e.stopPropagation();
      close();
    };
    // A sheet, dialog or menu that opens takes focus: the tooltip would otherwise stay over it.
    const onFocusIn = (e: FocusEvent) => {
      if ((e.target as Element).closest?.('[role=dialog], [role=alertdialog], [role=menu]')) close();
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('focusin', onFocusIn, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('focusin', onFocusIn, true);
    };
  }, [isOpen, triggerRef]);

  const own = children.props;
  const chain = (name: string, handler: (e: SyntheticEvent<Element>) => void) => (e: SyntheticEvent<Element>) => {
    (own[name] as ((e: SyntheticEvent<Element>) => void) | undefined)?.(e);
    handler(e);
  };
  const ref = (el: Element | null) => {
    triggerRef.current = el;
    if (typeof own.ref === 'function') own.ref(el);
    else if (own.ref) (own.ref as { current: Element | null }).current = el;
  };
  return cloneElement(children, {
    ref,
    'aria-describedby': [own['aria-describedby'], isOpen && tooltipId].filter(Boolean).join(' ') || undefined,
    onPointerEnter: chain('onPointerEnter', (e) => (e as unknown as PointerEvent).pointerType === 'mouse' && state.open(false)),
    onPointerLeave: chain('onPointerLeave', () => state.close(false)),
    // Keyboard focus on the element itself (not a button inside it); a click focuses without :focus-visible.
    // A moment later: moving focus scrolls the list, and react-aria closes a tooltip whose trigger scrolls.
    onFocus: chain('onFocus', (e) => {
      const el = e.currentTarget;
      if (e.target !== el || !el.matches(':focus-visible')) return;
      setTimeout(() => document.activeElement === el && state.open(true), 100);
    }),
    onBlur: chain('onBlur', (e) => e.target === e.currentTarget && state.close(true)),
    onPointerDown: chain('onPointerDown', () => state.close(true)),
  });
}
