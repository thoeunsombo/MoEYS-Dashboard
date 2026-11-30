// Education strategy supplies its own records while sharing this report layout.
const reportConfig = typeof educationPlanConfig === 'undefined' ? null : educationPlanConfig;
const nationalIndicators = [
  { id: 'age-five', label: 'អត្រាចូលរៀនកុមារអាយុ៥ឆ្នាំ', unit: '%', values: [64.8,71.4,77.9], targetGaps: [6,11.1] },
  { id: 'primary', label: 'អត្រាពិតនៃការសិក្សានៅបឋមសិក្សា', unit: '%', values: [99.6,102.3,101.6], targetGaps: [6.1,5] },
  { id: 'lower-secondary', label: 'អត្រារួមនៃការសិក្សានៅមធ្យមសិក្សាបឋមភូមិ', unit: '%', values: [74.7,75.2,79], targetGaps: [0,3.5] },
  { id: 'upper-secondary', label: 'អត្រារួមនៃការសិក្សានៅមធ្យមសិក្សាទុតិយភូមិ', unit: '%', values: [44.2,44.3,46.6], targetGaps: [0,1.8] },
  { id: 'higher-education', label: 'អត្រារួមនៃការសិក្សានៅឧត្តមសិក្សា (១៨–២២ ឆ្នាំ)', unit: '%', values: [14.7,19.1,19], targetGaps: [0.2,-0.9] },
  { id: 'adult-literacy', label: 'អត្រាអក្ខរកម្មជនពេញវ័យ (១៥ ឆ្នាំឡើង)', unit: '%', values: [84.7,85.5,85.5], targetGaps: [-1,-1.9] },
  { id: 'technical-students', label: 'ចំនួនសិស្សនៅមធ្យមសិក្សាបច្ចេកទេស', unit: ' នាក់', values: [3512,3848,4717], targetGaps: [41,362] },
  { id: 'digital-students', label: 'ចំនួននិស្សិតជំនាញបច្ចេកវិទ្យាឌីជីថល', unit: ' នាក់', values: [737,1009,1271], targetGaps: [232,454] },
  { id: 'medals', label: 'ចំនួនមេដាយពីការប្រកួតកម្រិតតំបន់ និងអន្តរជាតិ', unit: ' មេដាយ', values: [100,237,214], targetGaps: [133,110] },
  { id: 'model-schools', label: 'ចំនួនសាលារៀនគំរូ', unit: ' សាលា', values: [120,264,461], targetGaps: [14,101] },
];
const years = reportConfig?.years ?? [2023, 2024, 2025];
const params = new URLSearchParams(location.search);
const chosenProgram = reportConfig && /^[1-5]$/.test(params.get('program')) ? Number(params.get('program')) : 0;
const selectedSubprogram = reportConfig?.subprograms?.find(item => item.id === params.get('subprogram') && item.program === chosenProgram);
const indicators = reportConfig ? reportConfig.indicators.filter(item => !chosenProgram || item.program === chosenProgram) : nationalIndicators;
// Preserve indicator links previously shared by the home search.
const legacyIndicator = reportConfig && /^#indicator-\d-\d$/.test(location.hash) ? location.hash.replace('#indicator-', 'strategy-') : null;
const selected = selectedSubprogram ? null : indicators.find(item => item.id === (params.get('indicator') ?? legacyIndicator));
const yearSelect = document.getElementById('nationalYear');
const results = document.getElementById('nationalResults');
const excelButton = document.getElementById('nationalExcel');
const source = reportConfig?.source ?? 'https://datastudio.google.com/reporting/8d355b90-36f9-4edb-a1a1-096dad04aba9/page/p_rf05hlne0d';
const number = new Intl.NumberFormat('km-KH-u-nu-khmr', { maximumFractionDigits: 2 });
const missing = 'មិនទាន់មានទិន្នន័យ';
let activeStatus = null;

