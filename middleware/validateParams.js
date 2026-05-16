const validateAdminParams = (req, res, next) => {
  const { limit, page, status, sort } = req.query;

  if (limit && isNaN(Number(limit))) {
    return res.status(400).json({ error: 'Limit must be a number' });
  }
  if (page && isNaN(Number(page))) {
    return res.status(400).json({ error: 'Page must be a number' });
  }
  
  // Basic sanitization
  if (status && typeof status !== 'string') {
    return res.status(400).json({ error: 'Invalid status' });
  }
  
  if (sort && typeof sort !== 'string') {
    return res.status(400).json({ error: 'Invalid sort field' });
  }

  next();
};

module.exports = validateAdminParams;
