(() => {
  const config = educationPlanConfig;
  config.subprograms = educationSubprograms;
  const khmerCode = code => code.replace(/\d/g, digit => '០១២៣៤៥៦៧៨៩'[Number(digit)]);
  const label = item => 'អនុកម្មវិធី ' + khmerCode(item.id);
  const href = (item, year) => '?' + new URLSearchParams({ program: item.program, subprogram: item.id, year });
  const catalogueNotice = 'នេះជាបញ្ជីអនុកម្មវិធី និងសូចនាករតាមប្រភពដើម។ តួលេខលម្អិតមិនទាន់បាននាំចូលក្នុងតារាងនេះទេ។ សូមបើករបាយការណ៍ដើម ហើយជ្រើសឆ្នាំនៅទីនោះ។';

  // Keep the source hierarchy: 13 subprograms, with four sections under 5.3.
  const groupItems = (items, render) => {
    let humanResourcesShown = false;
    return items.map(item => {
      if (!item.parent) return render(item);
      if (humanResourcesShown) return '';
      humanResourcesShown = true;
      return `<details class="strategy-human-resources" open><summary>អនុកម្មវិធី ៥.៣ · ការគ្រប់គ្រងធនធានមនុស្ស</summary>
        <div>${items.filter(child => child.parent === '5.3').map(render).join('')}</div></details>`;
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
      data-subprogram="${item.id}" href="${href(item, 2025)}"><span>${label(item)}</span><small>${item.title}</small></a>`);
    group.append(children);
  }

  config.updateSubprogramNavigation = year => {
    document.querySelectorAll('[data-subprogram]').forEach(link => {
      const item = config.subprograms.find(item => item.id === link.dataset.subprogram);
      link.href = href(item, year);
    });
  };

  config.renderSubprogramDirectory = (year, program) => {
    const programs = program ? [program] : [1, 2, 3, 4, 5];
    const renderCard = item => `<a class="strategy-subprogram-card" href="${href(item, year)}">
      <span class="strategy-subprogram-code">${label(item)}</span><strong>${item.title}</strong>
      <span class="strategy-subprogram-more">បញ្ជីសូចនាករ <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span></a>`;
    return `<section class="strategy-subprogram-directory" aria-labelledby="strategySubprogramTitle">
      <header><h2 id="strategySubprogramTitle">កម្មវិធី និងអនុកម្មវិធី</h2><p>ជ្រើសអនុកម្មវិធី ដើម្បីមើលបញ្ជីសូចនាករ និងរបាយការណ៍ដើម។</p></header>
      ${programs.map(p => `<details class="strategy-program-directory" ${program ? 'open' : ''}>
        <summary>${config.programName(p)}</summary>
        <div class="strategy-subprogram-grid">${groupItems(config.subprograms.filter(item => item.program === p), renderCard)}</div>
      </details>`).join('')}
    </section>`;
  };

  config.renderSubprogramPage = item => `<section class="strategy-subprogram-detail">
    <header class="strategy-source-header"><div><p>${config.programName(item.program)} · ${label(item)}</p>
      <h2>${item.title}</h2></div><a class="strategy-source-button" href="${item.source}" target="_blank" rel="noopener noreferrer">
      មើលតួលេខក្នុងរបាយការណ៍ដើម <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a></header>
    <p class="national-verification-note">${catalogueNotice}</p>
    <div class="strategy-catalogue-heading"><h3>បញ្ជីសូចនាករ</h3><span>${item.indicators.length}</span></div>
    <div class="strategy-catalogue-table" tabindex="0" role="region" aria-label="បញ្ជីសូចនាករ"><table><thead><tr><th scope="col">ល.រ</th><th scope="col">ឈ្មោះសូចនាករតាមប្រភពដើម (ភាសាខ្មែរ)</th></tr></thead>
      <tbody>${item.indicators.map((name, index) => `<tr><td>${index + 1}</td><th scope="row" translate="no" lang="km">${name}</th></tr>`).join('')}</tbody></table></div>
  </section>`;

  config.exportSubprogram = item => {
    const rows = [['កម្មវិធី', 'អនុកម្មវិធី', 'ឈ្មោះអនុកម្មវិធី', 'ល.រ', 'សូចនាករ', 'ប្រភព']];
    item.indicators.forEach((name, index) => rows.push([config.programName(item.program), item.id, item.title, index + 1, name, item.source]));
    rows.push([], ['កំណត់សម្គាល់', catalogueNotice]);
    ExcelExport.download('moeys-subprogram-' + item.id + '-indicator-catalogue', rows);
  };
})();