if ([...yearSelect.options].some(option => option.value === params.get('year'))) {
  yearSelect.value = params.get('year');
}
const current = selectedSubprogram ? document.querySelector('[data-subprogram="' + selectedSubprogram.id + '"]') : reportConfig ? document.querySelector('[data-program="' + chosenProgram + '"]') : document.querySelector('[data-indicator="' + (selected?.id ?? 'overview') + '"]');
current.setAttribute('aria-current', 'page');
current.classList.add('active');
if (selected) {
  document.getElementById('nationalTitle').textContent = selected.label;
  document.title = selected.label + ' | MoEYS';
}
else if (selectedSubprogram) {
  document.getElementById('nationalTitle').textContent = selectedSubprogram.title;
  document.title = selectedSubprogram.title + ' | MoEYS';
  yearSelect.closest('.year-select').hidden = true;
  excelButton.innerHTML = '<i class="fa-solid fa-download" aria-hidden="true"></i> ទាញយកបញ្ជី Excel';
}
else if (chosenProgram) document.getElementById('nationalTitle').textContent = reportConfig.title + ' · ' + reportConfig.programName(chosenProgram);

function indicatorHref(item, year) {
  const query = new URLSearchParams({ indicator: item.id, year });
  if (chosenProgram) query.set('program', chosenProgram);
  return '?' + query;
}

function targetGap(item, index) {
  return item.targetGaps[reportConfig ? index : index - 1];
}

function display(value, unit) {
  return value == null ? missing : number.format(value) + unit;
}


const yearFormat = new Intl.NumberFormat('km-KH-u-nu-khmr', { useGrouping: false });

// The source data has no risk cutoff. This provisional rule applies across units.
const riskThreshold = 0.97;
const assessmentStatuses = {
  met: {
    label: 'ការសម្រេចបាន',
    description: 'លទ្ធផលស្មើ ឬលើសគោលដៅ។'
  },
  risk: {
    label: 'មានហានិភ័យ',
    description: `លទ្ធផលចាប់ពី ${number.format(riskThreshold * 100)}% ដល់ក្រោម ១០០% នៃគោលដៅ។`
  },
  missed: {
    label: 'ការសម្រេចមិនបាន',
    description: `លទ្ធផលទាបជាង ${number.format(riskThreshold * 100)}% នៃគោលដៅ។`
  },
  pending: {
    label: 'មិនទាន់វាយតម្លៃ',
    description: 'ខ្វះលទ្ធផល ឬគោលដៅសម្រាប់ឆ្នាំដែលបានជ្រើស។'
  }
};

function assessmentStatus(value, target, gap) {
  if (target == null) return 'pending';
  if (gap >= 0) return 'met';
  return target > 0 && value >= target * riskThreshold ? 'risk' : 'missed';
}

function annualTarget(item, index) {
  const value = item.values[index];
  const gap = targetGap(item, index);
  return value == null || gap == null || item.assessmentEligible === false ? null : value - gap;
}

