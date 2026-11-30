// Convert western digits into Khmer digits for display.
const khmerDigits = (value) => String(value).replace(/\d/g, (digit) => '០១២៣៤៥៦៧៨៩'[digit]);

document.getElementById('accountButton').addEventListener('click', () => {
  document.getElementById('accountDialog').showModal();
});
const menuToggle = document.getElementById('menuToggle');
const dashboardMenu = document.getElementById('dashboardMenu');

function setMenu(open) {
  document.body.classList.toggle('sidebar-open', open);
  dashboardMenu.inert = !open;
  menuToggle.setAttribute('aria-expanded', String(open));
  if (open) dashboardMenu.querySelector('.brand').focus();
}

function closeMenu() {
  setMenu(false);
  menuToggle.focus();
}

menuToggle.addEventListener('click', () => {
  if (dashboardMenu.inert) setMenu(true);
  else closeMenu();
});
document.querySelector('.sidebar-backdrop').addEventListener('click', closeMenu);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !dashboardMenu.inert) closeMenu();
});
dashboardMenu.querySelector('.brand').addEventListener('click', closeMenu);
dashboardMenu.querySelector('[data-module="overview"]').addEventListener('click', () => {
  closeMenu();
  document.getElementById('dashboard').scrollIntoView();
});
