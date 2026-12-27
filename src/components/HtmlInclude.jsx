/**
 * Render trusted HTML inside a configurable wrapper element.
 * @param {{html: string, as?: import('react').ElementType, className?: string}} props Trusted include content and wrapper props.
 * @returns {import('react').ReactElement} Wrapper containing the supplied HTML.
 */
export default function HtmlInclude({ html, as: Tag = 'div', className }) {
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
