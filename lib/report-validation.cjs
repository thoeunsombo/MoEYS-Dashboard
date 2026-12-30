'use strict';

// Validate future entry requests against server-owned catalogue metadata.
// Owner, workflow status, permissions and audit fields are never client-settable.
function validateInput(input, { model, organizations = [] } = {}) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) return ['Expected an entry object'];
  const allowed = new Set(['indicatorId', 'organizationId', 'reportingYear', 'dimensions', 'value', 'missingReason', 'notes', 'evidenceIds', 'revision']);
  for (const key of Object.keys(input)) if (!allowed.has(key)) errors.push('Unexpected field: ' + key);
  const indicator = model?.indicators?.find(item => item.id === input.indicatorId);
  if (!indicator) errors.push('Unknown indicator');
  if (!organizations.some(item => item.id === input.organizationId)) errors.push('Unknown organization');
  if (!Number.isInteger(input.reportingYear) || input.reportingYear < model?.framework.startYear || input.reportingYear > model?.framework.endYear) errors.push('Invalid reporting year');
  if (!Object.hasOwn(input, 'value')) errors.push('Value is required; use null with a missing reason');
  if (!indicator || indicator.verificationStatus !== 'verified' || !['number', 'boolean'].includes(indicator.valueType) || (indicator.valueType === 'number' && !indicator.unit)) errors.push('Indicator metadata must be verified before data entry');
  if (input.value === null) {
    if (!['not_reported', 'not_available', 'not_applicable'].includes(input.missingReason)) errors.push('Missing reason is required for null values');
  } else {
    if (input.missingReason != null) errors.push('A reported value must not have a missing reason');
    if (indicator?.valueType === 'number') {
      if (typeof input.value !== 'number' || !Number.isFinite(input.value)) errors.push('Expected a finite number');
      else {
        if (indicator.minimum != null && input.value < indicator.minimum) errors.push('Value below configured minimum');
        if (indicator.maximum != null && input.value > indicator.maximum) errors.push('Value above configured maximum');
      }
    }
    if (indicator?.valueType === 'boolean' && typeof input.value !== 'boolean') errors.push('Expected a boolean');
  }
  const dimensions = input.dimensions;
  if (!dimensions || typeof dimensions !== 'object' || Array.isArray(dimensions)) errors.push('Dimensions must be an object');
  else {
    const definitions = indicator?.allowedDimensions ?? [];
    for (const key of Object.keys(dimensions)) {
      const definition = definitions.find(item => item.key === key);
      if (!definition || !definition.values.includes(dimensions[key])) errors.push('Invalid dimension: ' + key);
    }
    for (const definition of definitions) {
      if (!Object.hasOwn(dimensions, definition.key)) errors.push('Missing dimension: ' + definition.key);
    }
  }
  if (input.revision != null && (!Number.isInteger(input.revision) || input.revision < 1)) errors.push('Invalid revision');
  if (input.notes != null && (typeof input.notes !== 'string' || input.notes.length > 10000)) errors.push('Invalid notes');
  if (input.evidenceIds != null && (!Array.isArray(input.evidenceIds) || input.evidenceIds.some(id => typeof id !== 'string' || !id))) errors.push('Invalid evidence references');
  return errors;
}

module.exports = { validateInput };
