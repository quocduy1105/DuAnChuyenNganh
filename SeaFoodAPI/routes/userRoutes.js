import express from "express";
import {
  getProfile,
  updateProfile,
  getOrderHistory,
  changePassword,
  getAllUsersAdmin,
  getUserByIdAdmin,
  updateUserAdmin,
} from "../controllers/userController.js";
import { admin, protect } from "../middleware/auth.js";

const router = express.Router();

router.get("/profile", protect, getProfile);
router.put("/profile", protect, updateProfile);
router.get("/orders", protect, getOrderHistory);
router.put("/password", protect, changePassword);

router.get("/admin/all", protect, admin, getAllUsersAdmin);
router.get("/admin/:id", protect, admin, getUserByIdAdmin);
router.put("/admin/:id", protect, admin, updateUserAdmin);
export default router;