function renderOverview(year, index) {
  const counts = { met: 0, risk: 0, missed: 0, pending: 0 };
  const baselineYear = yearFormat.format(years[0]);
  const reportYear = yearFormat.format(year);
  const rows = indicators.map((item, rowIndex) => {
    const value = item.values[index];
    const gap = targetGap(item, index);
    const target = annualTarget(item, index);
    const status = assessmentStatus(value, target, gap);
    counts[status] += 1;

    return `<tr data-status="${status}"${activeStatus && activeStatus !== status ? ' hidden' : ''}>
      <td>${yearFormat.format(rowIndex + 1)}</td>
      <th scope="row"><a href="${indicatorHref(item, year)}">${item.label}</a>${reportConfig ? `<small class="strategy-program-label">${reportConfig.programName(item.program)}</small>` : ''}</th>
      <td>${display(item.values[0], item.unit)}<small>${baselineYear}</small></td>
      <td>${display(target, item.unit)}<small>${reportYear}</small></td>
      <td><strong>${display(value, item.unit)}</strong><small>${reportYear}</small></td>
      <td><span class="national-assessment-status ${status}">${assessmentStatuses[status].label}</span></td>
    </tr>`;
  }).join('');

  const legend = Object.entries(assessmentStatuses).map(([status, { label }]) =>
    `<li><button type="button" class="national-status-card ${status}" data-filter="${status}"
      aria-pressed="${activeStatus === status}" aria-controls="nationalTable">
      <span>${label}</span><strong>${yearFormat.format(counts[status])}</strong></button></li>`
  ).join('');
  const criteria = Object.entries(assessmentStatuses).map(([status, { label, description }]) =>
    `<li><span class="national-assessment-status ${status}">${label}</span><p>${description}</p></li>`
  ).join('');

  return `<div class="national-assessment">
    <div class="national-assessment-header">
      <div class="national-assessment-title">
        <h2 id="nationalAssessmentTitle">ការវាយតម្លៃសមិទ្ធកម្ម</h2>
        <div class="national-assessment-actions"></div>
      </div>
      <ul class="national-assessment-legend" aria-label="ស្ថានភាពសូចនាករ">${legend}</ul>
      <details class="national-criteria"><summary>លក្ខខណ្ឌវាយតម្លៃបណ្តោះអាសន្ន</summary><ul>${criteria}</ul></details>
      <div class="national-filter-bar">
        <p>${activeStatus ? assessmentStatuses[activeStatus].label : reportConfig ? 'សូចនាករគន្លឹះសរុប' : 'សូចនាករសរុប'} · ${yearFormat.format(activeStatus ? counts[activeStatus] : indicators.length)}</p>
        <button type="button" class="national-filter-reset" ${activeStatus ? '' : 'hidden'}>បង្ហាញទាំងអស់</button>
      </div>
    </div>
    <div class="national-assessment-scroll" role="region" aria-labelledby="nationalAssessmentTitle" tabindex="0">
      <table id="nationalTable" aria-labelledby="nationalAssessmentTitle" aria-describedby="nationalAssessmentNote">
        <thead><tr>
          <th scope="col">ល.រ</th>
          <th scope="col">សូចនាករ</th>
          <th scope="col">ឆ្នាំ / លទ្ធផលគ្រាដំបូង</th>
          <th scope="col">គោលដៅ</th>
          <th scope="col">លទ្ធផល</th>
          <th scope="col">ការវាយតម្លៃ</th>
        </tr></thead>
        <tbody>${rows}${activeStatus && counts[activeStatus] === 0 ? `<tr><td colspan="6" class="national-empty">មិនមានសូចនាករក្នុងស្ថានភាពនេះទេ។</td></tr>` : ''}</tbody>
      </table>
    </div>
    <p class="national-assessment-note" id="nationalAssessmentNote">គោលដៅគណនាពីលទ្ធផល ដកគម្លាតធៀបនឹងគោលដៅដែលមានស្រាប់។${reportConfig ? ' ' + reportConfig.note : ''}</p>
  </div>`;
}

