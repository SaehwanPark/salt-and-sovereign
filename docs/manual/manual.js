
const sidebar = document.getElementById('sidebar');
const menuBtn = document.getElementById('menuToggle');
if (menuBtn && sidebar) {
  menuBtn.addEventListener('click', () => sidebar.classList.toggle('is-open'));
  sidebar.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', () => sidebar.classList.remove('is-open'));
  });
}

// Active TOC highlight on scroll
const tocLinks = [...document.querySelectorAll('.toc a')];
const sections = tocLinks
  .map((a) => document.querySelector(a.getAttribute('href')))
  .filter(Boolean);

const observer = new IntersectionObserver(
  (entries) => {
    const visible = entries
      .filter((e) => e.isIntersecting)
      .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
    if (!visible.length) return;
    const id = '#' + visible[0].target.id;
    tocLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === id));
  },
  { rootMargin: '-15% 0px -70% 0px' },
);
sections.forEach((sec) => observer.observe(sec));

// Port table region filter & search
const portRows = [...document.querySelectorAll('#ports-table tbody tr')];
const filterBtns = [...document.querySelectorAll('.filter-btn')];
const searchInput = document.getElementById('portSearch');
const portCountEl = document.getElementById('portVisibleCount');
let activeRegion = 'all';

function applyPortFilter() {
  const q = (searchInput?.value || '').trim().toLowerCase();
  let visible = 0;
  for (const row of portRows) {
    const matchRegion = activeRegion === 'all' || row.dataset.region === activeRegion;
    const matchSearch = !q || (row.dataset.search || '').includes(q);
    const show = matchRegion && matchSearch;
    row.style.display = show ? '' : 'none';
    if (show) visible++;
  }
  if (portCountEl) portCountEl.textContent = String(visible);
}

filterBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    activeRegion = btn.dataset.filter || 'all';
    filterBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
    applyPortFilter();
  });
});
if (searchInput) searchInput.addEventListener('input', applyPortFilter);

// Screenshot lightbox
const lightbox = document.getElementById('lightbox');
const lightboxImg = document.getElementById('lightboxImg');
const lightboxCap = document.getElementById('lightboxCap');
document.querySelectorAll('img[data-zoom]').forEach((img) => {
  img.addEventListener('click', () => {
    lightboxImg.src = img.src;
    lightboxImg.alt = img.alt;
    lightboxCap.textContent = img.alt;
    lightbox.classList.add('is-open');
  });
});
if (lightbox) {
  lightbox.addEventListener('click', () => lightbox.classList.remove('is-open'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') lightbox.classList.remove('is-open');
  });
}
