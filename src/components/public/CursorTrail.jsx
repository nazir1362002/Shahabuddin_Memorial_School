
import { useEffect, useRef } from 'react';

const TRAIL_COUNT = 8;

export default function CursorTrail() {
    const layerRef = useRef(null);
    const ringRef = useRef(null);
    const glowRef = useRef(null);
    const dotsRef = useRef([]);
    const frameRef = useRef(null);

    useEffect(() => {
        const finePointer = window.matchMedia(
            '(hover: hover) and (pointer: fine)'
        ).matches;

        const reducedMotion = window.matchMedia(
            '(prefers-reduced-motion: reduce)'
        ).matches;

        if (!finePointer || reducedMotion) return;

        const layer = layerRef.current;
        const ring = ringRef.current;
        const glow = glowRef.current;
        const dots = dotsRef.current;

        const positions = Array.from(
            { length: TRAIL_COUNT + 1 },
            () => ({ x: 0, y: 0 })
        );

        let target = { x: 0, y: 0 };
        let initialized = false;

        const render = () => {
            positions[0].x += (target.x - positions[0].x) * 0.35;
            positions[0].y += (target.y - positions[0].y) * 0.35;

            const { x, y } = positions[0];

            const transform =
                `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;

            ring.style.transform = transform;
            glow.style.transform = transform;

            dots.forEach((dot, index) => {
                const current = positions[index + 1];
                const previous = positions[index];

                current.x += (previous.x - current.x) * 0.27;
                current.y += (previous.y - current.y) * 0.27;

                dot.style.transform =
                    `translate3d(${current.x}px, ${current.y}px, 0) translate(-50%, -50%)`;
            });

            const moving = positions.some((position, index) => {
                const next = index === 0 ? target : positions[index - 1];

                return Math.hypot(
                    next.x - position.x,
                    next.y - position.y
                ) > 0.12;
            });

            if (moving) {
                frameRef.current = requestAnimationFrame(render);
            } else {
                frameRef.current = null;
            }
        };

        const handleMove = (event) => {
            target = { x: event.clientX, y: event.clientY };

            if (!initialized) {
                positions.forEach((position) => {
                    position.x = target.x;
                    position.y = target.y;
                });
                initialized = true;
            }

            layer.classList.add('cursor-trail--visible');

            if (frameRef.current === null) {
                frameRef.current = requestAnimationFrame(render);
            }
        };

        const handlePointerOver = (event) => {
            const interactive = event.target.closest(
                'a, button, input, select, textarea, [role="button"], [data-cursor-hover]'
            );

            layer.classList.toggle(
                'cursor-trail--interactive',
                Boolean(interactive)
            );
        };

        const handlePointerLeave = () => {
            layer.classList.remove(
                'cursor-trail--visible',
                'cursor-trail--interactive'
            );
        };

        const handlePointerDown = () => {
            layer.classList.add('cursor-trail--click');
        };

        const handlePointerUp = () => {
            layer.classList.remove('cursor-trail--click');
        };

        window.addEventListener('pointermove', handleMove, {
            passive: true,
        });

        document.addEventListener('pointerover', handlePointerOver);
        document.addEventListener('pointerleave', handlePointerLeave);
        document.addEventListener('pointerdown', handlePointerDown);
        document.addEventListener('pointerup', handlePointerUp);

        return () => {
            window.removeEventListener('pointermove', handleMove);
            document.removeEventListener('pointerover', handlePointerOver);
            document.removeEventListener('pointerleave', handlePointerLeave);
            document.removeEventListener('pointerdown', handlePointerDown);
            document.removeEventListener('pointerup', handlePointerUp);

            if (frameRef.current !== null) {
                cancelAnimationFrame(frameRef.current);
            }
        };
    }, []);

    return (
        <div
            className="cursor-trail"
            ref={layerRef}
            aria-hidden="true"
        >
            <span className="cursor-trail__glow" ref={glowRef} />
            <span className="cursor-trail__ring" ref={ringRef} />

            {Array.from({ length: TRAIL_COUNT }, (_, index) => (
                <span
                    key={index}
                    className={`cursor-trail__particle cursor-trail__particle--${index + 1}`}
                    ref={(element) => {
                        dotsRef.current[index] = element;
                    }}
                />
            ))}
        </div>
    );
}
