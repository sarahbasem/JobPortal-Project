class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const badRequest = (m) => new HttpError(400, m);
const unauthorized = (m = 'Authentication required') => new HttpError(401, m);
const forbidden = (m = 'You are not allowed to do this') => new HttpError(403, m);
const notFound = (m = 'Not found') => new HttpError(404, m);

/** Throw 400 if any of the fields is missing or empty. */
function need(obj, fields) {
  const missing = fields.filter((f) => obj?.[f] === undefined || obj[f] === null || obj[f] === '');
  if (missing.length) throw badRequest(`Missing required field(s): ${missing.join(', ')}`);
}

/** Parse a positive integer from a path/query/body value. */
function toId(value, name = 'id') {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw badRequest(`${name} must be a positive integer`);
  return n;
}

/** Build "col = ?, col2 = ?" from the allowed keys present in body. */
function buildUpdate(body, allowed) {
  const cols = allowed.filter((k) => body[k] !== undefined);
  return { cols, sql: cols.map((c) => `\`${c}\` = ?`).join(', '), values: cols.map((c) => body[c]) };
}

/** Express error handler: turns HttpErrors and MySQL errors into JSON responses. */
function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });

  // Business rules raised by the database triggers / procedures (SIGNAL SQLSTATE '45000')
  if (err.sqlState === '45000') {
    const status = /may not|not allowed/i.test(err.sqlMessage) ? 403 : 422;
    return res.status(status).json({ error: err.sqlMessage });
  }
  switch (err.code) {
    case 'ER_DUP_ENTRY':
      return res.status(409).json({ error: 'This record already exists', detail: err.sqlMessage });
    case 'ER_NO_REFERENCED_ROW_2':
      return res.status(400).json({ error: 'A referenced record does not exist', detail: err.sqlMessage });
    case 'ER_ROW_IS_REFERENCED_2':
      return res.status(409).json({ error: 'This record is still in use and cannot be removed' });
    case 'ER_CHECK_CONSTRAINT_VIOLATED':
      return res.status(400).json({ error: 'A value breaks a database rule', detail: err.sqlMessage });
    case 'ER_DATA_TOO_LONG':
    case 'ER_TRUNCATED_WRONG_VALUE':
    case 'ER_WRONG_VALUE_FOR_TYPE':
      return res.status(400).json({ error: 'Invalid value', detail: err.sqlMessage });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
}

module.exports = { HttpError, badRequest, unauthorized, forbidden, notFound, need, toId, buildUpdate, errorHandler };
