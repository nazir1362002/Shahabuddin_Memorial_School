export default function SectionAnimation({
    src,
    alt,
    className = '',
}) {
    return (
        <div className={`section-animation ${className}`}>
            <img
                src={src}
                alt={alt}
                loading="lazy"
            />
        </div>
    );
}