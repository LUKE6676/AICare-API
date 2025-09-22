const express = require('express');
const router = express.Router();
const Article = require('../models/Article');

// GET /api/articles
router.get('/', async (req, res) => {
  try {
    const { category, status, keyword } = req.query;
    const filter = {};

    if (category) {
      filter.category = category;
    }

    if (status) {
      filter.status = status;
    }

    if (keyword) {
      filter.$or = [
        { title: { $regex: keyword, $options: 'i' } },
        { content: { $regex: keyword, $options: 'i' } },
        { keywords: { $in: [new RegExp(keyword, 'i')] } }
      ];
    }

    const articles = await Article.find(filter)
      .sort({ updatedAt: -1 });

    res.json({
      success: true,
      data: articles
    });
  } catch (error) {
    res.status(500).json({
      error: '取得文章列表失敗: ' + error.message
    });
  }
});

// POST /api/articles
router.post('/', async (req, res) => {
  try {
    const { title, category, content, keywords, status } = req.body;

    // 基本驗證
    if (!title) {
      return res.status(400).json({
        error: 'title 為必填欄位'
      });
    }

    if (!category) {
      return res.status(400).json({
        error: 'category 為必填欄位'
      });
    }

    if (!content) {
      return res.status(400).json({
        error: 'content 為必填欄位'
      });
    }

    // 驗證 status 值
    if (status && !['draft', 'published'].includes(status)) {
      return res.status(400).json({
        error: 'status 必須是 draft 或 published'
      });
    }

    const article = new Article({
      title,
      category,
      content,
      keywords: keywords || [],
      status: status || 'draft'
    });

    await article.save();

    res.status(201).json({
      success: true,
      data: article
    });
  } catch (error) {
    res.status(500).json({
      error: '建立文章失敗: ' + error.message
    });
  }
});

// PUT /api/articles/:id
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { title, category, content, keywords, status } = req.body;

    // 驗證文章是否存在
    const article = await Article.findById(id);
    if (!article) {
      return res.status(404).json({
        error: '文章不存在'
      });
    }

    // 驗證 status 值
    if (status && !['draft', 'published'].includes(status)) {
      return res.status(400).json({
        error: 'status 必須是 draft 或 published'
      });
    }

    // 更新欄位
    if (title) article.title = title;
    if (category) article.category = category;
    if (content) article.content = content;
    if (keywords) article.keywords = keywords;
    if (status) article.status = status;

    await article.save();

    res.json({
      success: true,
      data: article
    });
  } catch (error) {
    res.status(500).json({
      error: '更新文章失敗: ' + error.message
    });
  }
});

module.exports = router;