'use strict';
const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const publicController = require('../controllers/publicController');

router.get('/', asyncHandler(publicController.listCouriers));

module.exports = router;
