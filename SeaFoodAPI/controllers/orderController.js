import db from "../config/db.js";
import {
  sendOrderConfirmationEmail,
  sendOrderStatusUpdateEmail,
} from "../utils/email.js";
import payos from "../config/payos.js";

// POST /api/orders/checkout
export const checkout = async (req, res) => {
  const conn = await db.getConnection(); // transaction connection
  const paymentMethod = req.body.paymentMethod || "COD"; // 'COD' | 'PAYOS'

  let cartItems = [];
  let totalAmount = 0;
  let orderId;

  // 1Xử lý DB trong transaction
  try {
    await conn.beginTransaction();

    // lấy cart
    const [cartRows] = await conn.query(
      `SELECT ci.ProductId, ci.Quantity, p.Price, p.Name
       FROM CartItems ci
       JOIN Products p ON ci.ProductId = p.Id
       WHERE ci.UserId = ?`,
      [req.user.Id]
    );

    cartItems = cartRows;

    if (cartItems.length === 0) {
      await conn.rollback();
      return res.status(400).json({ message: "Cart is empty" });
    }

    // TÍNH TỔNG TIỀN
    totalAmount = cartItems.reduce(
      (sum, item) => sum + item.Quantity * item.Price,
      0
    );

    // tạo order
    const [orderResult] = await conn.query(
      "INSERT INTO Orders (UserId, OrderDate, Status, PaymentMethod) VALUES (?, NOW(), ?, ?)",
      [req.user.Id, "Pending", paymentMethod]
    );

    orderId = orderResult.insertId;

    // tạo order details + trừ kho
    for (const item of cartItems) {
      await conn.query(
        `INSERT INTO OrderDetails (OrderId, ProductId, Quantity, UnitPrice)
         VALUES (?, ?, ?, ?)`,
        [orderId, item.ProductId, item.Quantity, item.Price]
      );

      await conn.query(
        `UPDATE Products
         SET QuantityInStock = QuantityInStock - ?
         WHERE Id = ?`,
        [item.Quantity, item.ProductId]
      );
    }

    // CHỈ clear cart với COD
    if (paymentMethod === "COD") {
      await conn.query("DELETE FROM CartItems WHERE UserId = ?", [
        req.user.Id,
      ]);
    }

    await conn.commit();
  } catch (error) {
    await conn.rollback();
    await conn.release();
    console.error("Checkout DB error:", error);
    return res.status(500).json({ message: "Server error" });
  } finally {
    await conn.release();
  }

  // Gửi email xác nhận đơn (dù COD hay PAYOS)
  try {
    const [userRows] = await db.query(
      "SELECT FullName, Email FROM Users WHERE Id = ?",
      [req.user.Id]
    );
    const user = userRows[0];

    if (user && user.Email) {
      await sendOrderConfirmationEmail({
        to: user.Email,
        name: user.FullName,
        orderId,
        totalAmount,
        orderDate: new Date().toLocaleString("vi-VN"),
        paymentMethod, // 'COD' | 'PAYOS'
        isPaid: false, // tại thời điểm đặt, cả COD & PAYOS đều chưa thanh toán
      });
    }
  } catch (mailErr) {
    console.error("Send order confirmation mail error:", mailErr);
    // không throw, vì đơn vẫn đã tạo thành công
  }

  // Nếu là PayOS thì tạo payment link
  if (paymentMethod === "PAYOS") {
    try {
      const orderCode = Number(String(Date.now()).slice(-6));

      const body = {
        orderCode,
        amount: Math.round(totalAmount), // VND
        description: `Thanh toán đơn hàng #${orderId}`,
        returnUrl: `${process.env.CLIENT_URL}/checkout-success`,
        cancelUrl: `${process.env.CLIENT_URL}/cart`,
        items: cartItems.map((item) => ({
          name: item.Name,
          quantity: item.Quantity,
          price: Math.round(item.Price),
        })),
      };

      const paymentLink = await payos.paymentRequests.create(body);
      console.log("PayOS paymentLink:", paymentLink);

      return res.status(201).json({
        message: "Order created with PayOS",
        orderId,
        totalAmount,
        payment: {
          method: "PAYOS",
          checkoutUrl: paymentLink.checkoutUrl,
          // qrCode: paymentLink.qrCode, // nếu SDK trả về, log ở trên rồi gán thêm cũng được
        },
      });
    } catch (payErr) {
      console.error("Create PayOS payment link error:", payErr);
      // vẫn trả order đã tạo nhưng không có link thanh toán
      return res.status(201).json({
        message:
          "Order created nhưng tạo link thanh toán PayOS thất bại, vui lòng thử lại hoặc chọn COD",
        orderId,
        totalAmount,
      });
    }
  }

  // 4️⃣ Nếu là COD thì trả về như cũ
  return res.status(201).json({
    message: "Order created",
    orderId,
    totalAmount,
    payment: {
      method: "COD",
    },
  });
};

