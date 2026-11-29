import { computed, nextTick, onBeforeUnmount, ref, watch, type CSSProperties, type Ref } from 'vue';

const GAP_PX = 8;
const VIEWPORT_MARGIN_PX = 12;

/**
 * Positions a dropdown panel against its anchor with fixed coordinates, so scrolling containers
 * (such as modal bodies) never clip it; it opens upwards when there is more room above, and keeps
 * that direction until it closes so it doesn't jump while you pick.
 */
export const useFloatingPanel = (
  anchor: Ref<HTMLElement | null>,
  isOpen: Ref<boolean>,
  preferredHeightPx = 320,
) => {
  const rect = ref<DOMRect | null>(null);
  const openUp = ref(false);

  const spaceAround = (r: DOMRect) => ({
    below: window.innerHeight - r.bottom - GAP_PX - VIEWPORT_MARGIN_PX,
    above: r.top - GAP_PX - VIEWPORT_MARGIN_PX,
  });

  const update = (): void => {
    rect.value = anchor.value?.getBoundingClientRect() ?? null;
  };

  const style = computed<CSSProperties>(() => {
    const r = rect.value;
    if (!r) return { visibility: 'hidden' };
    const viewport = window.innerHeight;
    const { below, above } = spaceAround(r);
    return {
      position: 'fixed',
      left: `${r.left}px`,
      width: `${r.width}px`,
      maxHeight: `${Math.max(160, openUp.value ? above : below)}px`,
      ...(openUp.value
        ? { bottom: `${viewport - r.top + GAP_PX}px` }
        : { top: `${r.bottom + GAP_PX}px` }),
    };
  });

  const listen = (): void => {
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
  };
  const unlisten = (): void => {
    window.removeEventListener('scroll', update, true);
    window.removeEventListener('resize', update);
  };

  watch(isOpen, async (open) => {
    if (!open) {
      unlisten();
      return;
    }
    await nextTick();
    update();
    if (rect.value) {
      const { below, above } = spaceAround(rect.value);
      openUp.value = below < preferredHeightPx && above > below;
    }
    listen();
  });

  onBeforeUnmount(unlisten);

  return { style, update };
};
