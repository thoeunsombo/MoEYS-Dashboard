// Adapt the existing strategy records to the same assessment view as the national plan.
// Values and gaps remain in their original units; no missing years are extrapolated.
const educationPlanConfig = {
  title: 'ផែនការយុទ្ធសាស្ត្រវិស័យអប់រំ ឆ្នាំ២០២៤–២០២៨',
  years: [2024, 2025],
  source: 'https://datastudio.google.com/reporting/8d355b90-36f9-4edb-a1a1-096dad04aba9/page/p_p8vuiixy0d',
  programName: program => 'កម្មវិធីទី' + '១២៣៤៥'[program - 1],
  note: 'សមាមាត្ររក្សាឯកតាដើម។ សូចនាករដែលមិនទាន់បញ្ជាក់ឯកតា មិនទាន់វាយតម្លៃ។',
  indicators: programs.flatMap((rows, index) => rows.map((row, position) => ({
    id: 'strategy-' + (index + 1) + '-' + (position + 1),
    program: index + 1,
    label: row[0],
    unit: row[1] === '%' ? '%' : row[1] ? ' ' + row[1] : '',
    values: [row[2], row[3]],
    targetGaps: [row[4], row[5]],
    assessmentEligible: Boolean(row[1]),
    source: 'https://lookerstudio.google.com/reporting/' + programReports[index]
  })))
};
