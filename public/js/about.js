// public/js/about.js
// CampusSphere About Page Client Script

document.addEventListener("DOMContentLoaded", () => {
  // Set dynamic current year in footer
  const yearEl = document.getElementById("aboutCopyrightYear");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // Navigation Menu Toggle on Mobile (Matches Homepage Behavior)
  const menuToggle = document.getElementById("aboutMenuToggle");
  const nav = document.querySelector(".public-nav");
  if (menuToggle && nav) {
    const closePublicMenu = () => {
      nav.classList.remove("is-open");
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.setAttribute("aria-label", "Open navigation menu");
    };
    menuToggle.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      menuToggle.setAttribute("aria-expanded", String(open));
      menuToggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
    });
    nav.querySelectorAll(".public-nav-link").forEach(link => {
      link.addEventListener("click", () => closePublicMenu());
    });
    const handleNavScroll = () => {
      nav.classList.toggle("is-scrolled", window.scrollY > 24);
    };
    window.addEventListener("scroll", handleNavScroll, { passive: true });
    handleNavScroll();
    document.addEventListener("click", (e) => {
      if (nav.classList.contains("is-open") && !nav.contains(e.target)) {
        closePublicMenu();
      }
    });
    document.addEventListener("keydown", (e) => {
      if ((e.key === "Escape" || e.keyCode === 27) && nav.classList.contains("is-open")) {
        e.preventDefault();
        closePublicMenu();
        try { menuToggle.focus(); } catch (_) {}
      }
    });
  }

  // Prevent default on placeholder footer links
  document.querySelectorAll("[data-footer-placeholder]").forEach(link => {
    link.addEventListener("click", e => e.preventDefault());
  });
});
