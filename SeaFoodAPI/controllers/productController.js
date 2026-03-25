import db from "../config/db.js";
import cloudinary from "../config/cloudinary.js";

// Helper: upload buffer lên Cloudinary (folder SeaFood)
const uploadBufferToCloudinary = (fileBuffer, folder = "SeaFood") => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,           // 👈 tất cả ảnh vào folder SeaFood
        resource_type: "image",
      },
      (error, result) => {
        if (error) {
          console.error("Cloudinary upload error:", error);
          return reject(error);
        }
        console.log("Cloudinary upload success:", result.secure_url);
        resolve(result);
      }
    );

    stream.end(fileBuffer);
  });
};

// GET /api/products
export const getProducts = async (req, res) => {
  try {
    let { search, categoryId, sortBy, order, page, limit } = req.query;

    const params = [];
    let where = "WHERE 1=1";

    if (search) {
      where += " AND p.Name LIKE ?";
      params.push(`%${search}%`);
    }

    if (categoryId) {
      where += " AND p.CategoryId = ?";
      params.push(categoryId);
    }

    let sortColumn = "p.Id";
    let sortOrder = "DESC";

    const orderUpper = order ? order.toUpperCase() : "ASC";

    if (sortBy === "price") {
      sortColumn = "p.Price";
      sortOrder = orderUpper === "DESC" ? "DESC" : "ASC";
    } else if (sortBy === "name") {
      sortColumn = "p.Name";
      sortOrder = orderUpper === "DESC" ? "DESC" : "ASC";
    }

    page = parseInt(page, 10) || 1;
    limit = parseInt(limit, 10) || 9999;
    const offset = (page - 1) * limit;

    const [countRows] = await db.query(
      `SELECT COUNT(*) AS total
       FROM Products p
       JOIN Categories c ON p.CategoryId = c.Id
       ${where}`,
      params
    );
    const totalProducts = countRows[0].total;
    const totalPages = Math.ceil(totalProducts / limit) || 1;

    const [rows] = await db.query(
      `SELECT p.*, c.Name AS CategoryName
       FROM Products p
       JOIN Categories c ON p.CategoryId = c.Id
       ${where}
       ORDER BY ${sortColumn} ${sortOrder}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      products: rows,
      currentPage: page,
      totalPages,
      totalProducts,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// GET /api/products/:id
export const getProductById = async (req, res) => {
  try {
    const id = req.params.id;
    const [rows] = await db.query(
      `SELECT p.*, c.Name AS CategoryName
       FROM Products p
       JOIN Categories c ON p.CategoryId = c.Id
       WHERE p.Id = ?`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "Product not found" });
    }

    res.json(rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// POST /api/products (admin)
export const createProduct = async (req, res) => {
  try {
    const {
      name,
      description,
      price,
      quantityInStock,
      categoryId,
      author,
      imageUrl, // optional từ body
    } = req.body;

    console.log("Create product body:", req.body);
    console.log("Create product file:", req.file);

    let finalImageUrl = imageUrl || null;

    // Nếu có file upload → upload lên Cloudinary
    if (req.file) {
      const uploadResult = await uploadBufferToCloudinary(
        req.file.buffer,
        "SeaFood"
      );
      finalImageUrl = uploadResult.secure_url; // link Cloudinary
    }

    const [result] = await db.query(
      `INSERT INTO Products
       (Name, Description, Price, ImageUrl, QuantityInStock, CategoryId, Author)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        description || null,
        price,
        finalImageUrl,
        quantityInStock,
        categoryId,
        author,
      ]
    );

    res.status(201).json({
      id: result.insertId,
      name,
      description,
      price,
      imageUrl: finalImageUrl,
      quantityInStock,
      categoryId,
      author,
    });
  } catch (error) {
    console.error("Create product error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// PUT /api/products/:id (admin)
export const updateProduct = async (req, res) => {
  try {
    const id = req.params.id;
    const {
      name,
      description,
      price,
      quantityInStock,
      categoryId,
      author,
      imageUrl,
    } = req.body;

    console.log("Update product body:", req.body);
    console.log("Update product file:", req.file);

    let finalImageUrl = imageUrl || null;

    // Nếu có file mới → upload Cloudinary, override link cũ
    if (req.file) {
      const uploadResult = await uploadBufferToCloudinary(
        req.file.buffer,
        "SeaFood"
      );
      finalImageUrl = uploadResult.secure_url;
    }

    await db.query(
      `UPDATE Products
       SET Name = ?, Description = ?, Price = ?, ImageUrl = ?, QuantityInStock = ?, CategoryId = ?, Author = ?
       WHERE Id = ?`,
      [
        name,
        description || null,
        price,
        finalImageUrl,
        quantityInStock,
        categoryId,
        author,
        id,
      ]
    );

    res.json({ message: "Product updated", imageUrl: finalImageUrl });
  } catch (error) {
    console.error("Update product error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// DELETE /api/products/:id (admin)
export const deleteProduct = async (req, res) => {
  try {
    const id = req.params.id;
    await db.query("DELETE FROM Products WHERE Id = ?", [id]);
    res.json({ message: "Product deleted" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};
