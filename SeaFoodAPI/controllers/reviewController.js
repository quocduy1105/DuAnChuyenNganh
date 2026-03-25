import db from '../config/db.js';

// Create a new review
export const createReview = async (req, res) => {
  try {
    const { productId, rating, comment } = req.body;
    const userId = req.user.Id;

    // Validate rating
    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Rating phải từ 1 đến 5 sao' });
    }

    // Check if product exists
    const [product] = await db.query('SELECT Id FROM products WHERE Id = ?', [productId]);
    if (product.length === 0) {
      return res.status(404).json({ message: 'Không tìm thấy sản phẩm' });
    }

    // Check if user already reviewed this product
    const [existingReview] = await db.query(
      'SELECT Id FROM reviews WHERE ProductId = ? AND UserId = ?',
      [productId, userId]
    );

    if (existingReview.length > 0) {
      return res.status(400).json({ message: 'Bạn đã đánh giá sản phẩm này rồi' });
    }

    // Create review
    const [result] = await db.query(
      'INSERT INTO reviews (ProductId, UserId, Rating, Comment) VALUES (?, ?, ?, ?)',
      [productId, userId, rating, comment || null]
    );

    res.status(201).json({
      message: 'Đánh giá đã được gửi thành công',
      reviewId: result.insertId
    });
  } catch (error) {
    console.error('Error creating review:', error);
    res.status(500).json({ message: 'Lỗi server khi tạo đánh giá' });
  }
};

// Get all reviews for a product
export const getProductReviews = async (req, res) => {
  try {
    const { productId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;

    // Get reviews with user information
    const [reviews] = await db.query(
      `SELECT 
        r.Id, 
        r.Rating, 
        r.Comment, 
        r.CreatedAt,
        r.UpdatedAt,
        u.FullName,
        u.Id as UserId
      FROM reviews r
      INNER JOIN users u ON r.UserId = u.Id
      WHERE r.ProductId = ?
      ORDER BY r.CreatedAt DESC
      LIMIT ? OFFSET ?`,
      [productId, limit, offset]
    );

    // Get total count
    const [countResult] = await db.query(
      'SELECT COUNT(*) as total FROM reviews WHERE ProductId = ?',
      [productId]
    );

    res.json({
      reviews,
      pagination: {
        page,
        limit,
        total: countResult[0].total,
        totalPages: Math.ceil(countResult[0].total / limit)
      }
    });
  } catch (error) {
    console.error('Error getting product reviews:', error);
    res.status(500).json({ message: 'Lỗi server khi lấy đánh giá' });
  }
};

// Get average rating for a product
export const getAverageRating = async (req, res) => {
  try {
    const { productId } = req.params;

    const [result] = await db.query(
      `SELECT 
        ROUND(AVG(Rating), 1) as averageRating,
        COUNT(*) as totalReviews
      FROM reviews 
      WHERE ProductId = ?`,
      [productId]
    );

    res.json({
      averageRating: result[0].averageRating || 0,
      totalReviews: result[0].totalReviews || 0
    });
  } catch (error) {
    console.error('Error getting average rating:', error);
    res.status(500).json({ message: 'Lỗi server khi lấy điểm trung bình' });
  }
};

// Get all reviews by a user
export const getUserReviews = async (req, res) => {
  try {
    const { userId } = req.params;

    const [reviews] = await db.query(
      `SELECT 
        r.Id, 
        r.Rating, 
        r.Comment, 
        r.CreatedAt,
        r.UpdatedAt,
        p.Name as ProductName,
        p.Id as ProductId,
        p.ImageUrl as ProductImage
      FROM reviews r
      INNER JOIN products p ON r.ProductId = p.Id
      WHERE r.UserId = ?
      ORDER BY r.CreatedAt DESC`,
      [userId]
    );

    res.json({ reviews });
  } catch (error) {
    console.error('Error getting user reviews:', error);
    res.status(500).json({ message: 'Lỗi server khi lấy đánh giá của người dùng' });
  }
};

// Update a review
export const updateReview = async (req, res) => {
  try {
    const { id } = req.params;
    const { rating, comment } = req.body;
    const userId = req.user.Id;

    // Validate rating
    if (rating && (rating < 1 || rating > 5)) {
      return res.status(400).json({ message: 'Rating phải từ 1 đến 5 sao' });
    }

    // Check if review exists and belongs to user
    const [review] = await db.query('SELECT UserId FROM reviews WHERE Id = ?', [id]);
    if (review.length === 0) {
      return res.status(404).json({ message: 'Không tìm thấy đánh giá' });
    }

    if (review[0].UserId !== userId) {
      return res.status(403).json({ message: 'Bạn không có quyền sửa đánh giá này' });
    }

    // Update review
    await db.query(
      'UPDATE reviews SET Rating = ?, Comment = ?, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = ?',
      [rating, comment || null, id]
    );

    res.json({ message: 'Đánh giá đã được cập nhật' });
  } catch (error) {
    console.error('Error updating review:', error);
    res.status(500).json({ message: 'Lỗi server khi cập nhật đánh giá' });
  }
};

// Delete a review
export const deleteReview = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.Id;
    const userRole = req.user.Role;

    // Check if review exists
    const [review] = await db.query('SELECT UserId FROM reviews WHERE Id = ?', [id]);
    if (review.length === 0) {
      return res.status(404).json({ message: 'Không tìm thấy đánh giá' });
    }

    // Only allow owner or admin to delete
    if (review[0].UserId !== userId && userRole !== 'Admin') {
      return res.status(403).json({ message: 'Bạn không có quyền xóa đánh giá này' });
    }

    // Delete review
    await db.query('DELETE FROM reviews WHERE Id = ?', [id]);

    res.json({ message: 'Đánh giá đã được xóa' });
  } catch (error) {
    console.error('Error deleting review:', error);
    res.status(500).json({ message: 'Lỗi server khi xóa đánh giá' });
  }
};
