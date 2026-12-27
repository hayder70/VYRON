import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { WindowPosition } from '../types/vyron';

interface UseDraggableOptions {
  initialPosition: WindowPosition;
  onFocus: () => void;
  bottomSafeOffset?: number;
}

export function useDraggable({
  initialPosition,
  onFocus,
  bottomSafeOffset = 56,
}: UseDraggableOptions) {
  const [position, setPosition] = useState<WindowPosition>(initialPosition);
  const [isDragging, setIsDragging] = useState(false);
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const dragState = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    width: number;
    height: number;
  } | null>(null);

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if ((e.target as HTMLElement).closest('button, input, textarea, a')) return;
      e.preventDefault();
      onFocus();

      const rect = nodeRef.current?.getBoundingClientRect();
      dragState.current = {
        startX: e.clientX,
        startY: e.clientY,
        origX: position.x,
        origY: position.y,
        width: rect?.width ?? 300,
        height: rect?.height ?? 200,
      };
      setIsDragging(true);
    },
    [onFocus, position.x, position.y],
  );

  useEffect(() => {
    if (!isDragging) return;

    const handleMove = (e: PointerEvent) => {
      const state = dragState.current;
      if (!state) return;
      const nextX = state.origX + (e.clientX - state.startX);
      const nextY = state.origY + (e.clientY - state.startY);
      const maxX = Math.max(12, window.innerWidth - Math.min(state.width, 180));
      const maxY = Math.max(12, window.innerHeight - bottomSafeOffset - 48);

      setPosition({
        x: Math.max(8 - Math.max(0, state.width - 180), Math.min(maxX, nextX)),
        y: Math.max(8, Math.min(maxY, nextY)),
      });
    };

    const handleUp = () => {
      setIsDragging(false);
      dragState.current = null;
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [isDragging, bottomSafeOffset]);

  const resetPosition = useCallback((next: WindowPosition) => {
    setPosition(next);
  }, []);

  return {
    nodeRef,
    position,
    isDragging,
    handlePointerDown,
    resetPosition,
  };
}
