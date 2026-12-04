import { useEffect } from 'react';
import { Platform } from 'react-native';

const SCROLLABLE_ATTRIBUTE = 'data-liga-scrollable';
const ACTIVE_SCROLLBAR_ATTRIBUTE = 'data-scrollbar-near';
const SCROLLABLE_SELECTOR = `[${SCROLLABLE_ATTRIBUTE}="true"]`;

export function useWebScrollbars(routeKey: string): void {
  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const scrollableElements = new Set<HTMLElement>();
    const observedElements = new Set<HTMLElement>();
    let activeScrollable: HTMLElement | null = null;
    let draggedScrollable: HTMLElement | null = null;
    let scanFrame: number | null = null;
    let resizeObserver: ResizeObserver | null = null;

    const setActiveScrollable = (scrollable: HTMLElement | null) => {
      if (activeScrollable === scrollable) return;
      activeScrollable?.removeAttribute(ACTIVE_SCROLLBAR_ATTRIBUTE);
      activeScrollable = scrollable;
      activeScrollable?.setAttribute(ACTIVE_SCROLLBAR_ATTRIBUTE, 'true');
    };

    const canScrollVertically = (element: HTMLElement): boolean => {
      const overflowY = window.getComputedStyle(element).overflowY;
      const allowsVerticalScroll =
        element === document.scrollingElement ||
        overflowY === 'auto' ||
        overflowY === 'scroll';

      return (
        allowsVerticalScroll &&
        element.clientHeight > 0 &&
        element.scrollHeight > element.clientHeight
      );
    };

    const scanScrollableElements = () => {
      const elements = new Set(
        document.querySelectorAll<HTMLElement>('html, body, body *'),
      );

      observedElements.forEach((element) => {
        if (elements.has(element)) return;
        resizeObserver?.unobserve(element);
        observedElements.delete(element);
      });

      elements.forEach((element) => {
        if (observedElements.has(element)) return;
        resizeObserver?.observe(element);
        observedElements.add(element);
      });

      scrollableElements.forEach((element) => {
        if (elements.has(element) && canScrollVertically(element)) return;

        scrollableElements.delete(element);
        element.removeAttribute(SCROLLABLE_ATTRIBUTE);
        if (activeScrollable === element) setActiveScrollable(null);
        if (draggedScrollable === element) draggedScrollable = null;
      });

      elements.forEach((element) => {
        if (!canScrollVertically(element)) return;
        scrollableElements.add(element);
        if (!element.hasAttribute(SCROLLABLE_ATTRIBUTE)) {
          element.setAttribute(SCROLLABLE_ATTRIBUTE, 'true');
        }
      });
    };

    const scheduleScrollableScan = () => {
      if (scanFrame !== null) return;
      scanFrame = window.requestAnimationFrame(() => {
        scanFrame = null;
        scanScrollableElements();
      });
    };

    resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(scheduleScrollableScan);

    const findScrollable = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof Element)) return null;
      return target.closest<HTMLElement>(SCROLLABLE_SELECTOR);
    };

    const isNearScrollbar = (
      scrollable: HTMLElement,
      clientX: number,
      clientY: number,
    ): boolean => {
      const bounds = scrollable.getBoundingClientRect();
      const distanceFromRight = bounds.right - clientX;
      return (
        distanceFromRight >= 0 &&
        distanceFromRight <= 28 &&
        clientY >= bounds.top &&
        clientY <= bounds.bottom
      );
    };

    const isNearWindowScrollbar = (clientX: number) =>
      window.innerWidth - clientX <= 28;

    const findScrollableAtWindowEdge = (clientY: number): HTMLElement | null => {
      let nearestScrollable: HTMLElement | null = null;
      let nearestDistance = Number.POSITIVE_INFINITY;

      scrollableElements.forEach((scrollable) => {
        const bounds = scrollable.getBoundingClientRect();
        const distanceFromWindowEdge = Math.abs(window.innerWidth - bounds.right);
        const overlapsPointer =
          clientY >= bounds.top && clientY <= bounds.bottom;

        if (
          overlapsPointer &&
          distanceFromWindowEdge <= 28 &&
          distanceFromWindowEdge < nearestDistance
        ) {
          nearestScrollable = scrollable;
          nearestDistance = distanceFromWindowEdge;
        }
      });

      return nearestScrollable;
    };

    const handleMouseMove = (event: MouseEvent) => {
      const nearWindowEdge = isNearWindowScrollbar(event.clientX);
      const scrollableAtWindowEdge = nearWindowEdge
        ? findScrollableAtWindowEdge(event.clientY)
        : null;
      const scrollable =
        draggedScrollable ??
        scrollableAtWindowEdge ??
        findScrollable(event.target);

      if (
        scrollable &&
        (scrollable === draggedScrollable ||
          scrollable === scrollableAtWindowEdge ||
          isNearScrollbar(scrollable, event.clientX, event.clientY))
      ) {
        setActiveScrollable(scrollable);
      } else {
        setActiveScrollable(null);
      }
    };

    const handleMouseDown = (event: MouseEvent) => {
      const scrollableAtWindowEdge = isNearWindowScrollbar(event.clientX)
        ? findScrollableAtWindowEdge(event.clientY)
        : null;
      const scrollable =
        scrollableAtWindowEdge ?? findScrollable(event.target);

      if (
        scrollable &&
        (scrollable === scrollableAtWindowEdge ||
          isNearScrollbar(scrollable, event.clientX, event.clientY))
      ) {
        draggedScrollable = scrollable;
        setActiveScrollable(scrollable);
      }
    };

    const handleMouseUp = (event: MouseEvent) => {
      const scrollableAtWindowEdge = isNearWindowScrollbar(event.clientX)
        ? findScrollableAtWindowEdge(event.clientY)
        : null;
      const scrollable =
        draggedScrollable ??
        scrollableAtWindowEdge ??
        findScrollable(event.target);
      draggedScrollable = null;
      setActiveScrollable(
        scrollable &&
          (scrollable === scrollableAtWindowEdge ||
            isNearScrollbar(scrollable, event.clientX, event.clientY))
          ? scrollable
          : null,
      );
    };

    const clearActiveScrollable = () => {
      draggedScrollable = null;
      setActiveScrollable(null);
    };

    scanScrollableElements();

    const mutationObserver = new MutationObserver(scheduleScrollableScan);
    mutationObserver.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden'],
    });

    window.addEventListener('resize', scheduleScrollableScan);
    document.addEventListener('load', scheduleScrollableScan, true);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('mouseleave', clearActiveScrollable);
    window.addEventListener('blur', clearActiveScrollable);

    return () => {
      mutationObserver.disconnect();
      resizeObserver?.disconnect();
      if (scanFrame !== null) window.cancelAnimationFrame(scanFrame);
      window.removeEventListener('resize', scheduleScrollableScan);
      document.removeEventListener('load', scheduleScrollableScan, true);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('mouseleave', clearActiveScrollable);
      window.removeEventListener('blur', clearActiveScrollable);
      activeScrollable?.removeAttribute(ACTIVE_SCROLLBAR_ATTRIBUTE);
      scrollableElements.forEach((element) => {
        element.removeAttribute(SCROLLABLE_ATTRIBUTE);
      });
    };
  }, [routeKey]);
}
