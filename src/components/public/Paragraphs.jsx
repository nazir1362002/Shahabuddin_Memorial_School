import { paragraphs } from '../../utils/format.js';

// Renders multi-paragraph text (blank line = new paragraph).
export default function Paragraphs({ text, className = '' }) {
  return (
    <div className={`prose ${className}`.trim()}>
      {paragraphs(text).map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </div>
  );
}
