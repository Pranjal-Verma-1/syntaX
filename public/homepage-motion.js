if ("IntersectionObserver" in window) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const targets = new Map([
    [document.querySelector(".feature-heading"), document.querySelector("#features")],
    [document.querySelector(".peek-card"), document.querySelector(".peek-section")],
    [document.querySelector(".faq-intro"), document.querySelector(".faq-section")],
    [document.querySelector("#closing-title"), document.querySelector(".closing-cta")],
  ]);

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;

      observer.unobserve(entry.target);
      if (!reducedMotion.matches) targets.get(entry.target).classList.add("home-revealing");
    }
  }, { threshold: 0.05 });

  for (const [target, section] of targets) {
    const finish = (event) => {
      if (event.animationName !== "home-rise") return;
      section.classList.remove("home-revealing");
      section.removeEventListener("animationend", finish);
      section.removeEventListener("animationcancel", finish);
    };
    section.addEventListener("animationend", finish);
    section.addEventListener("animationcancel", finish);
    observer.observe(target);
  }
}
