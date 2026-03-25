import db from "../config/db.js";

// GET /api/cart
export const getCart = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT 
          ci.Id,
          ci.ProductId,
          ci.Quantity,
          p.Name,
          p.Price,
          p.ImageUrl,
          p.QuantityInStock AS QuantityInStock
       FROM CartItems ci
       JOIN Products p ON ci.ProductId = p.Id
       WHERE ci.UserId = ?`,
      [req.user.Id]
    );

    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// POST /api/cart (body: productId, quantity)
export const addToCart = async (req, res) => {
  try {
    const { productId, quantity } = req.body;

    const [existing] = await db.query(
      "SELECT * FROM CartItems WHERE UserId = ? AND ProductId = ?",
      [req.user.Id, productId]
    );

    if (existing.length > 0) {
      const newQty = existing[0].Quantity + (quantity || 1);
      await db.query(
        "UPDATE CartItems SET Quantity = ? WHERE Id = ?",
        [newQty, existing[0].Id]
      );
    } else {
      await db.query(
        "INSERT INTO CartItems (UserId, ProductId, Quantity) VALUES (?, ?, ?)",
        [req.user.Id, productId, quantity || 1]
      );
    }

    res.json({ message: "Item added to cart" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// PUT /api/cart/:id  (update quantity)
export const updateCartItem = async (req, res) => {
  try {
    const id = req.params.id;
    const { quantity } = req.body;

    await db.query(
      "UPDATE CartItems SET Quantity = ? WHERE Id = ? AND UserId = ?",
      [quantity, id, req.user.Id]
    );

    res.json({ message: "Cart item updated" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// DELETE /api/cart/:id
export const removeCartItem = async (req, res) => {
  try {
    const id = req.params.id;
    await db.query("DELETE FROM CartItems WHERE Id = ? AND UserId = ?", [
      id,
      req.user.Id,
    ]);
    res.json({ message: "Cart item removed" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// DELETE /api/cart (clear cart)
export const clearCart = async (req, res) => {
  try {
    await db.query("DELETE FROM CartItems WHERE UserId = ?", [req.user.Id]);
    res.json({ message: "Cart cleared" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};