const indicatorDefinitions = {
  'age-five': 'ការចូលរៀនរបស់កុមារអាយុ ៥ ឆ្នាំ។',
  primary: 'ការចូលរៀននៅបឋមសិក្សារបស់កុមារតាមអាយុសិក្សាផ្លូវការ។',
  'lower-secondary': 'ការចូលរៀននៅមធ្យមសិក្សាបឋមភូមិ រួមទាំងសិស្សគ្រប់អាយុ។',
  'upper-secondary': 'ការចូលរៀននៅមធ្យមសិក្សាទុតិយភូមិ រួមទាំងសិស្សគ្រប់អាយុ។',
  'higher-education': 'ការចូលរៀននៅឧត្តមសិក្សា ធៀបនឹងក្រុមអាយុ ១៨–២២ ឆ្នាំ។',
  'adult-literacy': 'អក្ខរកម្មរបស់ប្រជាជនអាយុចាប់ពី ១៥ ឆ្នាំឡើង។',
  'technical-students': 'ចំនួនសិស្សដែលកំពុងសិក្សានៅមធ្យមសិក្សាបច្ចេកទេស។',
  'digital-students': 'ចំនួននិស្សិតដែលសិក្សាជំនាញបច្ចេកវិទ្យាឌីជីថល។',
  medals: 'ចំនួនមេដាយទទួលបានពីការប្រកួតកម្រិតតំបន់ និងអន្តរជាតិ។',
  'model-schools': 'ចំនួនសាលារៀនដែលត្រូវបានរាយការណ៍ជាសាលារៀនគំរូ។'
};
const targetNotice = 'គោលដៅគណនាពីលទ្ធផល ដកគម្លាតធៀបនឹងគោលដៅដែលមានស្រាប់។';
const verificationNotice = 'ត្រូវផ្ទៀងផ្ទាត់តួលេខ គោលដៅ និងនិយមន័យជាមួយឯកសារផ្លូវការ មុនប្រើប្រាស់ជាផ្លូវការ។';

function gapUnit(item) {
  return item.unit === '%' ? ' ពិន្ទុភាគរយ' : item.unit;
}

function gapDisplay(value, item) {
  return value == null ? missing : (value > 0 ? '+' : '') + display(value, gapUnit(item));
}

function renderDetail(item, year, index) {
  const value = item.values[index];
  const target = annualTarget(item, index);
  const gap = targetGap(item, index);
  const metrics = [
    ['លទ្ធផលឆ្នាំ ' + yearFormat.format(year), display(value, item.unit), 'fa-chart-column'],
    ['គោលដៅប្រចាំឆ្នាំ', display(target, item.unit), 'fa-bullseye'],
    ['គម្លាតធៀបនឹងគោលដៅ', gapDisplay(gap, item), 'fa-arrows-up-down']
  ];
  const metricCards = metrics.map(([label, text, icon]) =>
    `<article class="national-card"><span class="national-icon" aria-hidden="true"><i class="fa-solid ${icon}"></i></span>
      <h3>${label}</h3><strong class="national-value${text === missing ? ' missing' : ''}">${text}</strong></article>`
  ).join('');
  const rows = [...yearSelect.options].map(option => {
    const rowYear = Number(option.value);
    const rowIndex = years.indexOf(rowYear);
    const result = item.values[rowIndex];
    const rowTarget = annualTarget(item, rowIndex);
    const rowGap = targetGap(item, rowIndex);
    const status = assessmentStatus(result, rowTarget, rowGap);
    return `<tr${rowYear === year ? ' class="current-year" aria-current="true"' : ''}>
      <th scope="row">${yearFormat.format(rowYear)}</th><td><strong>${display(result, item.unit)}</strong></td>
      <td>${display(rowTarget, item.unit)}</td><td>${gapDisplay(rowGap, item)}</td>
      <td><span class="national-assessment-status ${status}">${assessmentStatuses[status].label}</span></td></tr>`;
  }).join('');
  const entries = years.flatMap((reportYear, i) => item.values[i] == null ? [] : [{
    label: yearFormat.format(reportYear), values: [item.values[i], annualTarget(item, i)]
  }]);
  const criteria = Object.entries(assessmentStatuses).map(([status, { label, description }]) =>
    `<li><span class="national-assessment-status ${status}">${label}</span><p>${description}</p></li>`
  ).join('');
  return `<div class="national-indicator-detail">
    <p class="national-verification-note"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> ${verificationNotice}${reportConfig ? ' ' + reportConfig.note : ''}</p>
    <div class="national-cards national-metrics">${metricCards}</div>
    <details class="national-indicator-info">
      <summary>ព័ត៌មានសូចនាករ និងប្រភពទិន្នន័យ</summary>
      <dl>
        <div><dt>និយមន័យសម្រាប់ការពិនិត្យ</dt><dd>${item.description ?? indicatorDefinitions[item.id] ?? item.label}</dd></div>
        <div><dt>ឯកតា</dt><dd>${item.unit.trim() || 'មិនទាន់បញ្ជាក់ឯកតា'}</dd></div>
        <div><dt>ឆ្នាំដែលមានលទ្ធផល</dt><dd>${years.filter((reportYear, i) => item.values[i] != null).map(y => yearFormat.format(y)).join(' · ')}</dd></div>
        <div><dt>ប្រភពឯកសារយោង</dt><dd><a href="${source}" target="_blank" rel="noopener noreferrer">Google Data Studio ↗</a>${item.source ? ` · <a href="${item.source}" target="_blank" rel="noopener noreferrer">របាយការណ៍លម្អិត ↗</a>` : ''}</dd></div>
        <div><dt>គោលដៅ</dt><dd>${targetNotice}</dd></div>
      </dl>
    </details>
    ${renderColumnChart('លទ្ធផលធៀបនឹងគោលដៅតាមឆ្នាំ', year, entries, ['លទ្ធផល', 'គោលដៅ'], 'indicator-history-chart', item.unit)}
    <section class="national-indicator-history" aria-labelledby="nationalHistoryTitle">
      <header><h2 id="nationalHistoryTitle">តារាងលទ្ធផលតាមឆ្នាំ</h2>
        <p>${targetNotice}</p></header>
      <div class="national-history-scroll" tabindex="0" role="region" aria-labelledby="nationalHistoryTitle">
        <table><thead><tr><th scope="col">ឆ្នាំ</th><th scope="col">លទ្ធផល</th><th scope="col">គោលដៅ</th>
          <th scope="col">គម្លាតធៀបនឹងគោលដៅ</th><th scope="col">ស្ថានភាព</th></tr></thead><tbody>${rows}</tbody></table>
      </div>
      <details class="national-criteria"><summary>លក្ខខណ្ឌវាយតម្លៃបណ្តោះអាសន្ន</summary><ul>${criteria}</ul></details>
    </section>
  </div>`;
}

