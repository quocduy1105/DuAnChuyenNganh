// routes/adminRoutes.js
import { Router } from "express";
import { protect, admin } from "../middleware/auth.js";
import { getDashboard, getRevenue } from "../controllers/adminController.js";

const router = Router();

// GET /api/admin/dashboard
router.get("/dashboard", protect, admin, getDashboard);

// GET /api/admin/revenue?range=7d&from=YYYY-MM-DD&to=YYYY-MM-DD
router.get("/revenue", protect, admin, getRevenue);

export default router;
