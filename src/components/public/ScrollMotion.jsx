
import { useEffect } from 'react';

export default function ScrollMotion() {
    useEffect(() => {
        const sections = document.querySelectorAll('main .section');

        // Keep the first section visible when the page initially loads.
        sections.forEach((section, index) => {
            if (index === 0) return;

            section.classList.add('scroll-reveal');

            const children = section.querySelectorAll(
                '.card-grid > *, .photo-grid > *, .quick-links > *'
            );

            children.forEach((child, childIndex) => {
                child.classList.add('scroll-reveal-child');
                child.style.setProperty(
                    '--reveal-delay',
                    `${Math.min(childIndex * 90, 450)}ms`
                );
            });
        });

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('scroll-reveal--visible');
                        observer.unobserve(entry.target);
                    }
                });
            },
            {
                threshold: 0.12,
                rootMargin: '0px 0px -50px 0px',
            }
        );

        document
            .querySelectorAll('.scroll-reveal, .scroll-reveal-child')
            .forEach((element) => observer.observe(element));

        return () => observer.disconnect();
    }, []);

    return null;
}
