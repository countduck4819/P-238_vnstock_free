"use client";

import { useCallback, useEffect, useRef } from "react";

const REPEAT_MS = 2_500;
const IDLE_MS = 2_500;

/** Báo "đang soạn tin" khi gõ, nhắc lại định kỳ và tự dừng khi ngừng gõ. */
export function useTypingSignal(send: (typing: boolean) => void) {
    const sendRef = useRef(send);
    const lastSent = useRef(0);
    const idleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    useEffect(() => {
        sendRef.current = send;
    });

    const stop = useCallback(() => {
        clearTimeout(idleTimer.current);
        if (lastSent.current) sendRef.current(false);
        lastSent.current = 0;
    }, []);

    const type = useCallback(() => {
        clearTimeout(idleTimer.current);
        idleTimer.current = setTimeout(stop, IDLE_MS);
        if (Date.now() - lastSent.current < REPEAT_MS) return;
        lastSent.current = Date.now();
        sendRef.current(true);
    }, [stop]);

    useEffect(() => stop, [stop]);
    return { type, stop };
}
