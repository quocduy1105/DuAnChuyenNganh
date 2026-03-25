import jwt from "jsonwebtoken";
import db from "../config/db.js";

// Verify JWT Token
export const protect = async (req, res, next) => {
  try {
    let token;

    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer")
    ) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      return res
        .status(401)
        .json({ message: "Not authorized to access this route" });
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // decoded.id: giữ nguyên theo payload bạn đang dùng khi sign token
      const [users] = await db.query(
        "SELECT Id, FullName, Email, Role FROM Users WHERE Id = ?",
        [decoded.id]
      );

      if (users.length === 0) {
        return res.status(401).json({ message: "User not found" });
      }

      req.user = users[0];
      next();
    } catch (error) {
      return res
        .status(401)
        .json({ message: "Not authorized, token failed" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// Check if user is admin
export const admin = (req, res, next) => {
  if (req.user && req.user.Role === "Admin") {
    next();
  } else {
    res.status(403).json({ message: "Admin access required" });
  }
};
