import { forwardRef } from 'react';

/**
 * Render trusted HTML inside a configurable wrapper element.
 * @param {{html: string, as?: import('react').ElementType, className?: string, style?: import('react').CSSProperties}} props Trusted include content and wrapper props.
 * @param {import('react').ForwardedRef<HTMLElement>} ref Ref to the wrapper element.
 * @returns {import('react').ReactElement} Wrapper containing the supplied HTML.
 */
const HtmlInclude = forwardRef(function HtmlInclude({ html, as: Tag = 'div', className, style }, ref) {
  return <Tag ref={ref} className={className} style={style} dangerouslySetInnerHTML={{ __html: html }} />;
});

export default HtmlInclude;