function renderColumnChart(title, year, entries, series, theme, unit = '%') {
  const heading = `<header><h2>${title}</h2><span>${yearFormat.format(year)}</span></header>`;
  if (entries.every(({ values }) => values.every(value => value == null))) {
    return `<article class="national-chart-panel ${theme}">${heading}
      <p class="national-chart-empty">${missing}</p></article>`;
  }
  const largest = Math.max(unit === '%' ? 100 : 1, ...entries.flatMap(({ values }) => values).filter(value => value != null));
  const magnitude = 10 ** Math.floor(Math.log10(largest / 4));
  const step = Math.ceil(largest / 4 / magnitude) * magnitude;
  const maximum = step * 4;
  const ticks = [4, 3, 2, 1, 0].map(tick =>
    `<span style="top:${(4 - tick) * 25}%">${display(tick * step, unit === '%' ? '%' : '')}</span>`).join('');
  const groups = entries.map(({ label, values }) => {
    const columns = values.map((value, index) => value == null
      ? `<div class="national-column"><span class="national-column-missing" title="${missing}">—</span></div>`
      : `<div class="national-column" style="--bar-height:${value / maximum * 100}%">
          <span class="national-column-value">${display(value, unit === '%' ? '%' : '')}</span>
          <span class="national-column-bar" aria-hidden="true"></span>
        </div>`).join('');
    const summary = values.map((value, index) => `${series[index]} ${display(value, unit)}`).join(' · ');
    return `<li class="national-column-group" aria-label="${label} · ${summary}">
      <div class="national-column-pair" aria-hidden="true">${columns}</div><span>${label}</span></li>`;
  }).join('');
  return `<article class="national-chart-panel ${theme}">
    ${heading}
    <div class="national-chart-scroll" tabindex="0" role="region" aria-label="${title}">
      <div class="national-chart-frame" style="--groups:${entries.length}">
        <div class="national-chart-axis" aria-hidden="true">${ticks}</div>
        <ul>${groups}</ul>
      </div>
    </div>
    <ul class="national-chart-key">${series.map(label => `<li>${label}</li>`).join('')}</ul>
  </article>`;
}

