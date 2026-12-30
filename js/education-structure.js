// Shared catalogue model for the static dashboard and a future backend seed.
// IDs are internal identifiers, not official M&E indicator codes.
const EducationStructure = (() => {
  const frameworkId = 'esp-2024-2028';
  const id = (type, code) => `${frameworkId}-${type}-${String(code).replaceAll('.', '-')}`;

  function build(sourcePages, programIndicators) {
    const programs = [1, 2, 3, 4, 5].map(code => ({
      id: id('program', code), frameworkId, code: String(code),
      nameKm: 'កម្មវិធីទី' + '១២៣៤៥'[code - 1]
    }));
    const subprograms = [];
    const components = [];
    const indicators = [];
    const pages = [];
    const addSubprogram = (code, program, nameKm) => {
      if (!subprograms.some(item => item.code === code)) subprograms.push({
        id: id('subprogram', code), programId: id('program', program), code, nameKm
      });
    };
    for (const page of sourcePages) {
      const subprogramCode = page.parent || page.id;
      addSubprogram(subprogramCode, page.program,
        page.parent ? 'ការគ្រប់គ្រងធនធានមនុស្ស' : page.title);
      const componentId = page.parent ? id('component', page.id) : null;
      if (componentId) components.push({
        id: componentId, subprogramId: id('subprogram', subprogramCode), code: page.id,
        nameKm: page.title.split(' · ').slice(1).join(' · ') || page.title
      });
      const pageIndicatorIds = page.indicators.map((nameKm, index) => {
        // Freeze this ID when migrating the seed. Reordering must not regenerate IDs.
        const indicatorId = `${id('indicator', page.id)}-${String(index + 1).padStart(3, '0')}`;
        indicators.push({
          id: indicatorId, frameworkId, programId: id('program', page.program),
          subprogramId: id('subprogram', subprogramCode), componentId,
          nameKm, officialCode: null, category: null, unit: null, valueType: null,
          direction: null, allowedDimensions: [], minimum: null, maximum: null,
          verificationStatus: 'awaiting_verification', sourceUrl: page.source,
          sourcePosition: index + 1, legacyId: null
        });
        return indicatorId;
      });
      pages.push({ code: page.id, programId: id('program', page.program),
        subprogramId: id('subprogram', subprogramCode), componentId,
        sourceUrl: page.source, indicatorIds: pageIndicatorIds });
    }
    // Program-level key indicators are separate from subprogram source entries.
    // Their numeric demonstration/transcription values are intentionally not seeded.
    for (const item of programIndicators) indicators.push({
      id: `${frameworkId}-indicator-${item.id}`, frameworkId,
      programId: id('program', item.program), subprogramId: null, componentId: null,
      nameKm: item.label, officialCode: null, category: null, unit: null,
      valueType: null, direction: null, allowedDimensions: [], minimum: null, maximum: null,
      verificationStatus: 'awaiting_verification', sourceUrl: item.source,
      sourcePosition: null, legacyId: item.id
    });
    const model = {
      schemaVersion: 1,
      framework: { id: frameworkId, nameKm: 'ផែនការយុទ្ធសាស្ត្រវិស័យអប់រំ ឆ្នាំ២០២៤–២០២៨', startYear: 2024, endYear: 2028 },
      programs, subprograms, components, indicators, sourcePages: pages,
      observations: [], targets: []
    };
    validate(model);
    return model;
  }

  function validate(model) {
    const seen = new Set([model.framework.id]);
    for (const collection of ['programs', 'subprograms', 'components', 'indicators']) {
      for (const record of model[collection]) {
        if (!record.id || seen.has(record.id)) throw Error('Duplicate or missing ID: ' + record.id);
        seen.add(record.id);
      }
    }
    const programById = new Map(model.programs.map(item => [item.id, item]));
    const subprogramById = new Map(model.subprograms.map(item => [item.id, item]));
    const componentById = new Map(model.components.map(item => [item.id, item]));
    for (const program of model.programs) {
      if (program.frameworkId !== model.framework.id) throw Error('Invalid framework');
    }
    for (const sub of model.subprograms) {
      if (!programById.has(sub.programId)) throw Error('Unknown parent program');
    }
    for (const component of model.components) {
      if (!subprogramById.has(component.subprogramId)) throw Error('Unknown parent subprogram');
    }
    for (const indicator of model.indicators) {
      if (indicator.frameworkId !== model.framework.id || !programById.has(indicator.programId)) throw Error('Invalid indicator program');
      const sub = subprogramById.get(indicator.subprogramId);
      if (indicator.subprogramId && sub?.programId !== indicator.programId) throw Error('Indicator assigned across programs');
      if (indicator.componentId && componentById.get(indicator.componentId)?.subprogramId !== indicator.subprogramId) throw Error('Indicator assigned across subprograms');
    }
    return true;
  }
  return { build, validate };
})();
if (typeof module !== 'undefined') module.exports = EducationStructure;
