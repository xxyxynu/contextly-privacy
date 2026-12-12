importScripts('vendor/diff.js', 'engine.js', 'audit.js');
onmessage = ({ data: { a, b, opts, ranges, allowed } }) => {
  try {
    const result = Engine.compare(a, b, opts);
    result.warnings = Engine.warnings(a, b, ranges);
    result.audit = Audit.audit(a, b, result, opts, allowed);
    postMessage(result);
  } catch (error) {
    postMessage({ error: error.message });
  }
};
