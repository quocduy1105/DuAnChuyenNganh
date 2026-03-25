import db from "../config/db.js";
import bcrypt from "bcryptjs";
import { sendPasswordResetCode } from "../utils/email.js";

// GET /api/users/profile
export const getProfile = async (req, res) => {
  try {
    const [users] = await db.query(
      "SELECT Id, FullName, Email, Role, PhoneNumber, Address FROM Users WHERE Id = ?",
      [req.user.Id]
    );
    res.json(users[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// PUT /api/users/profile
export const updateProfile = async (req, res) => {
  try {
    const { fullName, phoneNumber, address } = req.body;

    await db.query(
      "UPDATE Users SET FullName = ?, PhoneNumber = ?, Address = ? WHERE Id = ?",
      [fullName, phoneNumber || null, address || null, req.user.Id]
    );

    const [users] = await db.query(
      "SELECT Id, FullName, Email, Role, PhoneNumber, Address FROM Users WHERE Id = ?",
      [req.user.Id]
    );

    res.json(users[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// GET /api/users/orders (lịch sử đơn)
export const getOrderHistory = async (req, res) => {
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

// PUT /api/users/password
export const changePassword = async (req, res) => {
  try {
    const userId = req.user.Id; // lấy từ middleware protect
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res
        .status(400)
        .json({ message: "Vui lòng nhập mật khẩu hiện tại và mật khẩu mới" });
    }

    // Lấy user hiện tại từ DB
    const [rows] = await db.query(
      "SELECT Id, PasswordHash FROM Users WHERE Id = ?",
      [userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "User không tồn tại" });
    }

    const user = rows[0];

    // So sánh mật khẩu hiện tại
    const isMatch = await bcrypt.compare(currentPassword, user.PasswordHash);
    if (!isMatch) {
      return res.status(400).json({ message: "Mật khẩu hiện tại không đúng" });
    }

    // Hash mật khẩu mới
    const salt = await bcrypt.genSalt(10);
    const newHash = await bcrypt.hash(newPassword, salt);

    // Cập nhật DB
    await db.query(
      "UPDATE Users SET PasswordHash = ? WHERE Id = ?",
      [newHash, userId]
    );

    return res.json({ message: "Đổi mật khẩu thành công" });
  } catch (error) {
    console.error("Change password error:", error);
    return res.status(500).json({ message: "Server error" });
  }
};

// POST /api/auth/forgot-password
export const forgotPassword = async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ message: "Vui lòng nhập email" });
  }

  try {
    const [rows] = await db.query(
      "SELECT Id, FullName, Email FROM Users WHERE Email = ?",
      [email]
    );

    if (rows.length === 0) {
      // Có thể trả message chung chung để tránh lộ email tồn tại hay không
      return res
        .status(200)
        .json({ message: "Nếu email tồn tại, chúng tôi sẽ gửi mã OTP." });
    }

    const user = rows[0];

    // Tạo OTP 6 số
    const code = Math.floor(100000 + Math.random() * 900000).toString();

    // Hết hạn sau 10 phút
    const expires = new Date(Date.now() + 10 * 60 * 1000);

    await db.query(
      "UPDATE Users SET ResetCode = ?, ResetCodeExpires = ? WHERE Id = ?",
      [code, expires, user.Id]
    );

    // Gửi email
    try {
      await sendPasswordResetCode({
        to: user.Email,
        name: user.FullName,
        code,
      });
    } catch (mailErr) {
      console.error("Send reset password mail error:", mailErr);
      // vẫn trả ok để tránh lộ logic, nhưng log ra server
    }

    return res.json({
      message: "Nếu email tồn tại, mã OTP đã được gửi. Vui lòng kiểm tra hộp thư.",
    });
  } catch (error) {
    console.error("forgotPassword error:", error);
    return res.status(500).json({ message: "Server error" });
  }
};

// POST /api/auth/reset-password
export const resetPassword = async (req, res) => {
  const { email, code, newPassword } = req.body;

  if (!email || !code || !newPassword) {
    return res
      .status(400)
      .json({ message: "Thiếu email, mã OTP hoặc mật khẩu mới" });
  }

  try {
    const [rows] = await db.query(
      "SELECT Id, ResetCode, ResetCodeExpires FROM Users WHERE Email = ?",
      [email]
    );

    if (rows.length === 0) {
      return res.status(400).json({ message: "Thông tin không hợp lệ" });
    }

    const user = rows[0];

    if (!user.ResetCode || !user.ResetCodeExpires) {
      return res.status(400).json({ message: "Không có yêu cầu đặt lại mật khẩu" });
    }

    const now = new Date();

    if (
      user.ResetCode !== code ||
      new Date(user.ResetCodeExpires).getTime() < now.getTime()
    ) {
      return res.status(400).json({ message: "Mã OTP không đúng hoặc đã hết hạn" });
    }

    // Hash mật khẩu mới
    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(newPassword, salt);

    await db.query(
      "UPDATE Users SET PasswordHash = ?, ResetCode = NULL, ResetCodeExpires = NULL WHERE Id = ?",
      [hashed, user.Id]
    );

    return res.json({ message: "Đặt lại mật khẩu thành công, hãy đăng nhập lại." });
  } catch (error) {
    console.error("resetPassword error:", error);
    return res.status(500).json({ message: "Server error" });
  }
};

// GET /api/users/admin/all
export const getAllUsersAdmin = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT 
         Id,
         FullName,
         Email,
         PhoneNumber,
         Address,
         Role,
         CreatedAt
       FROM Users
       ORDER BY CreatedAt DESC, Id DESC`
    );

    res.json(rows);
  } catch (error) {
    console.error("getAllUsersAdmin error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// GET /api/users/admin/:id
// -> trả về: { user: {...}, orders: [...] }
export const getUserByIdAdmin = async (req, res) => {
  try {
    const { id } = req.params;

    // Lấy info user
    const [userRows] = await db.query(
      `SELECT 
         Id,
         FullName,
         Email,
         PhoneNumber,
         Address,
         Role,
         CreatedAt
       FROM Users
       WHERE Id = ?`,
      [id]
    );

    if (userRows.length === 0) {
      return res.status(404).json({ message: "User không tồn tại" });
    }

    // Lấy danh sách order của user này
    const [orderRows] = await db.query(
      `SELECT 
          o.Id,
          o.OrderDate,
          o.Status,
          SUM(od.Quantity * od.UnitPrice) AS TotalAmount
       FROM Orders o
       JOIN OrderDetails od ON o.Id = od.OrderId
       WHERE o.UserId = ?
       GROUP BY o.Id, o.OrderDate, o.Status
       ORDER BY o.OrderDate DESC`,
      [id]
    );

    res.json({
      user: userRows[0],
      orders: orderRows,
    });
  } catch (error) {
    console.error("getUserByIdAdmin error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// PUT /api/users/admin/:id
export const updateUserAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { fullName, phoneNumber, address, role } = req.body;

    // kiểm tra tồn tại
    const [rows] = await db.query("SELECT * FROM Users WHERE Id = ?", [id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: "User không tồn tại" });
    }

    const current = rows[0];

    // nếu FE không gửi role thì giữ nguyên
    let newRole = current.Role;
    if (role && typeof role === "string") {
      // chuẩn hóa, chỉ cho "Admin" hoặc "Customer"
      const normalized = role.toLowerCase();
      if (normalized === "admin") newRole = "Admin";
      else if (normalized === "customer") newRole = "Customer";
    }

    await db.query(
      `UPDATE Users
       SET 
         FullName    = ?,
         PhoneNumber = ?,
         Address     = ?,
         Role        = ?
       WHERE Id = ?`,
      [
        fullName ?? current.FullName,
        phoneNumber ?? current.PhoneNumber,
        address ?? current.Address,
        newRole,
        id,
      ]
    );

    res.json({ message: "Cập nhật tài khoản thành công" });
  } catch (error) {
    console.error("updateUserAdmin error:", error);
    res.status(500).json({ message: "Server error" });
  }
};