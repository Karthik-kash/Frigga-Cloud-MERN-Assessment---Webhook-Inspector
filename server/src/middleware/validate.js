// Parses and coerces input with a zod schema. zod rejects objects where a string is
// expected, which blocks NoSQL operator injection such as ?q[$ne]=x.
module.exports = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) return next(result.error);
  req[source] = result.data;
  next();
};
