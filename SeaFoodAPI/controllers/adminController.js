import db from "../config/db.js";

// Helper format date label cho chart
const formatDateLabel = (dateValue) => {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
};

// ========== DASHBOARD ==========
export const getDashboard = async (req, res) => {
  try {
    // 1. Summary tổng thể
    const summarySql = `
      SELECT
        COALESCE((
          SELECT SUM(od.Quantity * od.UnitPrice)
          FROM Orders o
          JOIN OrderDetails od ON o.Id = od.OrderId
          WHERE o.Status IN ('Delivered', 'Completed')
        ), 0) AS totalRevenue,
        COALESCE((
          SELECT SUM(od.Quantity * od.UnitPrice)
          FROM Orders o
          JOIN OrderDetails od ON o.Id = od.OrderId
          WHERE o.Status IN ('Delivered', 'Completed')
            AND DATE(o.OrderDate) = CURDATE()
        ), 0) AS todayRevenue,

        (SELECT COUNT(*) FROM Orders) AS totalOrders,
        (SELECT COUNT(*) FROM Orders WHERE Status IN ('Pending', 'Processing', 'Shipped')) AS pendingOrders,
        (SELECT COUNT(*) FROM Orders WHERE Status IN ('Delivered', 'Completed')) AS completedOrders,
        (SELECT COUNT(*) FROM Orders WHERE Status = 'Cancelled') AS cancelledOrders,
        (SELECT COUNT(*) FROM Users) AS totalUsers,
        (SELECT COUNT(*) FROM Products) AS totalProducts
    `;

    // 2. Doanh thu 7 ngày gần nhất (chart)
    const revenue7dSql = `
      SELECT
        DATE(o.OrderDate) AS date,
        SUM(od.Quantity * od.UnitPrice) AS revenue,
        COUNT(DISTINCT o.Id) AS orders
      FROM Orders o
      JOIN OrderDetails od ON o.Id = od.OrderId
      WHERE o.Status IN ('Delivered', 'Completed')
        AND o.OrderDate >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
      GROUP BY DATE(o.OrderDate)
      ORDER BY DATE(o.OrderDate);
    `;

    // 3. Đơn gần đây (gồm tổng tiền)
    const recentOrdersSql = `
      SELECT 
        o.Id,
        o.OrderDate,
        o.Status,
        u.FullName AS CustomerName,
        COALESCE(SUM(od.Quantity * od.UnitPrice), 0) AS TotalAmount
      FROM Orders o
      JOIN Users u ON o.UserId = u.Id
      LEFT JOIN OrderDetails od ON o.Id = od.OrderId
      GROUP BY o.Id, o.OrderDate, o.Status, u.FullName
      ORDER BY o.OrderDate DESC
      LIMIT 10;
    `;

    const [[summaryRow]] = await db.query(summarySql);
    const [revenueRows] = await db.query(revenue7dSql);
    const [recentOrders] = await db.query(recentOrdersSql);

    const revenueChart = revenueRows.map((r) => ({
      label: formatDateLabel(r.date),
      revenue: Number(r.revenue || 0),
      orders: Number(r.orders || 0),
    }));

    const ordersChart = revenueChart.map((r) => ({
      label: r.label,
      orders: r.orders,
    }));

    res.json({
      summary: {
        totalRevenue: Number(summaryRow.totalRevenue || 0),
        todayRevenue: Number(summaryRow.todayRevenue || 0),
        totalOrders: Number(summaryRow.totalOrders || 0),
        pendingOrders: Number(summaryRow.pendingOrders || 0),
        completedOrders: Number(summaryRow.completedOrders || 0),
        cancelledOrders: Number(summaryRow.cancelledOrders || 0),
        totalUsers: Number(summaryRow.totalUsers || 0),
        totalProducts: Number(summaryRow.totalProducts || 0),
      },
      revenueChart,
      ordersChart,
      recentOrders,
    });
  } catch (error) {
    console.error("getDashboard error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// ========== REVENUE ==========
export const getRevenue = async (req, res) => {
  try {
    const { range = "7d", from, to } = req.query;

    const now = new Date();
    let startDate;
    let endDate;

    // chuẩn hoá endDate là “ngày tiếp theo 00:00” cho dễ so sánh < endDate
    const makeDayStart = (d) =>
      new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const addDays = (d, n) => {
      const x = new Date(d);
      x.setDate(x.getDate() + n);
      return x;
    };

    if (range === "today") {
      startDate = makeDayStart(now);
      endDate = addDays(startDate, 1);
    } else if (range === "30d") {
      endDate = addDays(makeDayStart(now), 1);
      startDate = addDays(endDate, -30);
    } else if (range === "month") {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      endDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    } else if (range === "custom" && from && to) {
      const fromDate = new Date(from);
      const toDate = new Date(to);
      startDate = makeDayStart(fromDate);
      endDate = addDays(makeDayStart(toDate), 1);
    } else {
      // mặc định 7 ngày gần nhất
      endDate = addDays(makeDayStart(now), 1);
      startDate = addDays(endDate, -7);
    }

    const startStr = startDate.toISOString().slice(0, 19).replace("T", " ");
    const endStr = endDate.toISOString().slice(0, 19).replace("T", " ");

    // 1. Summary trong khoảng thời gian
    const summarySql = `
      SELECT
        COALESCE(SUM(od.Quantity * od.UnitPrice), 0) AS totalRevenue,
        COUNT(DISTINCT o.Id) AS orderCount,
        SUM(CASE WHEN o.Status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelledOrders
      FROM Orders o
      LEFT JOIN OrderDetails od ON o.Id = od.OrderId
      WHERE o.OrderDate >= ? AND o.OrderDate < ?;
    `;

    // 2. Doanh thu theo ngày
    const byDateSql = `
      SELECT
        DATE(o.OrderDate) AS date,
        COALESCE(SUM(od.Quantity * od.UnitPrice), 0) AS revenue,
        COUNT(DISTINCT o.Id) AS orders
      FROM Orders o
      LEFT JOIN OrderDetails od ON o.Id = od.OrderId
      WHERE o.OrderDate >= ? AND o.OrderDate < ?
      GROUP BY DATE(o.OrderDate)
      ORDER BY DATE(o.OrderDate);
    `;

    // 3. Doanh thu theo danh mục sản phẩm
    const byCategorySql = `
      SELECT
        c.Name AS name,
        COALESCE(SUM(od.Quantity * od.UnitPrice), 0) AS revenue
      FROM Orders o
      JOIN OrderDetails od ON o.Id = od.OrderId
      JOIN Products p ON od.ProductId = p.Id
      JOIN Categories c ON p.CategoryId = c.Id
      WHERE o.OrderDate >= ? AND o.OrderDate < ?
        AND o.Status IN ('Delivered', 'Completed')
      GROUP BY c.Id, c.Name
      ORDER BY revenue DESC;
    `;

    const [[summaryRow]] = await db.query(summarySql, [startStr, endStr]);
    const [byDateRows] = await db.query(byDateSql, [startStr, endStr]);
    const [byCategoryRows] = await db.query(byCategorySql, [startStr, endStr]);

    const totalOrders = Number(summaryRow.orderCount || 0);
    const cancelledOrders = Number(summaryRow.cancelledOrders || 0);
    const cancelledRate =
      totalOrders === 0 ? 0 : (cancelledOrders / totalOrders) * 100;

    const byDate = byDateRows.map((r) => ({
      label: formatDateLabel(r.date),
      revenue: Number(r.revenue || 0),
      orders: Number(r.orders || 0),
    }));

    const byCategory = byCategoryRows.map((r) => ({
      name: r.name,
      revenue: Number(r.revenue || 0),
    }));

    res.json({
      summary: {
        totalRevenue: Number(summaryRow.totalRevenue || 0),
        orderCount: totalOrders,
        avgOrderValue:
          totalOrders === 0
            ? 0
            : Number(summaryRow.totalRevenue || 0) / totalOrders,
        cancelledRate: Number(cancelledRate.toFixed(2)),
      },
      byDate,
      byCategory,
    });
  } catch (error) {
    console.error("getRevenue error:", error);
    res.status(500).json({ message: "Server error" });
  }
};
