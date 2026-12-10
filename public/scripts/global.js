document.addEventListener("DOMContentLoaded", function () {
    const menuToggle = document.getElementById("menu-toggle");
    const menuMobile = document.getElementById("menu-mobile");
    const mobileMenuItems =
      menuMobile?.querySelectorAll("a") ?? [];
    const sections = document.querySelectorAll("section[id]");
    const revealSections = document.querySelectorAll(".section");
    const navContainer = document.getElementById("section-navigation");
    const scrollUpBtn = document.getElementById("scroll-up");
    const scrollDownBtn = document.getElementById("scroll-down");
    const navIndicator = document.getElementById("nav-indicator");
    const navLinks = document.querySelectorAll(".nav-link");
    const navMenu = document.getElementById("menu");
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function getSectionRects() {
      return Array.from(sections).map(s => ({
        id: s.getAttribute("id"),
        top: s.getBoundingClientRect().top + window.scrollY
      })).sort((a, b) => a.top - b.top);
    }

    function getLayoutTop(el) {
      let top = 0;
      let node = el;
      while (node) {
        top += node.offsetTop || 0;
        node = node.offsetParent;
      }
      return top;
    }

    function scrollToSection(id, fallbackTop) {
      const behavior = prefersReducedMotion ? "auto" : "smooth";
      const target = id ? document.getElementById(id) : null;
      if (!target) {
        window.scrollTo({ top: fallbackTop, behavior });
        return;
      }
      const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
      window.scrollTo({ top: Math.max(0, getLayoutTop(target) - margin), behavior });
    }

    function getNavLinkRect(href) {
      if (!navMenu || !navIndicator) return null;
      const link = navMenu.querySelector(`a[href="${href}"]`);
      if (!link) return null;
      const menuRect = navMenu.getBoundingClientRect();
      const linkRect = link.getBoundingClientRect();
      return {
        width: linkRect.width,
        left: linkRect.left - menuRect.left
      };
    }

    function getCurrentSectionId(rects, scrollY) {
      let id = "";
      for (const s of rects) {
        if (scrollY >= s.top - 200) id = s.id;
      }
      return id;
    }

    function updateNavIndicator(rects, scrollY) {
      const currentSectionId = getCurrentSectionId(rects, scrollY);

      if (currentSectionId && navIndicator) {
        const targetHref = "#" + currentSectionId;
        const linkRect = getNavLinkRect(targetHref);
        if (linkRect) {
          navIndicator.style.width = linkRect.width + "px";
          navIndicator.style.left = linkRect.left + "px";
          navIndicator.style.opacity = "1";

          navLinks.forEach(link => {
            link.classList.remove("text-cyan-400");
            link.classList.add("text-gray-400");
            link.removeAttribute("aria-current");
          });
          const activeLink = navMenu.querySelector(`a[href="${targetHref}"]`);
          if (activeLink) {
            activeLink.classList.add("text-cyan-400");
            activeLink.classList.remove("text-gray-400");
            activeLink.setAttribute("aria-current", "location");
          }
          const mobileActiveLink = menuMobile?.querySelector(`a[href="${targetHref}"]`);
          if (mobileActiveLink) {
            mobileActiveLink.classList.add("text-cyan-400");
            mobileActiveLink.classList.remove("text-gray-400");
            mobileActiveLink.setAttribute("aria-current", "location");
          }
        }
      } else if (navIndicator) {
        navIndicator.style.opacity = "0";
      }
    }

    function updateNavigation(scrollY) {
      const rects = getSectionRects();

      navContainer?.classList.remove("opacity-0", "translate-y-4", "pointer-events-none");
      navContainer?.classList.add("opacity-100", "translate-y-0", "pointer-events-auto");

      if (scrollY < 100) {
        scrollUpBtn?.classList.add("opacity-0", "pointer-events-none");
        scrollUpBtn?.classList.remove("opacity-100", "pointer-events-auto");
      } else {
        scrollUpBtn?.classList.remove("opacity-0", "pointer-events-none");
        scrollUpBtn?.classList.add("opacity-100", "pointer-events-auto");
      }

      const lastSection = rects[rects.length - 1];
      const isAtBottom = (window.innerHeight + scrollY) >= (document.documentElement.scrollHeight - 100);
      const isInLastSection = lastSection && scrollY >= lastSection.top - 300;

      if (isAtBottom || isInLastSection) {
        scrollDownBtn?.classList.add("opacity-0", "pointer-events-none");
        scrollDownBtn?.classList.remove("opacity-100", "pointer-events-auto");
      } else {
        scrollDownBtn?.classList.remove("opacity-0", "pointer-events-none");
        scrollDownBtn?.classList.add("opacity-100", "pointer-events-auto");
      }

      updateNavIndicator(rects, scrollY);
    }

    function setMenuLabel(open) {
      const key = open ? "aria.close" : "aria.menu";
      const lang = document.documentElement.lang === "en" ? "en" : "es";
      const label = window.__TR?.[lang]?.[key];
      menuToggle?.setAttribute("data-i18n-aria-label", key);
      if (label) menuToggle?.setAttribute("aria-label", label);
    }

    function closeMenu() {
      if (!menuMobile) return;
      menuMobile.classList.remove("active");
      menuToggle?.setAttribute("aria-expanded", "false");
      menuMobile.setAttribute("aria-hidden", "true");
      setMenuLabel(false);
    }

    menuToggle?.addEventListener("click", function () {
      const open = menuMobile?.classList.toggle("active");
      menuToggle.setAttribute("aria-expanded", open ? "true" : "false");
      menuMobile?.setAttribute("aria-hidden", open ? "false" : "true");
      setMenuLabel(open);
    });

    mobileMenuItems.forEach((item) => {
      item.addEventListener("click", closeMenu);
    });

    document.addEventListener("click", function (event) {
      if (!menuMobile?.classList.contains("active")) return;
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuMobile.contains(target) || menuToggle?.contains(target)) return;
      closeMenu();
    });

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape" || !menuMobile?.classList.contains("active")) return;
      closeMenu();
      menuToggle?.focus();
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth >= 768) closeMenu();
    });

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("visible");
            } else {
              entry.target.classList.remove("visible");
            }
          });
        },
        { threshold: 0.05, rootMargin: "0px 0px -5% 0px" }
      );

      revealSections.forEach((section) => {
        observer.observe(section);
      });
    } else {
      revealSections.forEach((section) => {
        section.classList.add("visible");
      });
    }

    var _scrollRaf = null;
    window.addEventListener("scroll", function() {
      if (_scrollRaf) return;
      _scrollRaf = requestAnimationFrame(function() {
        _scrollRaf = null;
        updateNavigation(window.scrollY);
      });
    });

    window.addEventListener("resize", function () {
      updateNavigation(window.scrollY);
    });
    updateNavigation(window.scrollY);

    scrollUpBtn?.addEventListener("click", () => {
      const scrollY = window.scrollY;
      const prevSection = [...getSectionRects()]
        .reverse()
        .find(s => s.top < scrollY - 50);
      scrollToSection(prevSection?.id, 0);
    });

    scrollDownBtn?.addEventListener("click", () => {
      const scrollY = window.scrollY;
      const nextSection = getSectionRects()
        .find(s => s.top > scrollY + 50);
      if (nextSection) {
        scrollToSection(nextSection.id, scrollY);
      }
    });
  });
