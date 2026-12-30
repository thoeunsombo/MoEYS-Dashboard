'use strict';
// One-time bootstrap. Fail on conflicts instead of overwriting verified metadata.
const model = require('../data/education-structure.json');
const { validate } = require('../js/education-structure.js');

function seedSql() {
  validate(model);
  if (model.schemaVersion !== 1 || model.observations.length || model.targets.length ||
      model.indicators.some(i => i.verificationStatus !== 'awaiting_verification')) {
    throw Error('Only the initial unverified catalogue may be seeded');
  }
  const sql = ['BEGIN;', 'SET LOCAL standard_conforming_strings = on;'];
  function insert(table, fields, rows) {
    const keys = fields.split(' ');
    const columns = fields.replace(/[A-Z]/g, c => '_' + c.toLowerCase()).replaceAll(' ', ',');
    function quote(value) {
      if (value === null) return 'NULL';
      if (value === undefined) throw Error('Missing field in ' + table);
      return "'" + String(value).replaceAll("'", "''") + "'";
    }
    const values = rows.map(row => '(' + keys.map(k => quote(row[k])).join(',') + ')');
    if (values.length) sql.push('INSERT INTO reporting.' + table + ' (' + columns + ') VALUES\n' + values.join(',\n') + ';');
  }
  const f = model.framework;
  insert('frameworks','id nameKm startYear endYear',[f]);
  insert('programs','id frameworkId code nameKm',model.programs);
  insert('subprograms','id programId code nameKm',model.subprograms);
  insert('components','id subprogramId code nameKm',model.components);
  insert('indicators','id frameworkId programId subprogramId componentId nameKm sourceUrl sourcePosition legacyId',model.indicators);
  const periods = [];
  for (let year=f.startYear; year<=f.endYear; year++) periods.push({ frameworkId:f.id, reportingYear:year });
  insert('reporting_periods','frameworkId reportingYear',periods);
  return [...sql,'COMMIT;',''].join('\n');
}
if (require.main === module) process.stdout.write(seedSql());
module.exports = { seedSql };
