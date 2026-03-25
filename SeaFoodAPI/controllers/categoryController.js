import db from "../config/db.js";

// GET /api/categories
export const getCategories = async (req, res) => {
  try {
    const [rows] = await db.query("SELECT * FROM Categories ORDER BY Name");
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// POST /api/categories (admin)
export const createCategory = async (req, res) => {
  try {
    const { name } = req.body;

    if (!name) {
      return res.status(400).json({ message: "Name is required" });
    }

    const [result] = await db.query(
      "INSERT INTO Categories (Name) VALUES (?)",
      [name]
    );

    res.status(201).json({ id: result.insertId, name });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// PUT /api/categories/:id (admin)
export const updateCategory = async (req, res) => {
  try {
    const { name } = req.body;
    const id = req.params.id;

    await db.query("UPDATE Categories SET Name = ? WHERE Id = ?", [name, id]);

    res.json({ id, name });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// DELETE /api/categories/:id (admin)
export const deleteCategory = async (req, res) => {
  try {
    const id = req.params.id;
    await db.query("DELETE FROM Categories WHERE Id = ?", [id]);
    res.json({ message: "Category deleted" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};
