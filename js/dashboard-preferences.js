(() => {
  const root = document.documentElement;
  const storagePrefix = 'moeys-dashboard:';
  const attributes = ['aria-label', 'title', 'placeholder', 'data-value'];
  const textSources = new WeakMap();
  const attributeSources = new WeakMap();
  let matches;

  function load(key) {
    try {
      return localStorage.getItem(storagePrefix + key);
    } catch {
      return null;
    }
  }

  function save(key, value) {
    try {
      localStorage.setItem(storagePrefix + key, value);
    } catch {
      // The choice still applies to the current page when storage is unavailable.
    }
  }

  root.lang = load('language') === 'en' ? 'en' : 'km';
  root.dataset.theme = load('theme') === 'dark' ? 'dark' : 'light';

  function english(source) {
    if (!/[\u1780-\u17ff]/.test(source)) return source;
    matches ??= new RegExp(Object.keys(dashboardEnglish)
      .sort((left, right) => right.length - left.length)
      .map(key => key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll(' ', '\\s+'))
      .join('|'), 'gu');

    return source.replace(/[០-៩]/g, digit => '០១២៣៤៥៦៧៨៩'.indexOf(digit))
      .replace(/^(\d+) លទ្ធផល$/, (_, count) => count + (count === '1' ? ' result' : ' results'))
      .replace(matches, (label, offset, text) => {
        const translated = dashboardEnglish[label.replace(/\s+/g, ' ')];
        return /\d/.test(text[offset - 1] ?? '') && /^[a-z]/i.test(translated)
          ? ' ' + translated
          : translated;
      })
      .replace(/\b(Year|Program|Rank)(?=\d)/g, '$1 ');
  }

  window.DashboardPreferences = { english };

  function updateText(node) {
    const value = node.data;
    const previous = textSources.get(node);
    const source = previous?.english === value ? previous.khmer : value;
    const translated = english(source);
    if (translated === source) return;
    textSources.set(node, { khmer: source, english: translated });
    const next = root.lang === 'en' ? translated : source;
    if (value !== next) node.data = next;
  }

  function updateAttributes(element) {
    for (const name of attributes) {
      const value = element.getAttribute(name);
      if (value === null) continue;
      const existing = attributeSources.get(element);
      const previous = existing?.get(name);
      const source = previous?.english === value ? previous.khmer : value;
      const translated = english(source);
      if (translated === source) continue;
      const values = existing ?? new Map();
      values.set(name, { khmer: source, english: translated });
      attributeSources.set(element, values);
      const next = root.lang === 'en' ? translated : source;
      if (value !== next) element.setAttribute(name, next);
    }
  }

  function updateTree(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.parentElement?.closest('script, style, .dashboard-preferences, [translate="no"]')) updateText(node);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.closest('script, style, .dashboard-preferences, [translate="no"]')) return;
    updateAttributes(node);
    for (const child of node.childNodes) updateTree(child);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const yearSelects = document.querySelectorAll('select:is(#yearFilter, #reportYear, #nationalYear, #strategyYear, #enrollmentYear)');
    if (yearSelects.length) {
      const yearDialog = document.createElement('dialog');
      yearDialog.id = 'mobileYearDialog';
      yearDialog.className = 'mobile-year-dialog';
      yearDialog.setAttribute('aria-labelledby', 'mobileYearTitle');
      yearDialog.innerHTML = `<div class="mobile-year-header"><h2 id="mobileYearTitle">ឆ្នាំរបាយការណ៍</h2>
        <form method="dialog"><button type="submit" aria-label="បិទ">×</button></form></div>
        <div class="mobile-year-options"></div>`;
      document.body.append(yearDialog);
      const options = yearDialog.querySelector('.mobile-year-options');
      let activeSelect;
      let activeTrigger;

      for (const select of yearSelects) {
        select.classList.add('responsive-year-select');
        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'mobile-year-trigger';
        trigger.setAttribute('aria-haspopup', 'dialog');
        trigger.setAttribute('aria-controls', yearDialog.id);
        trigger.setAttribute('aria-label', 'ជ្រើសរើសឆ្នាំរបាយការណ៍');
        const syncYear = () => {
          trigger.textContent = select.selectedOptions[0]?.textContent ?? '';
        };
        select.after(trigger);
        syncYear();
        select.addEventListener('change', syncYear);
        trigger.addEventListener('click', event => {
          event.preventDefault();
          activeSelect = select;
          activeTrigger = trigger;
          options.replaceChildren();
          for (const option of select.options) {
            const choice = document.createElement('button');
            choice.type = 'button';
            choice.textContent = option.textContent;
            choice.dataset.value = option.value;
            choice.disabled = option.disabled;
            choice.setAttribute('aria-pressed', String(option.selected));
            options.append(choice);
          }
          yearDialog.showModal();
          options.querySelector('[aria-pressed="true"]')?.focus();
        });
      }
      options.addEventListener('click', event => {
        const choice = event.target.closest('button');
        if (!choice) return;
        activeSelect.value = choice.dataset.value;
        activeSelect.dispatchEvent(new Event('change', { bubbles: true }));
        yearDialog.close();
      });
      yearDialog.addEventListener('close', () => activeTrigger?.focus());
      yearDialog.addEventListener('click', event => {
        if (event.target !== yearDialog) return;
        const box = yearDialog.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right ||
            event.clientY < box.top || event.clientY > box.bottom) yearDialog.close();
      });
      window.matchMedia('(max-width: 680px)').addEventListener('change', () => {
        if (yearDialog.open) yearDialog.close();
      });
    }
    const header = document.querySelector('.dashboard-topbar, .report-header');
    if (!document.body.classList.contains('account-page')) {
      const button = document.getElementById('accountButton') || document.createElement('button');
      if (!button.isConnected) {
        button.type = 'button';
        button.className = 'report-account';
        header.append(button);
      }
      button.id = 'accountButton';
      const local = ['localhost', '127.0.0.1'].includes(location.hostname) || location.protocol === 'file:';
      const origin = local ? 'http://127.0.0.1:3100' : location.origin;
      button.onclick = () => location.assign(origin + '/pages/account.html');
      function accountLabel(signedIn) {
        const icon = document.createElementNS('http://www.w3.org/2000/svg','svg');
        icon.setAttribute('viewBox','0 0 24 24');
        icon.setAttribute('width','18');
        icon.setAttribute('height','18');
        icon.setAttribute('fill','none');
        icon.setAttribute('stroke','currentColor');
        icon.setAttribute('stroke-width','2');
        icon.innerHTML = signedIn
          ? '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 5 0 0 1 16 0v2"/>'
          : '<path d="M13 3h8v18h-8M3 12h12M9 6l6 6-6 6"/>';
        icon.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span');
        label.textContent = signedIn ? 'គណនីរបស់ខ្ញុំ' : 'ចូលគណនី';
        button.replaceChildren(icon, label);
        button.setAttribute('aria-label', label.textContent);
      }
      accountLabel(false);
      if (location.origin === origin) window.addEventListener('pageshow', async () => {
        try { accountLabel((await fetch('/api/me', {cache:'no-store'})).ok); }
        catch { accountLabel(false); }
      });
    }
    const controls = document.createElement('div');
    controls.className = 'dashboard-preferences';
    controls.innerHTML = `
      <button type="button" class="language-control"><i class="fa-solid fa-globe" aria-hidden="true"></i><span></span></button>
      <button type="button" class="theme-control" aria-pressed="false"><i class="fa-solid fa-moon" aria-hidden="true"></i></button>`;
    header.insertBefore(controls, header.querySelector('#accountButton, .header-user'));
    const languageButton = controls.querySelector('.language-control');
    const themeButton = controls.querySelector('.theme-control');

    function syncControls() {
      const inEnglish = root.lang === 'en';
      const dark = root.dataset.theme === 'dark';
      const languageLabel = inEnglish ? 'ប្តូរទៅភាសាខ្មែរ' : 'Switch to English';
      languageButton.title = languageLabel;
      languageButton.setAttribute('aria-label', languageLabel);
      languageButton.querySelector('span').textContent = inEnglish ? 'ខ្មែរ' : 'EN';
      languageButton.querySelector('span').lang = inEnglish ? 'km' : 'en';
      themeButton.setAttribute('aria-pressed', String(dark));
      themeButton.setAttribute('aria-label', inEnglish ? 'Night mode' : 'មុខងារពេលយប់');
      themeButton.title = inEnglish
        ? (dark ? 'Switch to light mode' : 'Switch to night mode')
        : (dark ? 'ប្តូរទៅផ្ទៃភ្លឺ' : 'ប្តូរទៅផ្ទៃងងឹត');
      themeButton.firstElementChild.className = dark ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
    }

    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'childList') record.addedNodes.forEach(updateTree);
        if (record.type === 'characterData') updateTree(record.target);
        if (record.type === 'attributes' && !controls.contains(record.target)) updateAttributes(record.target);
      }
    });

    function applyLanguage() {
      observer.disconnect();
      updateTree(document.querySelector('title'));
      updateTree(document.body);
      if (root.lang === 'en') {
        observer.observe(document.querySelector('title'), { subtree: true, childList: true, characterData: true });
        observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributeFilter: attributes });
      }
      syncControls();
    }

    languageButton.addEventListener('click', () => {
      root.lang = root.lang === 'en' ? 'km' : 'en';
      save('language', root.lang);
      applyLanguage();
    });
    themeButton.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      save('theme', root.dataset.theme);
      syncControls();
    });
    applyLanguage();
  });
})();
