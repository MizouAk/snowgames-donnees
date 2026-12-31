import { useRevealOnScroll } from "../hooks/useRevealOnScroll";

function LazySection({
  children,
  className = "",
  placeholderHeight = 220,
  threshold = 0.2,
  rootMargin = "0px 0px 0px 0px",
}) {
  const { targetRef, isVisible } = useRevealOnScroll({
    threshold,
    rootMargin,
    once: true,
  });

  return (
    <section
      ref={targetRef}
      className={className}
      style={isVisible ? undefined : { minHeight: placeholderHeight }}
    >
      {isVisible ? children : null}
    </section>
  );
}

export default LazySection;