// GET /api/orders/my
export const getMyOrders = async (req, res) => {
  try {
    const [orders] = await db.query(
      `SELECT o.Id, o.OrderDate, o.Status,
              SUM(od.Quantity * od.UnitPrice) AS TotalAmount
       FROM Orders o
       JOIN OrderDetails od ON o.Id = od.OrderId
       WHERE o.UserId = ?
       GROUP BY o.Id, o.OrderDate, o.Status
       ORDER BY o.OrderDate DESC`,
      [req.user.Id]
    );

    res.json(orders);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// GET /api/orders/:id
export const getOrderById = async (req, res) => {
  try {
    const id = req.params.id;

    const [orders] = await db.query(
      "SELECT * FROM Orders WHERE Id = ? AND UserId = ?",
      [id, req.user.Id]
    );

    if (orders.length === 0) {
      return res.status(404).json({ message: "Order not found" });
    }

    const [details] = await db.query(
      `SELECT od.*, p.Name, p.ImageUrl
       FROM OrderDetails od
       JOIN Products p ON od.ProductId = p.Id
       WHERE od.OrderId = ?`,
      [id]
    );

    res.json({ order: orders[0], details });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// ===== ADMIN =====

// GET /api/admin/orders
export const getAllOrders = async (req, res) => {
  try {
    const [orders] = await db.query(
      `SELECT o.Id, o.OrderDate, o.Status, o.PaymentMethod,
              u.FullName, u.Email, u.PhoneNumber,
              SUM(od.Quantity * od.UnitPrice) AS TotalAmount
       FROM Orders o
       JOIN Users u ON o.UserId = u.Id
       JOIN OrderDetails od ON o.Id = od.OrderId
       GROUP BY o.Id, o.OrderDate, o.Status, o.PaymentMethod,
                u.FullName, u.Email, u.PhoneNumber
       ORDER BY o.OrderDate DESC`
    );

    res.json(orders);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// GET /api/admin/orders/:id
export const getOrderByIdAdmin = async (req, res) => {
  try {
    const id = req.params.id;

    const [orders] = await db.query(
      `SELECT o.Id, o.OrderDate, o.Status, o.PaymentMethod,
              u.FullName, u.Email, u.PhoneNumber,
              SUM(od.Quantity * od.UnitPrice) AS TotalAmount
       FROM Orders o
       JOIN Users u ON o.UserId = u.Id
       JOIN OrderDetails od ON o.Id = od.OrderId
       WHERE o.Id = ?
       GROUP BY o.Id, o.OrderDate, o.Status, o.PaymentMethod,
                u.FullName, u.Email, u.PhoneNumber`,
      [id]
    );

    if (orders.length === 0) {
      return res.status(404).json({ message: "Order not found" });
    }

    const [details] = await db.query(
      `SELECT od.*, p.Name, p.ImageUrl
       FROM OrderDetails od
       JOIN Products p ON od.ProductId = p.Id
       WHERE od.OrderId = ?`,
      [id]
    );

    res.json({ order: orders[0], details });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// PUT /api/admin/orders/:id/status
export const updateOrderStatus = async (req, res) => {
  try {
    const id = req.params.id;
    const { status } = req.body;

    // 1. Cập nhật trạng thái trong DB
    await db.query("UPDATE Orders SET Status = ? WHERE Id = ?", [status, id]);

    // 2. Lấy lại thông tin đơn + user + tổng tiền + phương thức thanh toán để gửi mail
    const [rows] = await db.query(
      `SELECT 
          o.Id,
          o.OrderDate,
          o.Status,
          o.PaymentMethod,
          u.FullName,
          u.Email,
          SUM(od.Quantity * od.UnitPrice) AS TotalAmount
       FROM Orders o
       JOIN Users u ON o.UserId = u.Id
       JOIN OrderDetails od ON o.Id = od.OrderId
       WHERE o.Id = ?
       GROUP BY o.Id, o.OrderDate, o.Status, o.PaymentMethod,
                u.FullName, u.Email`,
      [id]
    );

    if (rows.length > 0) {
      const order = rows[0];

      if (order.Email) {
        try {
          await sendOrderStatusUpdateEmail({
            to: order.Email,
            name: order.FullName,
            orderId: order.Id,
            status: order.Status,
            totalAmount: order.TotalAmount,
            orderDate: order.OrderDate,
            paymentMethod: order.PaymentMethod,
            isPaid: order.Status === "Completed", // tạm coi Completed = đã thanh toán
          });
        } catch (mailErr) {
          console.error("Send order status update mail error:", mailErr);
        }
      }
    }

    res.json({ message: "Order status updated", status });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// GET /api/admin/stats/revenue?from=2024-01-01&to=2024-12-31
export const getRevenueStats = async (req, res) => {
  try {
    const { from, to } = req.query;
    const params = [];
    let where = "WHERE 1=1";

    if (from) {
      where += " AND o.OrderDate >= ?";
      params.push(from);
    }

    if (to) {
      where += " AND o.OrderDate <= ?";
      params.push(to);
    }

    const [rows] = await db.query(
      `SELECT 
          DATE(o.OrderDate) AS OrderDate,
          SUM(od.Quantity * od.UnitPrice) AS Revenue
       FROM Orders o
       JOIN OrderDetails od ON o.Id = od.OrderId
       ${where}
       GROUP BY DATE(o.OrderDate)
       ORDER BY OrderDate`,
      params
    );

    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};
