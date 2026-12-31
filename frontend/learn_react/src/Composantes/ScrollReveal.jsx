import { useMemo } from "react";
import { useRevealOnScroll } from "../hooks/useRevealOnScroll";

function ScrollReveal({
  children,
  className = "",
  delay = 0,
  as: Tag = "div",
  threshold = 0.18,
  root = null,
  rootMargin = "0px 0px -10% 0px",
  once = true,
}) {
  const { targetRef, isVisible } = useRevealOnScroll({
    threshold,
    root,
    rootMargin,
    once,
  });

  const style = useMemo(
    () => ({
      transitionDelay: `${Math.max(0, delay)}ms`,
    }),
    [delay]
  );

  return (
    <Tag
      ref={targetRef}
      style={style}
      className={`reveal-on-scroll ${isVisible ? "is-visible" : ""} ${className}`.trim()}
    >
      {children}
    </Tag>
  );
}

export default ScrollReveal;
