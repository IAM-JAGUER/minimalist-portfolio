document.addEventListener("DOMContentLoaded", function () {
    const menuToggle = document.getElementById("menu-toggle");
    const menuMobile = document.getElementById("menu-mobile");
    const mobileMenuItems =
      menuMobile?.querySelectorAll("a") ?? [];
    const sections = document.querySelectorAll(".section");
    const navContainer = document.getElementById("section-navigation");
    const scrollUpBtn = document.getElementById("scroll-up");
    const scrollDownBtn = document.getElementById("scroll-down");
    const navIndicator = document.getElementById("nav-indicator");
    const navLinks = document.querySelectorAll(".nav-link");
    const navMenu = document.getElementById("menu");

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
      const target = id ? document.getElementById(id) : null;
      if (!target) {
        window.scrollTo({ top: fallbackTop, behavior: "smooth" });
        return;
      }
      const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
      window.scrollTo({ top: Math.max(0, getLayoutTop(target) - margin), behavior: "smooth" });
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
            link.classList.remove("text-cyan-400", "scale-110");
            link.classList.add("text-gray-400");
          });
          const activeLink = navMenu.querySelector(`a[href="${targetHref}"]`);
          if (activeLink) {
            activeLink.classList.add("text-cyan-400", "scale-110");
            activeLink.classList.remove("text-gray-400");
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
        scrollUpBtn?.classList.add("opacity-0", "pointer-events-none", "scale-90");
        scrollUpBtn?.classList.remove("opacity-100", "pointer-events-auto", "scale-100");
      } else {
        scrollUpBtn?.classList.remove("opacity-0", "pointer-events-none", "scale-90");
        scrollUpBtn?.classList.add("opacity-100", "pointer-events-auto", "scale-100");
      }

      const lastSection = rects[rects.length - 1];
      const isAtBottom = (window.innerHeight + scrollY) >= (document.documentElement.scrollHeight - 100);
      const isInLastSection = lastSection && scrollY >= lastSection.top - 300;

      if (isAtBottom || isInLastSection) {
        scrollDownBtn?.classList.add("opacity-0", "pointer-events-none", "scale-90");
        scrollDownBtn?.classList.remove("opacity-100", "pointer-events-auto", "scale-100");
      } else {
        scrollDownBtn?.classList.remove("opacity-0", "pointer-events-none", "scale-90");
        scrollDownBtn?.classList.add("opacity-100", "pointer-events-auto", "scale-100");
      }

      updateNavIndicator(rects, scrollY);
    }

    menuToggle?.addEventListener("click", function () {
      const open = menuMobile?.classList.toggle("active");
      menuToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });

    mobileMenuItems.forEach((item) => {
      item.addEventListener("click", function () {
        menuMobile?.classList.remove("active");
      });
    });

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

    sections.forEach((section) => {
      observer.observe(section);
    });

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