function renderOverviewCharts(year, index) {
  if (index < 0) return `<p class="national-chart-empty">${missing}</p>`;
  if (reportConfig) {
    // Keep each unit on its own scale; counts, rates and ratios are not additive.
    const units = [...new Set(indicators.filter(item => item.assessmentEligible !== false).map(item => item.unit))];
    return units.map((unit, i) => renderColumnChart('លទ្ធផលធៀបនឹងគោលដៅ · ' + unit.trim(), year,
      indicators.filter(item => item.unit === unit && item.assessmentEligible !== false).map(item => ({
        label: item.label, values: [item.values[index], annualTarget(item, index)]
      })), ['លទ្ធផល', 'គោលដៅ'], i % 2 ? 'count-chart' : 'rate-chart', unit)).join('');
  }
  const rates = indicators.filter(item => item.unit === '%').map(item => ({
    label: item.label,
    values: [item.values[index], annualTarget(item, index)]
  }));
  const counts = indicators.filter(item => item.unit !== '%').map(item => {
    const target = annualTarget(item, index);
    return { label: item.label, values: target > 0 ? [item.values[index] / target * 100, 100] : [null, null] };
  });
  return renderColumnChart('លទ្ធផលអត្រាធៀបនឹងគោលដៅ', year, rates, ['លទ្ធផល', 'គោលដៅ'], 'rate-chart') +
    renderColumnChart('សូចនាករគិតជាចំនួនធៀបនឹងគោលដៅ', year, counts,
      ['ភាគរយនៃគោលដៅ', 'គោលដៅ'], 'count-chart');
}

function renderNationalPlan() {
  const year = Number(yearSelect.value);
  const index = years.indexOf(year);

  const charts = document.getElementById('extraCharts');
  charts.classList.toggle('national-overview-charts', !selected && !selectedSubprogram);
  charts.innerHTML = selected || selectedSubprogram ? '' : renderOverviewCharts(year, index);
  document.querySelectorAll('[data-indicator]').forEach(link => {
    const query = new URLSearchParams({ year });
    if (link.dataset.indicator !== 'overview') query.set('indicator', link.dataset.indicator);
    link.href = '?' + query;
  });
  document.querySelectorAll('[data-program]').forEach(link => {
    const query = new URLSearchParams({ year });
    if (link.dataset.program !== '0') query.set('program', link.dataset.program);
    link.href = '?' + query;
  });
  reportConfig?.updateSubprogramNavigation?.(year);
  if (selectedSubprogram) {
    document.getElementById('nationalDetailActions').hidden = false;
    document.getElementById('nationalOverview').href = '?year=' + year + '&program=' + chosenProgram;
    results.innerHTML = reportConfig.renderSubprogramPage(selectedSubprogram);
    return;
  }
  if (selected) {
    document.getElementById('nationalDetailActions').hidden = false;
    document.getElementById('nationalOverview').href = '?year=' + year + (chosenProgram ? '&program=' + chosenProgram : '');
    results.innerHTML = renderDetail(selected, year, index);
    return;
  }

  results.innerHTML = (reportConfig?.renderSubprogramDirectory?.(year, chosenProgram) ?? '') + renderOverview(year, index);
  results.querySelector('.national-assessment-actions').append(excelButton);
}

