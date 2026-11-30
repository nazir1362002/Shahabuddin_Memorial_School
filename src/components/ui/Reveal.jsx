import { motion, useReducedMotion } from 'motion/react';

export default function Reveal({
    children,
    className,
    delay = 0,
    duration = 0.65,
}) {
    const shouldReduceMotion = useReducedMotion();

    return (
        <motion.div
            className={className}
            initial={
                shouldReduceMotion
                    ? false
                    : { opacity: 0, y: 24 }
            }
            whileInView={
                shouldReduceMotion
                    ? undefined
                    : { opacity: 1, y: 0 }
            }
            viewport={{
                once: true,
                amount: 0.15,
            }}
            transition={{
                duration,
                delay: shouldReduceMotion ? 0 : delay,
                ease: [0.22, 1, 0.36, 1],
            }}
        >
            {children}
        </motion.div>
    );
}