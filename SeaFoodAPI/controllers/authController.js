import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import db from "../config/db.js";

const generateToken = (id) => {
  return jwt.sign(
    { id },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );
};

// POST /api/auth/register
export const register = async (req, res) => {
  try {
    const { fullName, email, password, phoneNumber, address } = req.body;

    if (!fullName || !email || !password) {
      return res
        .status(400)
        .json({ message: "Please provide all required fields" });
    }

    const [existingUsers] = await db.query(
      "SELECT * FROM Users WHERE Email = ?",
      [email]
    );

    if (existingUsers.length > 0) {
      return res.status(400).json({ message: "Email đã được sử dụng. Vui lòng nhập 1 email khác." });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const [result] = await db.query(
      "INSERT INTO Users (FullName, Email, PasswordHash, Role, PhoneNumber, Address) VALUES (?, ?, ?, ?, ?, ?)",
      [fullName, email, hashedPassword, "Customer", phoneNumber || null, address || null]
    );

    const userId = result.insertId;

    res.status(201).json({
      id: userId,
      fullName,
      email,
      role: "Customer",
      token: generateToken(userId),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// POST /api/auth/login
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res
        .status(400)
        .json({ message: "Please provide email and password" });
    }

    const [users] = await db.query("SELECT * FROM Users WHERE Email = ?", [
      email,
    ]);

    if (users.length === 0) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const user = users[0];

    const isMatch = await bcrypt.compare(password, user.PasswordHash);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    res.json({
      id: user.Id,
      fullName: user.FullName,
      email: user.Email,
      role: user.Role,
      token: generateToken(user.Id),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// GET /api/auth/me
export const getMe = async (req, res) => {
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

export const googleCallback = (req, res) => {
  const user = req.user;

  const token = jwt.sign(
    { id: user.Id, role: user.Role },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );

  const redirectUrl = `${
    process.env.CLIENT_BASE_URL || "http://localhost:3000"
  }/social-login?token=${token}`;

  return res.redirect(redirectUrl);
};

export const facebookCallback = (req, res) => {
  const user = req.user;

  const token = jwt.sign(
    { id: user.Id, role: user.Role },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );

  const redirectUrl = `${
    process.env.CLIENT_BASE_URL || "http://localhost:3000"
  }/social-login?token=${token}`;

  return res.redirect(redirectUrl);
};