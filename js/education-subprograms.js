(() => {
  const config = educationPlanConfig;
  const structure = EducationStructure.build(educationSubprograms, config.indicators);
  config.structure = structure;
  config.subprograms = educationSubprograms;
  const indicatorById = new Map(structure.indicators.map(item => [item.id, item]));
  for (const item of config.subprograms) {
    const page = structure.sourcePages.find(page => page.code === item.id);
    item.indicatorRecords = page.indicatorIds.map(id => indicatorById.get(id));
    item.subprogramRecord = structure.subprograms.find(sub => sub.id === page.subprogramId);
    item.componentRecord = structure.components.find(part => part.id === page.componentId) ?? null;
  }
  const khmerCode = code => code.replace(/\d/g, digit => '០១២៣៤៥៦៧៨៩'[Number(digit)]);
  const label = item => (item.parent ? 'ផ្នែករង ' : 'អនុកម្មវិធី ') + khmerCode(item.id);
  const breadcrumb = item => config.programName(item.program) + ' · ' +
    (item.parent ? 'អនុកម្មវិធី ' + khmerCode(item.parent) + ' · ' : '') + label(item);
  const href = (item, year) => '?' + new URLSearchParams({ program: item.program, subprogram: item.id, year });
  const catalogueNotice = 'បញ្ជីសូចនាករយោងតាមរបាយការណ៍ដើម។ តួលេខប្រចាំឆ្នាំ និងគោលដៅមិនទាន់បាននាំចូល ដូច្នេះមិនទាន់អាចវាយតម្លៃសមិទ្ធកម្មបានទេ។';
  const pending = 'រង់ចាំតួលេខ';
  const normalize = value => value.normalize('NFC').toLowerCase()
    .replace(/[០-៩]/g, digit => '០១២៣៤៥៦៧៨៩'.indexOf(digit))
    .replace(/[\s\u200b\u200c\u200d]+/g, '');
  const matches = (name, query) => normalize(name).includes(normalize(query));

  // Keep the source hierarchy: 13 subprograms, with four sections under 5.3.
  const groupItems = (items, render) => {
    let humanResourcesShown = false;
    return items.map(item => {
      if (!item.parent) return render(item);
      if (humanResourcesShown) return '';
      humanResourcesShown = true;
      return `<details class="strategy-human-resources" open><summary>អនុកម្មវិធី ៥.៣ · ការគ្រប់គ្រងធនធានមនុស្ស</summary>
        <div>${items.filter(child => child.parent === item.parent).map(render).join('')}</div></details>`;
    }).join('');
  };

  for (let program = 1; program <= 5; program++) {
    const link = document.querySelector(`[data-program="${program}"]`);
    const group = document.createElement('details');
    group.className = 'strategy-nav-group';
    group.dataset.programGroup = program;
    group.open = Number(new URLSearchParams(location.search).get('program')) === program;
    const items = config.subprograms.filter(item => item.program === program);
    group.innerHTML = `<summary>${config.programName(program)}</summary>`;
    link.replaceWith(group);
    link.textContent = 'ទិដ្ឋភាពកម្មវិធី';
    group.append(link);
    const children = document.createElement('div');
    children.innerHTML = groupItems(items, item => `<a class="indicator-link strategy-subprogram-link"
      data-subprogram="${item.id}" href="${href(item, 2025)}"><span>${label(item)}</span><small>${item.componentRecord?.nameKm ?? item.subprogramRecord.nameKm}</small></a>`);
    group.append(children);
  }

  config.updateSubprogramNavigation = year => {
    document.querySelectorAll('[data-subprogram]').forEach(link => {
      const item = config.subprograms.find(item => item.id === link.dataset.subprogram);
      link.href = href(item, year);
    });
  };

  config.renderSubprogramPage = item => `<section class="strategy-subprogram-detail">
    <header class="strategy-source-header"><div><p>${breadcrumb(item)}</p>
      <h2>ទិដ្ឋភាពសូចនាករ</h2></div><span class="strategy-data-badge"><i class="fa-solid fa-clock" aria-hidden="true"></i> ${pending}</span></header>
    <div class="strategy-summary-cards" aria-label="សង្ខេបស្ថានភាពទិន្នន័យ">
      <article><i class="fa-solid fa-list-check" aria-hidden="true"></i><h3>សូចនាករសរុប</h3><strong>${item.indicators.length}</strong><p>តាមបញ្ជីរបាយការណ៍ដើម</p></article>
      <article class="numeric"><i class="fa-solid fa-database" aria-hidden="true"></i><h3>មានតួលេខក្នុងប្រព័ន្ធ</h3><strong>0</strong><p>សូចនាករដែលបាននាំចូលតួលេខ</p></article>
      <article class="pending"><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i><h3>${pending}</h3><strong>${item.indicators.length}</strong><p>មិនទាន់វាយតម្លៃសមិទ្ធកម្ម</p></article>
    </div>
    <details class="strategy-data-info"><summary>ព័ត៌មានទិន្នន័យ និងការវាយតម្លៃ</summary><p>${catalogueNotice}</p><p>ប្រភពឯកសារយោង៖ Google Data Studio · ${label(item)}</p></details>
    <div class="strategy-catalogue-toolbar">
      <div><h3 id="strategyCatalogueTitle">បញ្ជីសូចនាករ</h3><p id="strategyMatchCount" role="status">បង្ហាញ ${item.indicators.length} / ${item.indicators.length}</p></div>
      <div class="strategy-catalogue-search"><label for="strategyIndicatorSearch">ស្វែងរកក្នុងបញ្ជីសូចនាករ</label>
        <div><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i><input id="strategyIndicatorSearch" type="search" placeholder="ស្វែងរកឈ្មោះសូចនាករ…" aria-controls="strategyCatalogueRows" autocomplete="off">
        <button type="button" id="strategySearchClear" hidden aria-label="លុបពាក្យស្វែងរក">×</button></div></div>
    </div>
    <div class="strategy-catalogue-table" tabindex="0" role="region" aria-labelledby="strategyCatalogueTitle"><table><thead><tr><th scope="col">ល.រ</th><th scope="col">ឈ្មោះសូចនាករតាមប្រភពដើម (ភាសាខ្មែរ)</th><th scope="col">ស្ថានភាពទិន្នន័យ</th></tr></thead>
      <tbody id="strategyCatalogueRows">${item.indicatorRecords.map((indicator, index) => `<tr data-catalogue-row data-indicator-id="${indicator.id}"><td><span class="strategy-row-number">${index + 1}</span></td><th scope="row" translate="no" lang="km">${indicator.nameKm}</th><td><span class="strategy-data-badge">${pending}</span></td></tr>`).join('')}
      <tr id="strategyCatalogueEmpty" hidden><td colspan="3">រកមិនឃើញសូចនាករ</td></tr></tbody></table></div>
  </section>`;

  function filterCatalogue() {
    const input = document.getElementById('strategyIndicatorSearch');
    if (!input) return;
    let visible = 0;
    const rows = document.querySelectorAll('[data-catalogue-row]');
    rows.forEach(row => {
      row.hidden = !matches(row.querySelector('th').textContent, input.value);
      if (!row.hidden) visible++;
    });
    document.getElementById('strategyMatchCount').textContent = `បង្ហាញ ${visible} / ${rows.length}`;
    document.getElementById('strategyCatalogueEmpty').hidden = visible > 0;
    document.getElementById('strategySearchClear').hidden = !input.value;
    document.getElementById('nationalExcel').disabled = visible === 0;
  }
  document.getElementById('nationalResults').addEventListener('input', event => {
    if (event.target.id === 'strategyIndicatorSearch') filterCatalogue();
  });
  document.getElementById('nationalResults').addEventListener('click', event => {
    if (!event.target.closest('#strategySearchClear')) return;
    const input = document.getElementById('strategyIndicatorSearch');
    input.value = '';
    filterCatalogue();
    input.focus();
  });

  config.exportSubprogram = item => {
    const query = document.getElementById('strategyIndicatorSearch')?.value ?? '';
    const rows = [['កម្មវិធី', 'លេខកូដអនុកម្មវិធី', 'ឈ្មោះអនុកម្មវិធី', 'លេខកូដផ្នែករង', 'ឈ្មោះផ្នែករង', 'លេខសម្គាល់សូចនាករក្នុងប្រព័ន្ធ', 'ល.រ', 'សូចនាករ', 'ស្ថានភាពទិន្នន័យ', 'ប្រភព']];
    item.indicatorRecords.forEach((indicator, index) => {
      if (matches(indicator.nameKm, query)) rows.push([config.programName(item.program), item.subprogramRecord.code, item.subprogramRecord.nameKm,
        item.componentRecord?.code ?? '', item.componentRecord?.nameKm ?? '', indicator.id, index + 1, indicator.nameKm, pending, item.source]);
    });
    rows.push([], ['កំណត់សម្គាល់', catalogueNotice]);
    ExcelExport.download('moeys-subprogram-' + item.id + '-indicator-catalogue', rows);
  };
})();
