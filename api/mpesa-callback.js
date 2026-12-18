module.exports = (req, res) => {
  return res.status(200).json({
    message: "QuickPesa callback route is working"
  });
};