results.addEventListener('click', event => {
  const filter = event.target.closest('[data-filter], .national-filter-reset');
  if (!filter) return;
  activeStatus = filter.dataset.filter === activeStatus ? null : filter.dataset.filter ?? null;
  renderNationalPlan();
  const selector = activeStatus ? `[data-filter="${activeStatus}"]` : '[data-filter]';
  results.querySelector(selector).focus();
});

yearSelect.addEventListener('change', () => {
  params.set('year', yearSelect.value);
  history.replaceState(null, '', '?' + params);
  renderNationalPlan();
});
const menu = document.getElementById('mobileMenu');
const mask = document.getElementById('sidebarMask');
const sidebar = document.getElementById('reportSidebar');
const desktop = window.matchMedia('(min-width: 791px)');
let desktopExpanded = true;
let mobileExpanded = false;

function syncMenu() {
  const expanded = desktop.matches ? desktopExpanded : mobileExpanded;
  document.body.classList.toggle('menu-open', !desktop.matches && expanded);
  document.body.classList.toggle('national-menu-collapsed', desktop.matches && !expanded);
  sidebar.inert = !expanded;
  menu.setAttribute('aria-expanded', String(expanded));
}

function setMenu(open) {
  if (desktop.matches) desktopExpanded = open;
  else mobileExpanded = open;
  syncMenu();
  if (!desktop.matches && open) current.focus();
}
menu.addEventListener('click', () => setMenu(sidebar.inert));
mask.addEventListener('click', () => {
  setMenu(false);
  menu.focus();
});
desktop.addEventListener('change', syncMenu);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !desktop.matches && mobileExpanded) {
    setMenu(false);
    menu.focus();
  }
});
syncMenu();
renderNationalPlan();

excelButton.addEventListener('click', () => {
  if (selectedSubprogram) {
    reportConfig.exportSubprogram(selectedSubprogram);
    return;
  }
  const year = Number(yearSelect.value);
  const index = years.indexOf(year);
  const items = selected ? [selected] : indicators.filter(item => !activeStatus ||
    assessmentStatus(item.values[index], annualTarget(item, index), targetGap(item, index)) === activeStatus);
  const exportYears = selected ? [...yearSelect.options].map(option => Number(option.value)) : [year];
  const rows = [[...(reportConfig ? ['កម្មវិធី'] : []), 'សូចនាករ', 'ឆ្នាំ', 'លទ្ធផល', 'ឯកតា', 'គោលដៅ', 'គម្លាតធៀបនឹងគោលដៅ', 'ឯកតាគម្លាត', 'ស្ថានភាព']];
  for (const item of items) {
    for (const exportYear of exportYears) {
      const index = years.indexOf(exportYear);
      const value = item.values[index];
      const target = annualTarget(item, index);
      const gap = targetGap(item, index);
      const status = assessmentStatus(value, target, gap);
      rows.push([...(reportConfig ? [reportConfig.programName(item.program)] : []), item.label, exportYear, value ?? missing, item.unit.trim() || 'មិនទាន់បញ្ជាក់ឯកតា', target ?? missing,
        gap ?? missing, gapUnit(item).trim(), assessmentStatuses[status].label]);
    }
  }
  rows.push([], ['ប្រភព', source], ['គោលដៅ', targetNotice],
    ['លក្ខខណ្ឌវាយតម្លៃបណ្តោះអាសន្ន', Object.values(assessmentStatuses).map(status => status.label + ' · ' + status.description).join(' | ')],
    ['ការផ្ទៀងផ្ទាត់', verificationNotice]);
  if (reportConfig) rows.push(['កំណត់សម្គាល់', reportConfig.note], ...[...new Set(items.map(item => item.program))].map(program =>
    [reportConfig.programName(program), reportConfig.indicators.find(item => item.program === program).source]));
  ExcelExport.download(selected ? 'moeys-' + selected.id + '-history' : 'moeys-' + (reportConfig ? 'education-strategy' + (chosenProgram ? '-program-' + chosenProgram : '') : 'national-plan') + '-' + year, rows);
});
